//! Motore di "Crea canzone": installa (una volta sola, in una cartella di StarVoice) Python,
//! Demucs, Whisper, onnxruntime e i modelli (aligner, FCPE, GAME) con `uv`, poi lancia `crea.py`
//! e passa all'interfaccia l'avanzamento.
//! Niente installazioni nel sistema: per togliere tutto basta cancellare la cartella del motore.

use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

/// I file Python del motore, scritti nella sua cartella a ogni installazione e a ogni canzone.
const SCRIPT: [(&str, &str); 7] = [
    ("crea.py", include_str!("../../motore/crea.py")),
    ("sillabe.py", include_str!("../../motore/sillabe.py")),
    ("allinea.py", include_str!("../../motore/allinea.py")),
    ("note.py", include_str!("../../motore/note.py")),
    ("roformer.py", include_str!("../../motore/roformer.py")),
    ("scritture.py", include_str!("../../motore/scritture.py")),
    ("modelli.py", include_str!("../../motore/modelli.py")),
];
/// 2: aligner delle sillabe, FCPE e GAME (onnxruntime e i loro modelli)
/// 3: requests e huggingface_hub 0.x, che servono a faster-whisper (la 2 si sistema da sola, vedi ripara)
/// 4: con la scheda video anche RoFormer, sillabe e note usano la scheda (onnxruntime-gpu al posto di onnxruntime)
const VERSIONE_MOTORE: u32 = 4;
/// onnxruntime per la scheda video NVIDIA (CUDA 12 e cuDNN 9, le stesse di PyTorch 2.5.1)
const ORT_GPU: &str = "onnxruntime-gpu==1.20.2";
/// librerie aggiunte nella versione 3
const LIBRERIE_V3: [&str; 2] = ["requests==2.32.3", "huggingface_hub<1.0"];
const MODELLO_PREDEFINITO: &str = "large-v3-turbo";

static IN_CORSO: Mutex<Option<u32>> = Mutex::new(None);

fn base(app: &AppHandle) -> PathBuf {
    app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("StarVoice"))
}

/// Il file dove si ricorda la cartella scelta per il motore (se non è quella normale).
fn file_dove(app: &AppHandle) -> PathBuf { base(app).join("motore-dove.txt") }

/// Nome della cartella che StarVoice crea dentro la cartella scelta (così non tocca gli altri file).
const SOTTOCARTELLA: &str = "StarVoice-motore";

pub fn cartella(app: &AppHandle) -> PathBuf {
    if let Ok(t) = std::fs::read_to_string(file_dove(app)) {
        let t = t.trim();
        if !t.is_empty() { return PathBuf::from(t); }
    }
    base(app).join("motore")
}

