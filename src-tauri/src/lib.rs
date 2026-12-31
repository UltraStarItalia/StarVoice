//! StarVoice - il karaoke di UltraStar Italia (programma per Windows, Mac e Linux)

mod aggiorna;
mod analisi;
mod canzoni;
mod controllo;
mod eco;
mod esibizione;
mod intonazione;
mod microfoni;
mod motore;
mod telefono;
mod registro;
mod osserva;
mod tv;
mod video;

use std::path::Path;

#[tauri::command]
async fn cerca_canzoni(cartelle: Vec<String>) -> Vec<canzoni::Canzone> {
    registro::info(&format!("Ricerca canzoni in {} cartelle", cartelle.len()));
    let l = tauri::async_runtime::spawn_blocking(move || canzoni::cerca(&cartelle)).await.unwrap_or_default();
    registro::info(&format!("Trovate {} canzoni", l.len()));
    l
}

#[tauri::command]
fn leggi_canzone(percorso: String) -> Result<serde_json::Value, String> {
    let p = Path::new(&percorso);
    let testo = canzoni::leggi_testo(p).map_err(|e| e.to_string())?;
    let info = canzoni::descrivi(p).ok_or("Questo file non sembra una canzone UltraStar")?;
    Ok(serde_json::json!({ "txt": testo, "info": info }))
}

#[tauri::command]
fn salva_gap(percorso: String, gap: i64) -> Result<(), String> {
    canzoni::salva_gap(Path::new(&percorso), gap).map_err(|e| e.to_string())
}

#[tauri::command]
fn elenca_microfoni() -> Vec<microfoni::Microfono> {
    microfoni::elenca()
}

#[tauri::command]
fn avvia_microfoni(app: tauri::AppHandle, assegnazioni: Vec<microfoni::Assegnazione>) {
    microfoni::avvia(assegnazioni, app);
}

#[tauri::command]
fn ferma_microfoni() {
    microfoni::ferma();
}

#[tauri::command]
fn imposta_soglia(soglia: f32) {
    microfoni::imposta_soglia(soglia);
}

#[tauri::command]
fn imposta_cuffia(attivo: bool, volume: f32, eco: f32) {
    microfoni::imposta_monitor(attivo, volume, eco);
}

/* ---------- riascolto dell'esibizione ---------- */
fn cartella_esibizione(app: &tauri::AppHandle) -> std::path::PathBuf {
    use tauri::Manager;
    app.path().app_cache_dir().unwrap_or_else(|_| std::env::temp_dir().join("StarVoice")).join("esibizione")
}

/// La canzone parte o riprende al punto `ms` della musica: da qui si registra la voce.
#[tauri::command]
fn registra_inizia(app: tauri::AppHandle, ms: f64) { microfoni::registra_inizia(cartella_esibizione(&app), ms); }

#[tauri::command]
fn registra_pausa() { microfoni::registra_pausa(); }

/// Canzone finita: chiude la registrazione e dice dove sono i file della voce.
#[tauri::command]
async fn registra_fine() -> String {
    tauri::async_runtime::spawn_blocking(microfoni::registra_fine).await.unwrap_or_else(|_| "{\"tracce\":[]}".into())
}

/// Unisce voce e musica e salva il file in Musica › StarVoice. Restituisce il percorso.
#[tauri::command]
async fn esibizione_salva(app: tauri::AppHandle, mut richiesta: esibizione::Richiesta) -> Result<String, String> {
    use tauri::Manager;
    let base = app.path().audio_dir().or_else(|_| app.path().document_dir()).map_err(|e| e.to_string())?;
    richiesta.cartella = base.join("StarVoice").to_string_lossy().into_owned();
    // solo i file della voce registrati da StarVoice
    let mie = cartella_esibizione(&app);
    if richiesta.tracce.iter().any(|t| !std::path::Path::new(&t.file).starts_with(&mie)) { return Err("file della voce non valido".into()); }
    let r = tauri::async_runtime::spawn_blocking(move || esibizione::salva(richiesta)).await.map_err(|e| e.to_string())?;
    match &r { Ok(p) => registro::info(&format!("Esibizione salvata: {}", p.display())), Err(e) => registro::errore(&format!("Salvataggio esibizione: {e}")) }
    r.map(|p| p.to_string_lossy().into_owned())
}

