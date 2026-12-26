//! Osserva le cartelle delle canzoni: se aggiungi, togli o modifichi una canzone,
//! dopo qualche secondo di calma avvisa le pagine (evento "canzoni-cambiate").
//! Così le canzoni nuove compaiono nella libreria senza riavviare il programma.

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::Mutex;
use std::time::Duration;
use tauri::Emitter;

struct Stato {
    _osservatore: RecommendedWatcher,
    cartelle: Vec<String>,
}

static STATO: Mutex<Option<Stato>> = Mutex::new(None);
/// qualcosa è cambiato da quando le pagine hanno chiesto l'ultima volta
static CAMBIATE: AtomicBool = AtomicBool::new(false);

/// Conta solo i cambiamenti che riguardano canzoni: file .txt e cartelle (senza estensione).
fn interessa(p: &Path) -> bool {
    match p.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()) {
        Some(e) => e == "txt",
        None => true,
    }
}

/// Comincia (o ricomincia, se le cartelle sono cambiate) a osservare le cartelle.
pub fn avvia(app: tauri::AppHandle, cartelle: Vec<String>) -> Result<(), String> {
    let mut st = STATO.lock().map_err(|_| "errore interno")?;
    if let Some(s) = st.as_ref() {
        if s.cartelle == cartelle { return Ok(()); }
    }
    *st = None;
    if cartelle.is_empty() { return Ok(()); }
    let (tx, rx) = mpsc::channel::<()>();
    let mut osservatore = notify::recommended_watcher(move |ev: notify::Result<notify::Event>| {
        if let Ok(ev) = ev {
            let tipo_utile = matches!(ev.kind, EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(_));
            if tipo_utile && ev.paths.iter().any(|p| interessa(p)) {
                let _ = tx.send(());
            }
        }
    }).map_err(|e| e.to_string())?;
    let mut osservate = 0;
    for c in &cartelle {
        let p = Path::new(c);
        if p.is_dir() && osservatore.watch(p, RecursiveMode::Recursive).is_ok() { osservate += 1; }
    }
    crate::registro::info(&format!("Osservo {osservate} cartelle di canzoni per le novità"));
    // aspetta 3 secondi di calma (copiare tante canzoni produce tanti eventi), poi avvisa una volta sola
    std::thread::Builder::new().name("osserva-canzoni".into()).spawn(move || {
        while rx.recv().is_ok() {
            while rx.recv_timeout(Duration::from_secs(3)).is_ok() {}
            CAMBIATE.store(true, Ordering::SeqCst);
            crate::tv::inoltra("canzoni-cambiate", &());
            let _ = app.emit("canzoni-cambiate", ());
        }
    }).map_err(|e| e.to_string())?;
    *st = Some(Stato { _osservatore: osservatore, cartelle });
    Ok(())
}

/// true se qualcosa è cambiato dall'ultima volta (e azzera il segnale).
pub fn cambiate() -> bool { CAMBIATE.swap(false, Ordering::SeqCst) }

#[cfg(test)]
mod prove {
    #[test]
    fn solo_canzoni_e_cartelle() {
        assert!(super::interessa(std::path::Path::new("C:/Canzoni/Queen - Bohemian/song.TXT")));
        assert!(super::interessa(std::path::Path::new("C:/Canzoni/Nuova cartella")));
        assert!(!super::interessa(std::path::Path::new("C:/Canzoni/a/song.txt.bak")));
        assert!(!super::interessa(std::path::Path::new("C:/Canzoni/a/video.mp4")));
    }
}