/// Spazio libero sul disco che contiene `p` (in byte), se si riesce a saperlo.
fn spazio_libero(p: &Path) -> Option<u64> {
    let mut q = p.to_path_buf();
    while !q.exists() { if !q.pop() { return None; } }
    let q = std::fs::canonicalize(&q).unwrap_or(q);
    let q = q.to_string_lossy().trim_start_matches(r"\\?\").to_lowercase();
    let dischi = sysinfo::Disks::new_with_refreshed_list().ok()?;
    dischi.iter()
        .filter(|d| q.starts_with(&d.mount_point().to_string_lossy().to_lowercase().to_string()))
        .max_by_key(|d| d.mount_point().as_os_str().len())
        .map(|d| d.available_space())
}

/// Sceglie dove installare il motore: `dentro` è la cartella scelta (ci crea StarVoice-motore),
/// vuota per tornare a quella normale. Solo quando il motore non è installato.
pub fn scegli_cartella(app: &AppHandle, dentro: &str) -> Result<Value, String> {
    if IN_CORSO.lock().unwrap().is_some() { return Err("Aspetta che finisca l'installazione.".into()); }
    let ora = cartella(app);
    if ora.join("venv").exists() || ora.join("pronto.json").exists() {
        return Err("Il motore è già installato qui. Per spostarlo, prima disinstallalo.".into());
    }
    if dentro.trim().is_empty() {
        let _ = std::fs::remove_file(file_dove(app));
        return Ok(stato(app));
    }
    let dir = Path::new(dentro.trim()).join(SOTTOCARTELLA);
    std::fs::create_dir_all(&dir).map_err(|e| format!("Non riesco a creare la cartella {}: {e}", dir.display()))?;
    let prova = dir.join(".prova-scrittura");
    std::fs::write(&prova, b"ok").map_err(|_| format!("In {} non si può scrivere: scegli un'altra cartella.", dir.display()))?;
    let _ = std::fs::remove_file(prova);
    std::fs::create_dir_all(base(app)).map_err(|e| e.to_string())?;
    std::fs::write(file_dove(app), dir.to_string_lossy().as_bytes()).map_err(|e| e.to_string())?;
    // la cartella vuota del motore vecchio non serve più
    let _ = std::fs::remove_dir(&ora);
    Ok(stato(app))
}

fn scrivi_script(dir: &Path) -> Result<(), String> {
    for (nome, testo) in SCRIPT {
        std::fs::write(dir.join(nome), testo).map_err(|e| format!("non riesco a scrivere {nome}: {e}"))?;
    }
    Ok(())
}

fn python(dir: &Path) -> PathBuf {
    if cfg!(windows) { dir.join("venv").join("Scripts").join("python.exe") } else { dir.join("venv").join("bin").join("python") }
}

fn uv(dir: &Path) -> Option<PathBuf> {
    let nome = if cfg!(windows) { "uv.exe" } else { "uv" };
    [dir.join("uv").join(nome), dir.join("uv").join("bin").join(nome)].into_iter().find(|p| p.exists())
}

fn ambiente(cmd: &mut Command, dir: &Path) {
    cmd.env("UV_INSTALL_DIR", dir.join("uv"))
        .env("UV_NO_MODIFY_PATH", "1")
        .env("INSTALLER_NO_MODIFY_PATH", "1")
        .env("UV_PYTHON_INSTALL_DIR", dir.join("python"))
        .env("UV_CACHE_DIR", dir.join("cache"))
        .env("UV_LINK_MODE", "copy")
        .env("TORCH_HOME", dir.join("torch"))
        .env("HF_HOME", dir.join("hf"))
        .env("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
        .env("PYTHONUNBUFFERED", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .env("PYTHONUTF8", "1");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // niente finestra nera
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0); // così "Annulla" ferma anche i processi figli
    }
}

/// Lo stato del motore: installato o no, dove, quanto occupa.
pub fn stato(app: &AppHandle) -> Value {
    let dir = cartella(app);
    let pronto: Option<Value> = std::fs::read_to_string(dir.join("pronto.json")).ok().and_then(|t| serde_json::from_str(&t).ok());
    // la versione 2 va bene lo stesso: le manca solo una libreria piccola, che crea() aggiunge da sola
    let ok = pronto.as_ref().map(|p| matches!(p["versione"].as_u64(), Some(v) if v >= 2 && v <= VERSIONE_MOTORE as u64)).unwrap_or(false) && python(&dir).exists();
    json!({
        "installato": ok,
        "daAggiornare": pronto.is_some() && !ok,
        "cartella": dir.to_string_lossy(),
        "predefinita": !file_dove(app).exists(),
        "liberi": spazio_libero(&dir),
        "gpu": pronto.as_ref().map(|p| p["gpu"].as_bool().unwrap_or(false)).unwrap_or(false),
        "roformer": dir.join("modelli").join("audiojs__mel-roformer").join("mel-roformer.fp16.onnx").exists(),
        "mb": if dir.exists() { dimensione(&dir) / 1_048_576 } else { 0 },
    })
}

fn dimensione(p: &Path) -> u64 {
    walkdir::WalkDir::new(p).into_iter().filter_map(|e| e.ok()).filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum()
}

/// Esegue un comando mandando ogni riga di uscita all'interfaccia. Errore se il comando fallisce.
fn esegui(app: &AppHandle, fase: &str, mut cmd: Command) -> Result<(), String> {
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped()).stdin(Stdio::null());
    let mut figlio = cmd.spawn().map_err(|e| format!("non riesco ad avviare {:?}: {}", cmd.get_program(), e))?;
    *IN_CORSO.lock().unwrap() = Some(figlio.id());
    let err = figlio.stderr.take().unwrap();
    let out = figlio.stdout.take().unwrap();
    let ultime = std::sync::Arc::new(Mutex::new(Vec::<String>::new()));
    let totale = std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0));
    let fermo = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let misura = avvia_misura(app.clone(), fase.to_string(), totale.clone(), fermo.clone());
    let riga = {
        let (app, fase, ultime, totale) = (app.clone(), fase.to_string(), ultime.clone(), totale.clone());
        move |r: String| {
            // uv (e modelli.py) scrivono "Downloading torch (2.4GiB)": così so quanto c'è da scaricare
            if let Some(b) = byte_annunciati(&r) { totale.fetch_add(b, std::sync::atomic::Ordering::Relaxed); }
            manda(&app, &fase, &r);
            let mut u = ultime.lock().unwrap(); u.push(r); if u.len() > 8 { u.remove(0); }
        }
    };
    let r2 = riga.clone();
    let t = std::thread::spawn(move || leggi_righe(err, r2));
    leggi_righe(out, riga);
    let _ = t.join();
    let st = figlio.wait();
    fermo.store(true, std::sync::atomic::Ordering::Relaxed);
    let _ = misura.join();
    // prima libero il posto, anche se wait() ha dato errore: altrimenti resterebbe «Aspetta che finisca l'installazione»
    *IN_CORSO.lock().unwrap() = None;
    let st = st.map_err(|e| e.to_string())?;
    if st.success() { Ok(()) } else { Err(ultime.lock().unwrap().join("\n")) }
}