/// Legge un file (audio) e lo passa così com'è all'interfaccia, senza conversioni.
#[tauri::command]
async fn leggi_file(percorso: String) -> Result<tauri::ipc::Response, String> {
    let byte = tauri::async_runtime::spawn_blocking(move || std::fs::read(percorso)).await.map_err(|e| e.to_string())?.map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(byte))
}

/// Copia dei dati di StarVoice (profili, record, preferiti, playlist, impostazioni): solo file .json scelti da chi usa il PC.
#[tauri::command]
fn salva_copia_dati(percorso: String, testo: String) -> Result<(), String> {
    let p = Path::new(&percorso);
    if p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("json")) != Some(true) { return Err("La copia dei dati va salvata come file .json".into()); }
    std::fs::write(p, testo).map_err(|e| e.to_string())?;
    registro::info(&format!("Copia dei dati salvata in {}", p.display()));
    Ok(())
}

#[tauri::command]
fn leggi_copia_dati(percorso: String) -> Result<String, String> {
    let p = Path::new(&percorso);
    if p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("json")) != Some(true) { return Err("Scegli un file .json salvato da StarVoice".into()); }
    let m = std::fs::metadata(p).map_err(|e| e.to_string())?;
    if m.len() > 200 * 1024 * 1024 { return Err("Il file è troppo grande per essere una copia di StarVoice".into()); }
    std::fs::read_to_string(p).map_err(|e| e.to_string())
}

/// Scrive il .txt modificato nell'editor (tiene una copia .bak della versione di prima).
#[tauri::command]
fn salva_testo(percorso: String, testo: String) -> Result<(), String> {
    let p = Path::new(&percorso);
    if p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("txt")) != Some(true) { return Err("Si possono salvare solo file .txt".into()); }
    if p.exists() { std::fs::copy(p, p.with_extension("txt.bak")).map_err(|e| e.to_string())?; }
    // stessa codifica del file di prima (Windows-1252 o UTF-8), così gli accenti restano giusti anche negli altri programmi
    canzoni::scrivi_txt(p, &testo.replace("\r\n", "\n").replace('\n', "\r\n")).map_err(|e| e.to_string())
}

#[tauri::command]
fn motore_stato(app: tauri::AppHandle) -> serde_json::Value { motore::stato(&app) }

#[tauri::command]
fn motore_installa(app: tauri::AppHandle, gpu: bool) { motore::installa(app, gpu); }

#[tauri::command]
fn motore_disinstalla(app: tauri::AppHandle) -> Result<(), String> { motore::disinstalla(&app) }

#[tauri::command]
fn motore_cartella(app: tauri::AppHandle, dentro: String) -> Result<serde_json::Value, String> { motore::scegli_cartella(&app, &dentro) }

#[tauri::command]
fn motore_annulla() { motore::annulla(); }

#[tauri::command]
async fn crea_canzone(app: tauri::AppHandle, richiesta: motore::Richiesta) -> Result<serde_json::Value, String> {
    registro::info(&format!("Crea canzone: {}", richiesta.ingresso));
    segna("Crea canzone", tauri::async_runtime::spawn_blocking(move || motore::crea(&app, richiesta)).await.map_err(|e| e.to_string())?)
}

/// Se un comando non riesce, lo scrive nel log (tranne quando l'ha annullato l'utente).
fn segna<T>(cosa: &str, r: Result<T, String>) -> Result<T, String> {
    if let Err(e) = &r { if e != "Annullato." { registro::errore(&format!("{cosa}: {e}")); } }
    r
}

#[tauri::command]
fn apri_cartella(percorso: String) { motore::apri_cartella(&percorso); }

/// Video non leggibile dal programma (AVI, DivX...): copia MP4 già pronta, se c'è.
#[tauri::command]
fn video_pronto(app: tauri::AppHandle, percorso: String) -> Option<String> { video::copia_pronta(&app, &percorso) }

#[tauri::command]
async fn converti_video(app: tauri::AppHandle, percorso: String, scarica: bool) -> Result<String, String> {
    segna("Conversione video", tauri::async_runtime::spawn_blocking(move || video::converti(&app, &percorso, scarica)).await.map_err(|e| e.to_string())?)
}

#[tauri::command]
async fn video_stato(app: tauri::AppHandle, peso: bool) -> serde_json::Value {
    tauri::async_runtime::spawn_blocking(move || video::stato(&app, peso)).await.unwrap_or_default()
}

#[tauri::command]
fn video_pulisci(app: tauri::AppHandle, convertitore: bool, copie: bool) -> Result<(), String> { video::pulisci(&app, convertitore, copie) }

