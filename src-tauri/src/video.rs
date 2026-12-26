//! Video che il programma non sa mostrare (AVI, DivX, Xvid, WMV, FLV, MPEG...):
//! li converte una volta sola in MP4 (H.264) con ffmpeg e li tiene in una cartella di copie.
//! ffmpeg: quello del motore di "Crea canzone" se c'è, altrimenti lo scarica (una volta sola).

use serde_json::json;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

static IN_CORSO: Mutex<Option<u32>> = Mutex::new(None);

fn senza_finestra(c: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    let _ = c;
}

fn cartella_ffmpeg(app: &AppHandle) -> PathBuf {
    app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("StarVoice")).join("ffmpeg")
}

fn cartella_copie(app: &AppHandle) -> PathBuf {
    app.path().app_cache_dir().unwrap_or_else(|_| std::env::temp_dir().join("StarVoice")).join("video")
}

fn nome_exe() -> &'static str { if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" } }

fn cerca_in(dir: &Path, prefisso: &str) -> Option<PathBuf> {
    if !dir.exists() { return None; }
    walkdir::WalkDir::new(dir).max_depth(8).into_iter().filter_map(|e| e.ok())
        .find(|e| e.file_type().is_file() && e.file_name().to_string_lossy().starts_with(prefisso)
            && (cfg!(not(windows)) || e.file_name().to_string_lossy().ends_with(".exe")))
        .map(|e| e.into_path())
}

/// Trova ffmpeg: prima quello scaricato per i video, poi quello del motore, poi quello del sistema.
pub fn trova(app: &AppHandle) -> Option<PathBuf> {
    let mio = cartella_ffmpeg(app);
    if let Some(p) = cerca_in(&mio, nome_exe()).filter(|p| p.file_name().map(|n| n == nome_exe()).unwrap_or(false)) { return Some(p); }
    let motore = crate::motore::cartella(app).join("venv");
    if let Some(p) = cerca_in(&motore, "ffmpeg-") { return Some(p); } // imageio-ffmpeg lo chiama ffmpeg-<versione>
    let mut c = Command::new(nome_exe());
    c.arg("-version").stdout(Stdio::null()).stderr(Stdio::null());
    senza_finestra(&mut c);
    if c.status().map(|s| s.success()).unwrap_or(false) { return Some(PathBuf::from(nome_exe())); }
    None
}

fn indirizzo() -> (&'static str, &'static str) {
    if cfg!(windows) {
        ("https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip", "ffmpeg.zip")
    } else if cfg!(target_os = "macos") {
        ("https://evermeet.cx/ffmpeg/getrelease/zip", "ffmpeg.zip")
    } else {
        ("https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz", "ffmpeg.tar.xz")
    }
}

fn dimensione(p: &Path) -> u64 {
    if !p.exists() { return 0; }
    walkdir::WalkDir::new(p).into_iter().filter_map(|e| e.ok()).filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum()
}

fn conta_video(p: &Path) -> u64 {
    if !p.exists() { return 0; }
    walkdir::WalkDir::new(p).into_iter().filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file() && e.path().extension().map(|x| x.eq_ignore_ascii_case("mp4")).unwrap_or(false)).count() as u64
}

/// Cosa c'è e cosa servirebbe scaricare: lo mostra l'interfaccia prima di chiedere il consenso.
pub fn stato(app: &AppHandle, chiedi_peso: bool) -> serde_json::Value {
    let presente = trova(app);
    let (url, _) = indirizzo();
    let mut mb_scarico: Option<u64> = None;
    if presente.is_none() && chiedi_peso {
        let mut c = Command::new("curl");
        c.args(["-sIL", "--max-time", "12", url]);
        senza_finestra(&mut c);
        if let Ok(o) = c.output() {
            let t = String::from_utf8_lossy(&o.stdout).to_lowercase();
            mb_scarico = t.lines().filter_map(|l| l.strip_prefix("content-length:")).filter_map(|v| v.trim().parse::<u64>().ok()).filter(|v| *v > 1_000_000).last().map(|b| (b + 524_288) / 1_048_576);
        }
    }
    json!({
        "presente": presente.is_some(),
        "daMotore": presente.as_ref().map(|p| p.starts_with(crate::motore::cartella(app))).unwrap_or(false),
        "cartella": cartella_ffmpeg(app).to_string_lossy(),
        "cartellaCopie": cartella_copie(app).to_string_lossy(),
        "indirizzo": url,
        "mbScarico": mb_scarico,
        "mbConvertitore": dimensione(&cartella_ffmpeg(app)) / 1_048_576,
        "mbCopie": dimensione(&cartella_copie(app)) / 1_048_576,
        "kbConvertitore": dimensione(&cartella_ffmpeg(app)) / 1024,
        "kbCopie": dimensione(&cartella_copie(app)) / 1024,
        "nCopie": conta_video(&cartella_copie(app)),
        "convertitoreSistema": presente.as_ref().map(|p| !p.starts_with(cartella_ffmpeg(app)) && !p.starts_with(crate::motore::cartella(app))).unwrap_or(false),
        "sistema": if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "mac" } else { "linux" },
    })
}