/// "Downloading torch (2.4GiB)" → byte annunciati.
fn byte_annunciati(r: &str) -> Option<u64> {
    let r = r.trim();
    let resto = r.strip_prefix("Downloading ")?;
    let (a, b) = (resto.rfind('(')?, resto.rfind(')')?);
    let dentro = resto.get(a + 1..b)?;
    let (num, unita) = dentro.split_at(dentro.find(|c: char| c.is_ascii_alphabetic())?);
    let n: f64 = num.trim().parse().ok()?;
    let k = match unita.trim() { "B" => 1.0, "KiB" | "kB" | "KB" => 1024.0, "MiB" | "MB" => 1048576.0, "GiB" | "GB" => 1073741824.0, _ => return None };
    Some((n * k) as u64)
}

/// Ogni secondo manda all'interfaccia quanto si è scaricato in questa fase (dai contatori di rete del PC),
/// la velocità e quanto c'è da scaricare in tutto. Evento "motore-velocita".
fn avvia_misura(app: AppHandle, fase: String, totale: std::sync::Arc<std::sync::atomic::AtomicU64>,
                fermo: std::sync::Arc<std::sync::atomic::AtomicBool>) -> std::thread::JoinHandle<()> {
    use std::sync::atomic::Ordering;
    std::thread::spawn(move || {
        let mut reti = match sysinfo::Networks::new_with_refreshed_list() { Ok(r) => r, Err(_) => return };
        // Conto solo la scheda di rete che riceve di più: in Windows lo stesso traffico passa anche da schede
        // virtuali (Hyper-V, VPN, WSL) e sommarle lo contava due volte.
        let ricevuti = |r: &sysinfo::Networks| -> std::collections::HashMap<String, u64> {
            r.iter().map(|(n, d)| (n.to_string_lossy().into_owned(), d.total_received())).collect()
        };
        let inizio = ricevuti(&reti);
        let scaricati_da = |ora: &std::collections::HashMap<String, u64>| -> u64 {
            ora.iter().map(|(n, b)| b.saturating_sub(*inizio.get(n).unwrap_or(b))).max().unwrap_or(0)
        };
        let (mut prima, mut velocita) = (0u64, 0.0f64);
        let mut t = std::time::Instant::now();
        while !fermo.load(Ordering::Relaxed) {
            std::thread::sleep(std::time::Duration::from_millis(250));
            if t.elapsed().as_millis() < 1000 { continue; }
            reti.refresh(true);
            let ora = scaricati_da(&ricevuti(&reti));
            let dt = t.elapsed().as_secs_f64();
            t = std::time::Instant::now();
            let v = ora.saturating_sub(prima) as f64 / dt;
            prima = ora;
            velocita = if velocita == 0.0 { v } else { velocita * 0.7 + v * 0.3 };
            let _ = app.emit("motore-velocita", json!({
                "fase": fase, "scaricati": ora, "totale": totale.load(Ordering::Relaxed), "velocita": velocita as u64
            }));
        }
    })
}