#[tauri::command]
async fn converti_video_cartella(app: tauri::AppHandle, percorso: String, txt: String, cestina: bool, scarica: bool) -> Result<serde_json::Value, String> {
    segna("Conversione video", tauri::async_runtime::spawn_blocking(move || video::converti_nella_cartella(&app, &percorso, &txt, cestina, scarica)).await.map_err(|e| e.to_string())?)
}

#[tauri::command]
fn annulla_video() { video::annulla(); }

/// Schermo intero della finestra (modalità TV). Senza "attivo" lo inverte. Restituisce lo stato nuovo.
#[tauri::command]
fn schermo_intero(window: tauri::WebviewWindow, attivo: Option<bool>) -> bool {
    let ora = window.is_fullscreen().unwrap_or(false);
    let nuovo = attivo.unwrap_or(!ora);
    let _ = window.set_fullscreen(nuovo);
    nuovo
}

/// Per l'editor: volume e nota cantata ogni 10 ms del file audio (meglio la traccia della sola voce).
#[tauri::command]
async fn analizza_voce(percorso: String) -> Result<analisi::Analisi, String> {
    tauri::async_runtime::spawn_blocking(move || analisi::analizza(Path::new(&percorso))).await.map_err(|e| e.to_string())?
}

/// Forma d'onda della canzone per la barra di avanzamento.
/// Osserva le cartelle delle canzoni: quando cambia qualcosa arriva l'evento "canzoni-cambiate".
#[tauri::command]
fn osserva_cartelle(app: tauri::AppHandle, cartelle: Vec<String>) -> Result<(), String> {
    segna("Osservazione delle cartelle", osserva::avvia(app, cartelle))
}

/// true se nelle cartelle è cambiato qualcosa dall'ultima volta.
#[tauri::command]
fn canzoni_cambiate() -> bool { osserva::cambiate() }

/// Registro (log): scrive una riga (usato dalle pagine per i loro errori).
#[tauri::command]
fn log_scrivi(livello: String, testo: String) {
    let l: String = livello.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(12).collect::<String>().to_uppercase();
    registro::scrivi(if l.is_empty() { "PAGINA" } else { &l }, &testo);
}

/// Il contenuto del log e dove si trova.
#[tauri::command]
fn log_leggi(app: tauri::AppHandle) -> serde_json::Value {
    let p = registro::percorso();
    serde_json::json!({
        "versione": app.package_info().version.to_string(),
        "testo": registro::leggi(),
        "percorso": p.as_ref().map(|x| x.to_string_lossy().into_owned()),
        "cartella": p.as_ref().and_then(|x| x.parent()).map(|x| x.to_string_lossy().into_owned()),
    })
}

/// Cancella il log (dalla pagina Assistenza, dopo la conferma).
#[tauri::command]
fn log_cancella() -> Result<(), String> { registro::svuota() }

/// Salva una copia del log sul Desktop, pronta da allegare sul forum.
#[tauri::command]
fn log_salva(app: tauri::AppHandle) -> Result<String, String> {
    use tauri::Manager;
    let dest = app.path().desktop_dir().or_else(|_| app.path().document_dir()).map_err(|e| e.to_string())?;
    registro::salva_in(&dest).map(|p| p.to_string_lossy().into_owned())
}

/// Video online: scrive (o toglie, se vuoto) il link YouTube nel .txt della canzone come #VIDEOURL.
#[tauri::command]
fn video_online_imposta(txt: String, url: String) -> Result<String, String> {
    let url = url.trim();
    let valore = if url.is_empty() {
        String::new()
    } else {
        let id = canzoni::id_youtube(url).ok_or("Il link non sembra un video di YouTube.")?;
        format!("https://www.youtube.com/watch?v={id}")
    };
    canzoni::imposta_intestazione(std::path::Path::new(&txt), "VIDEOURL", &valore).map_err(|e| e.to_string())?;
    Ok(valore)
}

/// Telefono come microfono: avvia il server (una volta) e dà l'indirizzo col codice QR.
#[tauri::command]
fn telefono_avvia(app: tauri::AppHandle, testi: Option<serde_json::Value>) -> Result<telefono::Indirizzo, String> {
    let r = telefono::avvia(&app, testi.unwrap_or(serde_json::Value::Null));
    match &r { Ok(i) => registro::info(&format!("Telefono come microfono: server pronto sulla porta {}", i.porta)), Err(e) => registro::errore(&format!("Telefono come microfono: {e}")) }
    r
}

