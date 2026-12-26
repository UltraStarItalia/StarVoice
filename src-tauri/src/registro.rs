//! Registro (log) del programma: un file di testo con avvii, chiusure ed errori.
//!
//! Serve per l'assistenza: chi ha un problema salva il log sul Desktop (pagina Assistenza)
//! e lo manda sul forum. Il nome utente di Windows viene nascosto, per la privacy.
//! Il file sta nella cartella dei log del programma; oltre 1 MB si ricomincia, tenendo la copia precedente.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

const NOME: &str = "starvoice.log";
const PRECEDENTE: &str = "starvoice-precedente.log";
const MAX: u64 = 1024 * 1024;
const FINE_NORMALE: &str = "Chiusura normale.";

static FILE: OnceLock<PathBuf> = OnceLock::new();
static SCRITTURA: Mutex<()> = Mutex::new(());

/// Data e ora in UTC (senza librerie in più): "2026-12-25 10:13:05".
fn adesso() -> String {
    let s = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64;
    let (giorni, resto) = (s.div_euclid(86400), s.rem_euclid(86400));
    // da giorni dal 1970 a data civile (algoritmo di Howard Hinnant)
    let z = giorni + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let a = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{a:04}-{m:02}-{d:02} {:02}:{:02}:{:02}", resto / 3600, resto % 3600 / 60, resto % 60)
}

/// Toglie il nome utente dai percorsi (C:\Users\Mario\... → %UTENTE%\...).
fn anonimo(testo: &str) -> String {
    let mut t = testo.to_string();
    for var in ["USERPROFILE", "HOME"] {
        if let Ok(casa) = std::env::var(var) {
            if casa.len() > 3 {
                t = t.replace(&casa, "%UTENTE%");
                t = t.replace(&casa.replace('\\', "/"), "%UTENTE%");
            }
        }
    }
    if let Ok(nome) = std::env::var("USERNAME").or_else(|_| std::env::var("USER")) {
        if nome.len() > 2 {
            for sep in ['\\', '/'] {
                t = t.replace(&format!("{sep}{nome}{sep}"), &format!("{sep}%UTENTE%{sep}"));
            }
        }
    }
    t
}

fn aggiungi(riga: &str) {
    let Some(p) = FILE.get() else { return };
    let _g = SCRITTURA.lock();
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(p) {
        let _ = writeln!(f, "{riga}");
    }
}

/// Scrive una riga nel log. livello: INFO, AVVISO, ERRORE, PAGINA...
pub fn scrivi(livello: &str, testo: &str) {
    let testo = anonimo(testo).replace('\r', "").replace('\n', " ⏎ ");
    let testo: String = testo.chars().take(2000).collect();
    aggiungi(&format!("{} [{}] {}", adesso(), livello, testo));
}

pub fn info(testo: &str) { scrivi("INFO", testo); }
pub fn errore(testo: &str) { scrivi("ERRORE", testo); }

/// Prepara il file all'avvio: ricomincia se troppo grande, segnala una chiusura improvvisa, scrive l'avvio.
pub fn avvia(cartella: &Path, versione: &str) {
    let _ = fs::create_dir_all(cartella);
    let p = cartella.join(NOME);
    let mut chiuso_male = false;
    if let Ok(m) = fs::metadata(&p) {
        if let Ok(t) = fs::read_to_string(&p) {
            let ultima = t.lines().rev().find(|r| !r.trim().is_empty()).unwrap_or("");
            chiuso_male = !ultima.is_empty() && !ultima.ends_with(FINE_NORMALE);
        }
        if m.len() > MAX {
            let _ = fs::rename(&p, cartella.join(PRECEDENTE));
        }
    }
    let _ = FILE.set(p);
    if chiuso_male {
        scrivi("AVVISO", "La volta precedente StarVoice si è chiuso all'improvviso (blocco, chiusura forzata o PC spento).");
    }
    aggiungi("");
    info(&format!("Avvio di StarVoice {versione} · sistema {} {} · formato txt StarVoice 1.2", std::env::consts::OS, std::env::consts::ARCH));
    // un blocco del programma (panic) finisce nel log con il punto esatto
    let prima = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let dove = info.location().map(|l| format!("{}:{}", l.file(), l.line())).unwrap_or_default();
        let cosa = info.payload().downcast_ref::<&str>().map(|s| s.to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned()).unwrap_or_else(|| "errore sconosciuto".into());
        let filo = std::thread::current().name().unwrap_or("?").to_string();
        scrivi("BLOCCO", &format!("{cosa} (in {dove}, attività «{filo}»)"));
        prima(info);
    }));
}

pub fn chiusura() { info(FINE_NORMALE); }

pub fn percorso() -> Option<PathBuf> { FILE.get().cloned() }

/// Le ultime righe del log (al massimo ~200 KB), per mostrarle o copiarle.
pub fn leggi() -> String {
    let Some(p) = FILE.get() else { return String::new() };
    let t = fs::read_to_string(p).unwrap_or_default();
    if t.len() > 200_000 {
        let mut i = t.len() - 200_000;
        while !t.is_char_boundary(i) { i += 1; }
        t[i..].to_string()
    } else {
        t
    }
}

/// Cancella il log (anche la parte precedente) e ricomincia con una sola riga.
pub fn svuota() -> Result<(), String> {
    let p = FILE.get().ok_or("Il log non è pronto.")?;
    {
        let _g = SCRITTURA.lock();
        if let Some(dir) = p.parent() {
            let prec = dir.join(PRECEDENTE);
            if prec.exists() { fs::remove_file(&prec).map_err(|e| e.to_string())?; }
        }
        fs::write(p, "").map_err(|e| e.to_string())?;
    }
    info("Log cancellato dalla pagina Assistenza.");
    Ok(())
}

/// Copia il log (con la parte precedente, se c'è) sul Desktop, pronto da allegare.
pub fn salva_in(cartella: &Path) -> Result<PathBuf, String> {
    let p = FILE.get().ok_or("Il log non è pronto.")?;
    let dir = p.parent().ok_or("Cartella del log non trovata.")?;
    let mut testo = String::new();
    if let Ok(prec) = fs::read_to_string(dir.join(PRECEDENTE)) {
        testo.push_str("===== log precedente =====\n");
        testo.push_str(&prec);
        testo.push_str("\n===== log attuale =====\n");
    }
    testo.push_str(&fs::read_to_string(p).unwrap_or_default());
    let dest = cartella.join("StarVoice-log.txt");
    fs::write(&dest, testo).map_err(|e| e.to_string())?;
    Ok(dest)
}

#[cfg(test)]
mod prove {
    use super::*;

    #[test]
    fn data_e_anonimato() {
        let d = adesso();
        assert_eq!(d.len(), 19);
        assert!(d.starts_with("20"));
        std::env::set_var("USERNAME", "Mario");
        assert_eq!(anonimo("C:\\Users\\Mario\\Musica"), "C:\\Users\\%UTENTE%\\Musica");
    }

    #[test]
    fn cancella_il_log() {
        let dir = std::env::temp_dir().join("sv-log");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(PRECEDENTE), "vecchio").unwrap();
        avvia(&dir, "0.0.0");
        info("riga di prova");
        // FILE si imposta una volta sola per tutto il programma: provo solo se punta a questa cartella
        if percorso().map(|p| p.starts_with(&dir)).unwrap_or(false) {
            svuota().unwrap();
            let t = leggi();
            assert!(!t.contains("riga di prova"));
            assert!(t.contains("Log cancellato"));
            assert!(!dir.join(PRECEDENTE).exists());
        }
    }
}