/// Cancella il convertitore scaricato e/o le copie dei video.
pub fn pulisci(app: &AppHandle, convertitore: bool, copie: bool) -> Result<(), String> {
    annulla();
    if convertitore { let d = cartella_ffmpeg(app); if d.exists() { std::fs::remove_dir_all(d).map_err(|e| e.to_string())?; } }
    if copie { let d = cartella_copie(app); if d.exists() { std::fs::remove_dir_all(d).map_err(|e| e.to_string())?; } }
    Ok(())
}

fn scarica(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = cartella_ffmpeg(app);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let (url, archivio) = indirizzo();
    { let v_ = json!({ "fase": "scarico", "pct": 0 }); crate::tv::inoltra("video-avanza", &v_); let _ = app.emit("video-avanza", v_); }
    let dest = dir.join(archivio);
    let mut c = Command::new("curl");
    c.args(["-L", "--fail", "--silent", "--show-error", "-o"]).arg(&dest).arg(url);
    senza_finestra(&mut c);
    let st = c.status().map_err(|e| format!("non riesco ad avviare curl: {}", e))?;
    if !st.success() { return Err("Non riesco a scaricare il convertitore video (serve internet, una volta sola).".into()); }
    { let v_ = json!({ "fase": "scarico", "pct": 100 }); crate::tv::inoltra("video-avanza", &v_); let _ = app.emit("video-avanza", v_); }
    let mut c = Command::new("tar");
    c.arg("-xf").arg(&dest).arg("-C").arg(&dir);
    senza_finestra(&mut c);
    let st = c.status().map_err(|e| format!("non riesco ad avviare tar: {}", e))?;
    let _ = std::fs::remove_file(&dest);
    if !st.success() { return Err("Non riesco a estrarre il convertitore video.".into()); }
    let trovato = cerca_in(&dir, nome_exe()).ok_or("Il convertitore video scaricato non contiene ffmpeg.")?;
    // tengo solo ffmpeg: il resto dell'archivio (ffprobe, ffplay, documenti) non serve
    let exe = dir.join(nome_exe());
    if trovato != exe { std::fs::rename(&trovato, &exe).map_err(|e| e.to_string())?; }
    if let Ok(voci) = std::fs::read_dir(&dir) {
        for v in voci.flatten() { if v.path() != exe { if v.path().is_dir() { let _ = std::fs::remove_dir_all(v.path()); } else { let _ = std::fs::remove_file(v.path()); } } }
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755));
    }
    Ok(exe)
}

fn impronta(p: &Path) -> String {
    // nome della copia: cambia se cambia il file (percorso, dimensione, data)
    let m = std::fs::metadata(p).ok();
    let chiave = format!("{}|{}|{:?}", p.display(), m.as_ref().map(|m| m.len()).unwrap_or(0), m.and_then(|m| m.modified().ok()));
    let mut h: u64 = 0xcbf29ce484222325;
    for b in chiave.bytes() { h ^= b as u64; h = h.wrapping_mul(0x100000001b3); }
    format!("{:016x}", h)
}

/// Se c'è già la copia MP4 la restituisce subito, senza convertire.
pub fn copia_pronta(app: &AppHandle, percorso: &str) -> Option<String> {
    let p = cartella_copie(app).join(format!("{}.mp4", impronta(Path::new(percorso))));
    if p.exists() { Some(p.to_string_lossy().into_owned()) } else { None }
}

/// Converte il video in MP4. Manda "video-avanza" con la percentuale. Blocca: chiamarla da un thread.
pub fn converti(app: &AppHandle, percorso: &str, permesso_scarico: bool) -> Result<String, String> {
    if let Some(p) = copia_pronta(app, percorso) { return Ok(p); }
    let ingresso = Path::new(percorso);
    let dir = cartella_copie(app);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let finale = dir.join(format!("{}.mp4", impronta(ingresso)));
    converti_in(app, ingresso, &finale, permesso_scarico, false)
}

