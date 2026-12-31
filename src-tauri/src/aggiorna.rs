//! Aggiornamento automatico da GitHub.
//! All'avvio guarda se c'è una versione nuova pubblicata nelle Release (file latest.json),
//! la scarica in sottofondo e controlla la firma. Quando è pronta, il menu propone «Aggiorna e riavvia».
//! Non parte: in prova (npm run dev), nella versione del Microsoft Store (lì aggiorna lo Store)
//! e finché in tauri.conf.json non c'è la chiave pubblica.

use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Cosa sa il menu: niente, «in arrivo» o «pronto».
static STATO: Mutex<Option<Value>> = Mutex::new(None);
/// La versione scaricata, pronta da installare.
static PRONTO: Mutex<Option<(Update, Vec<u8>)>> = Mutex::new(None);

fn dallo_store() -> bool {
    std::env::current_exe().map(|p| p.to_string_lossy().to_lowercase().contains("\\windowsapps\\")).unwrap_or(false)
}

fn chiave_presente(app: &AppHandle) -> bool {
    app.config().plugins.0.get("updater").and_then(|u| u.get("pubkey")).and_then(|p| p.as_str()).map(|s| !s.trim().is_empty()).unwrap_or(false)
}

fn imposta(app: &AppHandle, v: Value) {
    *STATO.lock().unwrap() = Some(v.clone());
    let _ = app.emit("aggiornamento", v);
}

/// Da chiamare all'avvio: lavora in sottofondo e non blocca niente.
pub fn controlla(app: AppHandle) {
    if cfg!(debug_assertions) || dallo_store() || !chiave_presente(&app) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        let up = match app.updater() {
            Ok(u) => u,
            Err(e) => { crate::registro::errore(&format!("Aggiornamenti: {e}")); return; }
        };
        match up.check().await {
            Ok(Some(u)) => {
                crate::registro::info(&format!("Aggiornamenti: c'è la versione {}, la scarico", u.version));
                let attuale = app.package_info().version.to_string();
                imposta(&app, json!({ "versione": u.version, "attuale": attuale, "pronto": false }));
                match u.download(|_, _| {}, || {}).await {
                    Ok(dati) => {
                        crate::registro::info(&format!("Aggiornamenti: versione {} scaricata e controllata", u.version));
                        let v = json!({ "versione": u.version, "attuale": attuale, "pronto": true, "note": u.body.clone().unwrap_or_default() });
                        *PRONTO.lock().unwrap() = Some((u, dati));
                        imposta(&app, v);
                    }
                    Err(e) => {
                        crate::registro::errore(&format!("Aggiornamenti: scaricamento non riuscito: {e}"));
                        *STATO.lock().unwrap() = None;
                    }
                }
            }
            Ok(None) => crate::registro::info("Aggiornamenti: StarVoice è già all'ultima versione"),
            // senza internet non è un errore: si riprova al prossimo avvio
            Err(e) => crate::registro::info(&format!("Aggiornamenti: controllo non riuscito ({e})")),
        }
    });
}

/// Per il menu: null, oppure { versione, attuale, pronto, note }.
pub fn stato() -> Value {
    STATO.lock().unwrap().clone().unwrap_or(Value::Null)
}

/// Installa la versione scaricata e riavvia StarVoice.
/// Su Windows parte l'installazione (con la sola barra di avanzamento) e StarVoice si chiude da solo.
pub fn installa(app: &AppHandle) -> Result<(), String> {
    let (u, dati) = PRONTO.lock().unwrap().take().ok_or("Nessun aggiornamento pronto.")?;
    crate::registro::info(&format!("Aggiornamenti: installo la versione {}", u.version));
    crate::registro::chiusura();
    u.install(&dati).map_err(|e| format!("Installazione non riuscita: {e}"))?;
    app.restart();
}