#[tauri::command]
fn telefono_elenco() -> Vec<telefono::Collegato> { telefono::collegati() }

/// Stato del gioco da mostrare su un telefono (nome, colore, testo, punti...).
#[tauri::command]
fn telefono_stato(posto: usize, stato: serde_json::Value) { telefono::imposta_stato(posto, &stato); }

/// Coda delle canzoni e nomi dei cantanti, per il telefono usato come telecomando.
#[tauri::command]
fn telefono_coda(coda: serde_json::Value) { telefono::imposta_coda(&coda); }

#[tauri::command]
async fn onda_audio(percorso: String, punti: usize) -> Result<analisi::Onda, String> {
    tauri::async_runtime::spawn_blocking(move || analisi::onda(Path::new(&percorso), punti)).await.map_err(|e| e.to_string())?
}

/// Controlla le canzoni delle cartelle e restituisce i problemi trovati.
#[tauri::command]
async fn controlla_canzoni(cartelle: Vec<String>) -> Vec<controllo::Esito> {
    tauri::async_runtime::spawn_blocking(move || controllo::controlla(&cartelle)).await.unwrap_or_default()
}

/// Elenco delle canzoni salvato su file (con migliaia di canzoni la memoria del browser non basta).
#[tauri::command]
fn libreria_scrivi(app: tauri::AppHandle, testo: String) -> Result<(), String> {
    use tauri::Manager;
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let temp = dir.join("libreria.json.nuovo");
    std::fs::write(&temp, testo).map_err(|e| e.to_string())?;
    std::fs::rename(temp, dir.join("libreria.json")).map_err(|e| e.to_string())
}

#[tauri::command]
fn libreria_leggi(app: tauri::AppHandle) -> String {
    use tauri::Manager;
    app.path().app_data_dir().ok().and_then(|d| std::fs::read_to_string(d.join("libreria.json")).ok()).unwrap_or_else(|| "[]".into())
}

/// Chiude il programma (spegne prima i microfoni e ferma i lavori in corso).
#[tauri::command]
fn esci(app: tauri::AppHandle) {
    microfoni::ferma();
    video::annulla();
    motore::annulla();
    app.exit(0);
}

/// Gioca sulla TV: avvia la pagina per il browser della TV e dà indirizzo e codice.
#[tauri::command]
fn tv_avvia(app: tauri::AppHandle) -> Result<tv::InfoTv, String> {
    let r = tv::avvia(&app, esegui_per_tv);
    if let Err(e) = &r { registro::errore(&format!("Gioca sulla TV: {e}")); }
    r
}

#[tauri::command]
fn tv_stato() -> Option<tv::InfoTv> { tv::stato() }

#[tauri::command]
fn tv_nuovo_codice() -> Option<tv::InfoTv> { tv::nuovo() }

/// «Scollega tutte le TV»: le TV già entrate dovranno rimettere il codice.
#[tauri::command]
fn tv_scollega(app: tauri::AppHandle) -> Option<tv::InfoTv> {
    use tauri::Manager;
    tv::scollega(&app.path().app_data_dir().ok()?)
}

/// Le impostazioni del PC (cantanti, microfoni, cartelle...) da copiare sulla TV.
#[tauri::command]
fn tv_impostazioni(testo: String) { tv::imposta_impostazioni(testo); }

fn arg<T: serde::de::DeserializeOwned>(a: &serde_json::Value, k: &str) -> Result<T, String> {
    serde_json::from_value(a.get(k).cloned().unwrap_or(serde_json::Value::Null)).map_err(|e| format!("{k}: {e}"))
}

fn j<T: serde::Serialize>(v: T) -> Result<serde_json::Value, String> { serde_json::to_value(v).map_err(|e| e.to_string()) }