/// Converte il video e mette l'MP4 nella cartella della canzone, accanto all'originale;
/// aggiorna #VIDEO nel .txt (con copia .bak) e, se richiesto, sposta il vecchio video nel Cestino.
pub fn converti_nella_cartella(app: &AppHandle, percorso: &str, txt: &str, cestina: bool, permesso_scarico: bool) -> Result<serde_json::Value, String> {
    let ingresso = Path::new(percorso);
    let cartella = ingresso.parent().ok_or("cartella del video non trovata")?;
    let nome = ingresso.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "video".into());
    let mut finale = cartella.join(format!("{}.mp4", nome));
    if finale.exists() { finale = cartella.join(format!("{} (convertito).mp4", nome)); }
    // se l'audio della canzone è dentro questo stesso video, lo tengo e non cestino l'originale
    let audio_qui = crate::canzoni::descrivi(Path::new(txt)).and_then(|c| c.audio).map(|a| Path::new(&a) == ingresso).unwrap_or(false);
    let fatto = converti_in(app, ingresso, &finale, permesso_scarico, audio_qui)?;
    let nome_mp4 = finale.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    crate::canzoni::imposta_intestazione(Path::new(txt), "VIDEO", &nome_mp4)
        .map_err(|e| format!("Il video è convertito ({}), ma non riesco a scrivere il .txt: {}", nome_mp4, e))?;
    let mut nel_cestino = false;
    if cestina && !audio_qui { nel_cestino = trash::delete(ingresso).is_ok(); }
    Ok(json!({ "video": fatto, "nome": nome_mp4, "cestino": nel_cestino, "audioNelVideo": audio_qui }))
}

fn converti_in(app: &AppHandle, ingresso: &Path, finale: &Path, permesso_scarico: bool, con_audio: bool) -> Result<String, String> {
    if !ingresso.exists() { return Err("Il file video non esiste.".into()); }
    let ff = match trova(app) {
        Some(f) => f,
        None if permesso_scarico => scarica(app)?,
        None => return Err("serve-convertitore".into()),
    };
    let temp = finale.with_extension("parziale.mp4");
    let mut c = Command::new(&ff);
    c.args(["-y", "-v", "error", "-nostats", "-progress", "pipe:1", "-i"]).arg(ingresso)
        .args(if con_audio { &["-c:a", "aac", "-b:a", "192k"][..] } else { &["-an", "-sn", "-dn"][..] })
        .args(["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
               "-vf", "scale='min(1920,iw)':-2", "-movflags", "+faststart"]).arg(&temp)
        .stdout(Stdio::piped()).stderr(Stdio::piped()).stdin(Stdio::null());
    senza_finestra(&mut c);
    let mut figlio = c.spawn().map_err(|e| format!("non riesco ad avviare ffmpeg: {}", e))?;
    *IN_CORSO.lock().unwrap() = Some(figlio.id());
    let durata = durata_secondi(&ff, ingresso);
    let mut err = figlio.stderr.take().unwrap();
    let t = std::thread::spawn(move || { let mut s = String::new(); let _ = err.read_to_string(&mut s); s });
    for riga in BufReader::new(figlio.stdout.take().unwrap()).lines().map_while(Result::ok) {
        if let Some(v) = riga.strip_prefix("out_time_us=").or_else(|| riga.strip_prefix("out_time_ms=")) {
            if let (Ok(us), Some(d)) = (v.trim().parse::<f64>(), durata) {
                { let v_ = json!({ "fase": "converto", "pct": (us / 1e6 / d * 100.0).clamp(0.0, 99.0) }); crate::tv::inoltra("video-avanza", &v_); let _ = app.emit("video-avanza", v_); }
            }
        }
    }
    let st = figlio.wait().map_err(|e| e.to_string())?;
    let annullato = IN_CORSO.lock().unwrap().take().is_none();
    let errori = t.join().unwrap_or_default();
    if !st.success() {
        let _ = std::fs::remove_file(&temp);
        return Err(if annullato { "Annullato.".into() } else { format!("Non riesco a convertire il video.\n{}", errori.lines().rev().take(4).collect::<Vec<_>>().join("\n")) });
    }
    std::fs::rename(&temp, finale).map_err(|e| e.to_string())?;
    { let v_ = json!({ "fase": "fatto", "pct": 100 }); crate::tv::inoltra("video-avanza", &v_); let _ = app.emit("video-avanza", v_); }
    Ok(finale.to_string_lossy().into_owned())
}

fn durata_secondi(ff: &Path, p: &Path) -> Option<f64> {
    let mut c = Command::new(ff);
    c.arg("-i").arg(p).stdout(Stdio::null()).stderr(Stdio::piped());
    senza_finestra(&mut c);
    let out = c.output().ok()?;
    let s = String::from_utf8_lossy(&out.stderr);
    let i = s.find("Duration: ")? + 10;
    let t: Vec<f64> = s[i..i + 11].split(':').filter_map(|x| x.trim().parse().ok()).collect();
    if t.len() == 3 { Some(t[0] * 3600.0 + t[1] * 60.0 + t[2]) } else { None }
}

pub fn annulla() {
    if let Some(pid) = IN_CORSO.lock().unwrap().take() {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            let _ = Command::new("taskkill").args(["/T", "/F", "/PID", &pid.to_string()]).creation_flags(0x0800_0000).status();
        }
        #[cfg(unix)]
        { let _ = Command::new("kill").args(["-9", &pid.to_string()]).status(); }
    }
}