fn leggi_righe<R: Read>(r: R, mut f: impl FnMut(String)) {
    // uv e pip aggiornano la stessa riga con "\r": le tratto come righe nuove
    let mut buf = Vec::new();
    for b in BufReader::new(r).bytes().map_while(Result::ok) {
        if b == b'\n' || b == b'\r' {
            if !buf.is_empty() { f(String::from_utf8_lossy(&buf).trim().to_string()); buf.clear(); }
        } else { buf.push(b); }
    }
    if !buf.is_empty() { f(String::from_utf8_lossy(&buf).trim().to_string()); }
}

fn manda(app: &AppHandle, fase: &str, riga: &str) {
    if !riga.is_empty() { let _ = app.emit("motore-avanza", json!({ "fase": fase, "riga": riga })); }
}

/// Installa tutto. Gira in un thread: l'interfaccia segue l'evento "motore-avanza" e poi "motore-fine".
pub fn installa(app: AppHandle, gpu: bool) {
    std::thread::spawn(move || {
        let esito = installa_passi(&app, gpu);
        if let Err(e) = &esito { crate::registro::errore(&format!("Installazione del motore: {e}")); } else { crate::registro::info("Motore installato."); }
        let _ = app.emit("motore-fine", match esito { Ok(()) => json!({ "ok": true }), Err(e) => json!({ "ok": false, "errore": e }) });
    });
}