/// I comandi che la TV può usare (gli stessi delle pagine, ma solo quelli che servono per cantare).
/// Niente comandi che scrivono nei file delle canzoni (GAP, video, conversione della cartella): quelli si usano dal PC.
fn esegui_per_tv(app: &tauri::AppHandle, cmd: &str, a: serde_json::Value) -> Result<serde_json::Value, String> {
    use tauri::async_runtime::block_on;
    let app = app.clone();
    match cmd {
        "cerca_canzoni" => j(block_on(cerca_canzoni(arg(&a, "cartelle")?))),
        "leggi_canzone" => leggi_canzone(arg(&a, "percorso")?),
        "elenca_microfoni" => j(elenca_microfoni()),
        "avvia_microfoni" => j(avvia_microfoni(app, arg(&a, "assegnazioni")?)),
        "ferma_microfoni" => j(ferma_microfoni()),
        "imposta_soglia" => j(imposta_soglia(arg(&a, "soglia")?)),
        "imposta_cuffia" => j(imposta_cuffia(arg(&a, "attivo")?, arg(&a, "volume")?, arg(&a, "eco")?)),
        "video_pronto" => j(video_pronto(app, arg(&a, "percorso")?)),
        "converti_video" => j(block_on(converti_video(app, arg(&a, "percorso")?, arg(&a, "scarica")?))?),
        "video_stato" => j(block_on(video_stato(app, arg(&a, "peso").unwrap_or(false)))),
        "annulla_video" => j(annulla_video()),
        "onda_audio" => j(block_on(onda_audio(arg(&a, "percorso")?, arg(&a, "punti")?))?),
        "osserva_cartelle" => j(osserva_cartelle(app, arg(&a, "cartelle")?)?),
        "canzoni_cambiate" => j(canzoni_cambiate()),
        "log_scrivi" => j(log_scrivi(arg(&a, "livello")?, format!("[TV] {}", arg::<String>(&a, "testo")?))),
        "telefono_avvia" => j(telefono_avvia(app, arg(&a, "testi").ok())?),
        "telefono_elenco" => j(telefono_elenco()),
        "telefono_stato" => j(telefono_stato(arg(&a, "posto")?, arg(&a, "stato")?)),
        "telefono_coda" => j(telefono_coda(arg(&a, "coda")?)),
        "controlla_canzoni" => j(block_on(controlla_canzoni(arg(&a, "cartelle")?))),
        "libreria_scrivi" => j(libreria_scrivi(app, arg(&a, "testo")?)?),
        "libreria_leggi" => j(libreria_leggi(app)),
        "tv_stato" => j(tv_stato()),
        "registra_inizia" => j(registra_inizia(app, arg(&a, "ms")?)),
        "registra_pausa" => j(registra_pausa()),
        "registra_fine" => j(block_on(registra_fine())),
        "esibizione_salva" => j(block_on(esibizione_salva(app, arg(&a, "richiesta")?))?),
        _ => Err("Questa funzione si usa dal PC.".into()),
    }
}

#[tauri::command]
fn aggiornamento_stato() -> serde_json::Value { aggiorna::stato() }

#[tauri::command]
fn aggiornamento_installa(app: tauri::AppHandle) -> Result<(), String> { aggiorna::installa(&app) }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            use tauri::Manager;
            if let Ok(dir) = app.path().app_log_dir() {
                registro::avvia(&dir, &app.package_info().version.to_string());
            }
            aggiorna::controlla(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            cerca_canzoni,
            leggi_canzone,
            salva_gap,
            elenca_microfoni,
            avvia_microfoni,
            ferma_microfoni,
            imposta_soglia,
            imposta_cuffia,
            leggi_file,
            salva_testo,
            salva_copia_dati,
            leggi_copia_dati,
            motore_stato,
            motore_installa,
            motore_disinstalla,
            motore_cartella,
            motore_annulla,
            crea_canzone,
            apri_cartella,
            video_pronto,
            converti_video,
            annulla_video,
            converti_video_cartella,
            video_stato,
            video_pulisci,
            esci,
            schermo_intero,
            analizza_voce,
            onda_audio,
            video_online_imposta,
            osserva_cartelle,
            canzoni_cambiate,
            log_scrivi,
            log_leggi,
            log_salva,
            log_cancella,
            telefono_avvia,
            telefono_elenco,
            telefono_stato,
            telefono_coda,
            controlla_canzoni,
            libreria_scrivi,
            libreria_leggi,
            tv_avvia,
            tv_stato,
            tv_nuovo_codice,
            tv_scollega,
            tv_impostazioni,
            registra_inizia,
            registra_pausa,
            registra_fine,
            esibizione_salva,
            aggiornamento_stato,
            aggiornamento_installa
        ])
        .build(tauri::generate_context!())
        .expect("errore all'avvio di StarVoice")
        .run(|_app, evento| {
            if let tauri::RunEvent::Exit = evento { registro::chiusura(); }
        });
}