fn installa_passi(app: &AppHandle, gpu: bool) -> Result<(), String> {
    let dir = cartella(app);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(dir.join("pronto.json"));

    // 1. uv (un solo programma che scarica Python e le librerie)
    if uv(&dir).is_none() {
        let mut c = if cfg!(windows) {
            let mut c = Command::new("powershell");
            c.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "irm https://astral.sh/uv/install.ps1 | iex"]);
            c
        } else {
            let mut c = Command::new("sh");
            c.args(["-c", "curl -LsSf https://astral.sh/uv/install.sh | sh"]);
            c
        };
        ambiente(&mut c, &dir);
        esegui(app, "uv", c).map_err(|e| format!("Non riesco a scaricare il programma di installazione (uv). Controlla la connessione.\n{}", e))?;
    }
    let uv = uv(&dir).ok_or("Il programma di installazione (uv) non si trova dopo lo scaricamento.")?;

    // 2. Python 3.11 tutto suo
    if !python(&dir).exists() {
        let mut c = Command::new(&uv);
        c.args(["venv", "--python", "3.11", "--python-preference", "only-managed"]).arg(dir.join("venv"));
        ambiente(&mut c, &dir);
        esegui(app, "python", c)?;
    }
    let py = python(&dir);

    // 3. PyTorch (per separare la voce). Versione fissa: le più nuove non vanno d'accordo con Demucs.
    let mut c = Command::new(&uv);
    let intel_mac = cfg!(all(target_os = "macos", target_arch = "x86_64"));
    // sui Mac con Intel PyTorch si è fermato alla 2.2
    c.args(["pip", "install", "--python"]).arg(&py).args(if intel_mac { ["torch==2.2.2", "torchaudio==2.2.2"] } else { ["torch==2.5.1", "torchaudio==2.5.1"] });
    if !cfg!(target_os = "macos") {
        c.args(["--index-url", if gpu { "https://download.pytorch.org/whl/cu121" } else { "https://download.pytorch.org/whl/cpu" }]);
    }
    ambiente(&mut c, &dir);
    esegui(app, "torch", c)?;

    // 4. il resto
    let mut c = Command::new(&uv);
    c.args(["pip", "install", "--python"]).arg(&py)
        .args(["demucs==4.0.1", "faster-whisper==1.1.1", "pyphen==0.17.2", "soundfile==0.12.1", "imageio-ffmpeg==0.5.1", "num2words==0.5.14"])
        .args(LIBRERIE_V3)
        .args(if intel_mac { ["numpy<2", "onnxruntime==1.19.2"] } else if gpu && !cfg!(target_os = "macos") { ["numpy<2.2", ORT_GPU] } else { ["numpy<2.2", "onnxruntime==1.20.1"] });
    ambiente(&mut c, &dir);
    esegui(app, "librerie", c)?;

    // 5. i modelli, così la prima canzone non aspetta: Demucs (voce), Whisper (parole),
    //    FCPE (intonazione), GAME (note) e aligner (sillabe a tempo), circa 3 GB.
    //    Li scarica modelli.py: se l'antivirus blocca Python, usa curl di Windows.
    scrivi_script(&dir)?;
    let mut c = Command::new(&py);
    c.arg(dir.join("modelli.py")).arg("--cartella").arg(dir.join("modelli"))
        .arg("--torch").arg(dir.join("torch")).arg("--whisper").arg(MODELLO_PREDEFINITO);
    ambiente(&mut c, &dir);
    esegui(app, "modelli", c).map_err(|e| format!("Non riesco a scaricare i modelli. Controlla la connessione e che l'antivirus o il firewall non blocchino StarVoice, poi riprova.\n{}", e))?;

    // 6. pulizia: la cache dei pacchetti non serve più
    let _ = std::fs::remove_dir_all(dir.join("cache"));
    std::fs::write(dir.join("pronto.json"), json!({ "versione": VERSIONE_MOTORE, "gpu": gpu }).to_string()).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn disinstalla(app: &AppHandle) -> Result<(), String> {
    annulla();
    let dir = cartella(app);
    // per sicurezza: fuori dalla cartella normale cancello solo una cartella creata da StarVoice
    if file_dove(app).exists() && dir.file_name().map(|n| n != SOTTOCARTELLA).unwrap_or(true) {
        return Err(format!("La cartella {} non sembra quella del motore: cancellala a mano.", dir.display()));
    }
    if dir.exists() { std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?; }
    Ok(())
}

pub fn annulla() {
    if let Some(pid) = IN_CORSO.lock().unwrap().take() {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            let _ = Command::new("taskkill").args(["/T", "/F", "/PID", &pid.to_string()]).creation_flags(0x0800_0000).status();
        }
        #[cfg(unix)]
        { let _ = Command::new("kill").args(["-9", &format!("-{}", pid)]).status(); }
    }
}

#[derive(serde::Deserialize)]
pub struct Richiesta {
    pub ingresso: String,
    pub uscita: String,
    pub artista: String,
    pub titolo: String,
    pub anno: String,
    pub lingua: String,
    pub modello: String,
    pub testo: String,
    pub copertina: String,
    /// seconda lingua della canzone (facoltativa)
    #[serde(default)]
    pub lingua2: String,
    /// "demucs" (normale) o "roformer" (migliore, più lenta)
    #[serde(default)]
    pub separazione: String,
    /// solo voce e parole: restituisce il testo sentito, per confrontarlo
    #[serde(default)]
    pub solo_testo: bool,
    /// nome della cartella da creare (vuoto: "Artista - Titolo"); serve per rifare una canzone senza toccare l'originale
    #[serde(default)]
    pub nome_cartella: String,
    /// voce e base già separate della canzone da rifare: se ci sono, la separazione si salta
    #[serde(default)]
    pub voce_pronta: String,
    #[serde(default)]
    pub base_pronta: String,
}

/// Crea la canzone. Blocca finché non ha finito: chiamarla da un thread a parte.
/// Motore di una versione precedente: aggiunge quello che manca e lo segna come VERSIONE_MOTORE.
/// 2 → 3: requests e huggingface_hub (pochi secondi). 3 → 4: con la scheda video, onnxruntime-gpu (circa 200 MB, una volta).
fn ripara(app: &AppHandle, dir: &Path) -> Result<(), String> {
    let pronto: Value = match std::fs::read_to_string(dir.join("pronto.json")).ok().and_then(|t| serde_json::from_str(&t).ok()) { Some(v) => v, None => return Ok(()) };
    let v = pronto["versione"].as_u64().unwrap_or(0);
    if v < 2 || v >= VERSIONE_MOTORE as u64 { return Ok(()); }
    let gpu = pronto["gpu"].as_bool().unwrap_or(false);
    let uv = uv(dir).ok_or("Il motore va reinstallato: manca il programma di installazione.")?;
    if v < 3 {
        let mut c = Command::new(&uv);
        c.args(["pip", "install", "--python"]).arg(python(dir)).args(LIBRERIE_V3);
        ambiente(&mut c, dir);
        esegui(app, "audio", c).map_err(|e| format!("Non riesco a sistemare il motore (serve internet una volta). {e}"))?;
        crate::registro::info("Motore sistemato: aggiunte requests e huggingface_hub.");
        std::fs::write(dir.join("pronto.json"), json!({ "versione": 3, "gpu": gpu }).to_string()).map_err(|e| e.to_string())?;
    }
    if v < 4 && gpu && !cfg!(target_os = "macos") {
        let _ = app.emit("crea-avanza", json!({ "fase": "audio", "pct": 0, "msg": "Preparo la scheda video per tutti i passi (una volta sola, circa 200 MB)", "sec": 0 }));
        // onnxruntime e onnxruntime-gpu usano lo stesso nome: prima tolgo quello per il processore
        let mut c = Command::new(&uv);
        c.args(["pip", "uninstall", "--python"]).arg(python(dir)).arg("onnxruntime");
        ambiente(&mut c, dir);
        let _ = esegui(app, "audio", c);
        let mut c = Command::new(&uv);
        c.args(["pip", "install", "--python"]).arg(python(dir)).arg(ORT_GPU);
        ambiente(&mut c, dir);
        if let Err(e) = esegui(app, "audio", c) {
            // rimetto quello di prima (di solito è nella cache di uv) e la canzone si crea lo stesso, col processore;
            // la prossima volta si riprova (pronto.json resta alla versione 3)
            let mut c = Command::new(&uv);
            c.args(["pip", "install", "--python"]).arg(python(dir)).arg("onnxruntime==1.20.1");
            ambiente(&mut c, dir);
            let _ = esegui(app, "audio", c);
            crate::registro::info(&format!("Motore: non riesco a preparare la scheda video per tutti i passi, continuo col processore per RoFormer, sillabe e note. {}", e.lines().last().unwrap_or("")));
            let _ = app.emit("crea-avanza", json!({ "fase": "audio", "pct": 0, "msg": "La scheda video per tutti i passi non si prepara: continuo (alcuni passi col processore)", "sec": 0 }));
            return Ok(());
        }
        crate::registro::info("Motore sistemato: onnxruntime-gpu, così RoFormer, sillabe e note usano la scheda video.");
    }
    std::fs::write(dir.join("pronto.json"), json!({ "versione": VERSIONE_MOTORE, "gpu": gpu }).to_string()).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn crea(app: &AppHandle, r: Richiesta) -> Result<Value, String> {
    let dir = cartella(app);
    let py = python(&dir);
    if !py.exists() { return Err("Il motore non è installato.".into()); }
    ripara(app, &dir)?;
    scrivi_script(&dir)?;
    let gpu = stato(app)["gpu"].as_bool().unwrap_or(false);
    let mut file_testo = String::new();
    if !r.testo.trim().is_empty() {
        let p = dir.join("testo-utente.txt");
        std::fs::write(&p, &r.testo).map_err(|e| e.to_string())?;
        file_testo = p.to_string_lossy().into_owned();
    }
    let mut c = Command::new(&py);
    c.arg(dir.join("crea.py"))
        .args(["--ingresso", &r.ingresso, "--uscita", &r.uscita, "--artista", &r.artista, "--titolo", &r.titolo, "--anno", &r.anno])
        .args(["--lingua", &r.lingua, "--modello", if r.modello.is_empty() { MODELLO_PREDEFINITO } else { &r.modello }])
        .args(["--testo", &file_testo, "--copertina", &r.copertina, "--lingua2", &r.lingua2])
        .args(["--separazione", if r.separazione == "roformer" { "roformer" } else { "demucs" }])
        .arg("--modelli").arg(dir.join("hf"))
        .arg("--cartella-ai").arg(dir.join("modelli"));
    if gpu { c.arg("--gpu"); }
    if r.solo_testo { c.arg("--solo-testo"); }
    if !r.nome_cartella.trim().is_empty() { c.arg("--nome-cartella").arg(r.nome_cartella.trim()); }
    if !r.voce_pronta.is_empty() && !r.base_pronta.is_empty() { c.arg("--voce-pronta").arg(&r.voce_pronta).arg("--base-pronta").arg(&r.base_pronta); }
    ambiente(&mut c, &dir);
    c.stdout(Stdio::piped()).stderr(Stdio::piped()).stdin(Stdio::null());
    let mut figlio: Child = c.spawn().map_err(|e| format!("non riesco ad avviare il motore: {}", e))?;
    *IN_CORSO.lock().unwrap() = Some(figlio.id());
    let err = figlio.stderr.take().unwrap();
    let coda_err = std::thread::spawn(move || { let mut v = Vec::new(); leggi_righe(err, |r| { v.push(r); if v.len() > 12 { v.remove(0); } }); v });
    let mut fine: Option<Value> = None;
    let mut errore: Option<String> = None;
    for riga in BufReader::new(figlio.stdout.take().unwrap()).lines().map_while(Result::ok) {
        if let Ok(v) = serde_json::from_str::<Value>(&riga) {
            if v.get("fatto").is_some() || v.get("testo").is_some() { fine = Some(v.clone()); }
            if let Some(e) = v.get("errore").and_then(|e| e.as_str()) { errore = Some(e.to_string()); }
            if let Some(f) = v.get("hw").and_then(|f| f.as_str()) { registra_dispositivo(f, &v); }
            if v.get("tempi").is_some() { registra_tempi(&v); }
            let _ = app.emit("crea-avanza", v);
        }
    }
    let st = figlio.wait();
    let annullato = IN_CORSO.lock().unwrap().take().is_none();
    let st = st.map_err(|e| e.to_string())?;
    let righe_err = coda_err.join().unwrap_or_default();
    let _ = std::fs::remove_file(dir.join("testo-utente.txt"));
    if annullato && !st.success() { return Err("Annullato.".into()); }
    match (fine, errore) {
        (Some(v), _) if st.success() => Ok(v),
        (_, Some(e)) => Err(e),
        _ => Err(format!("Il motore si è fermato senza finire.\n{}", righe_err.join("\n"))),
    }
}

/// Nel registro: quale passo lavora con la scheda video e quale con il processore.
fn registra_dispositivo(fase: &str, v: &Value) {
    let passo = match fase {
        "audio" => "Preparo l'audio", "voce" => "Separo la voce", "parole" => "Riconosco le parole",
        "allineo" => "Sillabe a tempo", "note" => "Trovo le note", _ => fase,
    };
    let dove = if v["dove"].as_str() == Some("gpu") {
        format!("scheda video ({})", v["scheda"].as_str().unwrap_or("NVIDIA"))
    } else { "processore".to_string() };
    let nota = v["nota"].as_str().unwrap_or("");
    crate::registro::info(&format!("Crea canzone · {passo}: {dove}{}", if nota.is_empty() { String::new() } else { format!(" · {nota}") }));
}

fn durata(s: u64) -> String {
    if s >= 60 { format!("{} min {} s", s / 60, s % 60) } else { format!("{s} s") }
}

/// Nel registro: quanto è durato ogni passo e cosa hanno fatto intonazione e pulizia delle note.
fn registra_tempi(v: &Value) {
    let nomi = [("audio", "audio"), ("voce", "voce"), ("parole", "parole"), ("allineo", "sillabe"), ("note", "note"), ("scrivo", "scrittura")];
    let mut parti: Vec<String> = Vec::new();
    for (k, n) in nomi {
        if let Some(s) = v["tempi"][k].as_u64() { parti.push(format!("{n} {}", durata(s))); }
    }
    let tot = v["totale"].as_u64().unwrap_or(0);
    let esito = if v["esito"].as_str() == Some("errore") { " (finita con un errore)" } else { "" };
    crate::registro::info(&format!("Crea canzone · tempi: {} · totale {}{esito}", parti.join(" · "), durata(tot)));
    let r = &v["resoconto"];
    let mut cose: Vec<String> = Vec::new();
    let i = &r["intonazione"];
    if i["usato"].as_bool() == Some(true) {
        cose.push(format!("intonazione con FCPE + RMVPE (d'accordo {}%, {} frame corretti d'ottava)", i["accordo"].as_u64().unwrap_or(0), i["ottave_corrette"].as_u64().unwrap_or(0)));
    } else if i.is_object() {
        cose.push(format!("intonazione solo con FCPE ({})", i["motivo"].as_str().unwrap_or("")));
    }
    if let Some(n) = r["ottave_game"].as_u64() { if n > 0 { cose.push(format!("{n} note riportate all'ottava giusta")); } }
    let n = &r["note"];
    if n.is_object() {
        let mut t = format!("note unite {}", n["unite"].as_u64().unwrap_or(0));
        if let Some(k) = n["tonalita"].as_str() { t += &format!(", tonalità {k} ({}% delle note nella scala)", n["note_nella_scala"].as_u64().unwrap_or(0)); }
        if let Some(m) = n["motivo"].as_str() { t += &format!(", {m}"); } else { t += &format!(", note fuori tonalità corrette {}", n["corrette"].as_u64().unwrap_or(0)); }
        let (l, k) = (n["libere"].as_u64().unwrap_or(0), n["tenute"].as_u64().unwrap_or(0));
        if l + k > 0 { t += &format!(", testo tra parentesi: {l} note libere (coro), {k} cantate dalla voce principale"); }
        cose.push(t);
    }
    if !cose.is_empty() { crate::registro::info(&format!("Crea canzone · {}", cose.join(" · "))); }
}

/// Apre la cartella nel gestore dei file del sistema.
pub fn apri_cartella(p: &str) {
    let prog = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    let _ = Command::new(prog).arg(p).spawn();
}

#[cfg(test)]
mod prove_scaricamento {
    #[test]
    fn righe_di_uv() {
        assert_eq!(super::byte_annunciati("Downloading torch (2.0GiB)"), Some(2147483648));
        assert_eq!(super::byte_annunciati("Downloading numpy (15.6MiB)"), Some(16357785));
        assert_eq!(super::byte_annunciati(" Downloaded numpy"), None);
        assert_eq!(super::byte_annunciati("Downloading cpython-3.11.11-windows-x86_64-none (download) (20.4MiB)"), Some(21390950));
    }
}
