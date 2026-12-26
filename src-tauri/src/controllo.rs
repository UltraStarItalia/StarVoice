//! Controllo delle canzoni: trova i problemi più comuni nei file .txt UltraStar.

use crate::canzoni::{intestazioni, leggi_testo};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use walkdir::WalkDir;

#[derive(Serialize, Clone)]
pub struct Problema {
    /// "errore" (non si può cantare bene), "avviso" (da sistemare), "info" (consiglio)
    pub gravita: &'static str,
    pub testo: String,
}

#[derive(Serialize, Clone)]
pub struct Esito {
    pub percorso: String,
    pub cartella: String,
    pub titolo: String,
    pub artista: String,
    pub problemi: Vec<Problema>,
}

fn esiste(cartella: &Path, nome: &str) -> bool {
    let n = nome.trim();
    if n.is_empty() { return false; }
    if cartella.join(n).exists() { return true; }
    // anche con maiuscole/minuscole diverse (su Mac e Linux contano)
    std::fs::read_dir(cartella).map(|d| d.flatten().any(|v| v.file_name().to_string_lossy().eq_ignore_ascii_case(n))).unwrap_or(false)
}

fn p(g: &'static str, t: impl Into<String>) -> Problema { Problema { gravita: g, testo: t.into() } }

pub fn controlla_file(percorso: &Path) -> Option<Esito> {
    let testo = match leggi_testo(percorso) { Ok(t) => t, Err(e) => {
        return Some(Esito { percorso: percorso.to_string_lossy().into(), cartella: String::new(), titolo: percorso.file_name()?.to_string_lossy().into(), artista: String::new(), problemi: vec![p("errore", format!("Il file non si legge: {}", e))] });
    } };
    let righe_nota = testo.lines().filter(|r| matches!(r.trim_start().chars().next(), Some(':' | '*' | 'F' | 'R' | 'G'))).count();
    let h = intestazioni(&testo);
    // un .txt qualsiasi (leggimi, testi...) non è una canzone: lo salto
    if righe_nota < 3 && !h.contains_key("TITLE") { return None; }
    let cartella = percorso.parent()?.to_path_buf();
    let mut pr: Vec<Problema> = Vec::new();
    let titolo = h.get("TITLE").cloned().unwrap_or_default();
    let artista = h.get("ARTIST").cloned().unwrap_or_default();
    if titolo.is_empty() { pr.push(p("errore", "Manca il titolo (#TITLE)")); }
    if artista.is_empty() { pr.push(p("avviso", "Manca l'artista (#ARTIST)")); }
    match h.get("BPM").map(|v| v.replace(',', ".").trim().parse::<f32>()) {
        None => pr.push(p("errore", "Manca il tempo (#BPM): la canzone non parte")),
        Some(Err(_)) => pr.push(p("errore", "Il #BPM non è un numero")),
        Some(Ok(b)) if b <= 0.0 => pr.push(p("errore", "Il #BPM è zero o negativo")),
        _ => {}
    }
    let audio = h.get("AUDIO").or(h.get("MP3"));
    match audio {
        None => pr.push(p("errore", "Manca il file audio (#MP3)")),
        Some(a) if !esiste(&cartella, a) => pr.push(p("errore", format!("Il file audio \"{}\" non c'è nella cartella", a))),
        _ => {}
    }
    if let Some(v) = h.get("VIDEO") {
        if !v.trim().is_empty() && !esiste(&cartella, v) { pr.push(p("avviso", format!("Il video \"{}\" non c'è nella cartella", v))); }
        else if v.to_lowercase().ends_with(".avi") || v.to_lowercase().ends_with(".divx") || v.to_lowercase().ends_with(".wmv") || v.to_lowercase().ends_with(".flv") {
            pr.push(p("info", "Video in un formato vecchio: StarVoice lo converte in MP4 la prima volta che lo canti"));
        }
    }
    match h.get("COVER") {
        Some(c) if !c.trim().is_empty() && !esiste(&cartella, c) => pr.push(p("avviso", format!("La copertina \"{}\" non c'è nella cartella", c))),
        None => {
            let trovata = std::fs::read_dir(&cartella).map(|d| d.flatten().any(|v| { let n = v.file_name().to_string_lossy().to_lowercase(); n.ends_with(".jpg") || n.ends_with(".png") || n.ends_with(".jpeg") })).unwrap_or(false);
            if !trovata { pr.push(p("info", "Nessuna copertina")); }
        }
        _ => {}
    }
    if let Some(g) = h.get("GAP") { if g.replace(',', ".").trim().parse::<f32>().map(|v| v < 0.0).unwrap_or(true) { pr.push(p("avviso", "Il #GAP non è valido")); } }
    if testo.contains("Ã¨") || testo.contains("Ã©") || testo.contains("Ã ") || testo.contains("Ã²") || testo.contains('\u{fffd}') {
        pr.push(p("avviso", "Lettere accentate rovinate (es. \"Ã¨\" al posto di \"è\"): il file è stato salvato con la codifica sbagliata"));
    }
    if righe_nota == 0 { pr.push(p("errore", "Non ci sono note")); }
    if !testo.lines().any(|r| r.trim() == "E") { pr.push(p("info", "Manca la \"E\" finale (di solito non dà problemi)")); }

    // note: sovrapposte, lunghezza zero, righe troppo lunghe
    let relativo = h.get("RELATIVE").map(|v| v.to_lowercase().starts_with('y')).unwrap_or(false);
    let bpm = h.get("BPM").and_then(|v| v.replace(',', ".").trim().parse::<f32>().ok()).unwrap_or(300.0).max(1.0);
    let ms_battuta = 60000.0 / (bpm * 4.0);
    let (mut sovrap, mut zero, mut lunghe, mut oro, mut note_tot) = (0, 0, 0, 0, 0);
    let mut fine_prec: Option<i64> = None;
    let mut inizio_riga: Option<i64> = None;
    let mut base: i64 = 0;
    let mut voce_attuale = 1;
    for r in testo.lines() {
        let t = r.trim();
        if t.starts_with('P') && t.len() <= 3 { voce_attuale = t[1..].trim().parse().unwrap_or(1); fine_prec = None; inizio_riga = None; base = 0; continue; }
        let _ = voce_attuale;
        if let Some(resto) = t.strip_prefix('-') {
            let n: Vec<i64> = resto.split_whitespace().filter_map(|x| x.parse().ok()).collect();
            if let (Some(i), Some(f)) = (inizio_riga, fine_prec) { if (f - i) as f32 * ms_battuta > 15000.0 { lunghe += 1; } }
            inizio_riga = None;
            if relativo { base += n.get(1).or(n.first()).copied().unwrap_or(0); fine_prec = None; }
            continue;
        }
        let mut parti = t.splitn(5, char::is_whitespace);
        let tipo = parti.next().unwrap_or("");
        if !matches!(tipo, ":" | "*" | "F" | "R" | "G") { continue; }
        let (Some(a), Some(l)) = (parti.next().and_then(|x| x.parse::<i64>().ok()), parti.next().and_then(|x| x.parse::<i64>().ok())) else { continue };
        let a = a + base;
        note_tot += 1;
        if tipo == "*" || tipo == "G" { oro += 1; }
        if l <= 0 { zero += 1; }
        if let Some(f) = fine_prec { if a < f { sovrap += 1; } }
        fine_prec = Some(a + l.max(0));
        if inizio_riga.is_none() { inizio_riga = Some(a); }
    }
    if sovrap > 0 { pr.push(p("avviso", format!("{} {} (una inizia prima che finisca l'altra)", sovrap, if sovrap == 1 { "nota sovrapposta" } else { "note sovrapposte" }))); }
    if zero > 0 { pr.push(p("avviso", format!("{} {} di lunghezza zero", zero, if zero == 1 { "nota" } else { "note" }))); }
    if lunghe > 0 { pr.push(p("info", format!("{} {} più lunghe di 15 secondi: forse manca un a capo", lunghe, if lunghe == 1 { "riga" } else { "righe" }))); }
    if note_tot > 20 && oro == 0 { pr.push(p("info", "Nessuna nota d'oro")); }
    Some(Esito { percorso: percorso.to_string_lossy().into(), cartella: cartella.to_string_lossy().into(), titolo: if titolo.is_empty() { percorso.file_name()?.to_string_lossy().into() } else { titolo }, artista, problemi: pr })
}

/// Controlla tutte le canzoni delle cartelle. Segnala anche le canzoni doppie.
pub fn controlla(cartelle: &[String]) -> Vec<Esito> {
    let mut tutti = Vec::new();
    for c in cartelle {
        for v in WalkDir::new(c).follow_links(true).max_depth(8).into_iter().flatten() {
            let p = v.path();
            if v.file_type().is_file() && p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("txt")).unwrap_or(false) {
                if let Some(e) = controlla_file(p) { tutti.push(e); }
            }
        }
    }
    let mut viste: HashMap<String, Vec<usize>> = HashMap::new();
    for (i, e) in tutti.iter().enumerate() {
        if e.titolo.is_empty() { continue; }
        viste.entry(format!("{}|{}", e.artista.trim().to_lowercase(), e.titolo.trim().to_lowercase())).or_default().push(i);
    }
    for (_, idx) in viste.iter().filter(|(_, v)| v.len() > 1) {
        for &i in idx {
            let altre = idx.iter().filter(|&&j| j != i).map(|&j| tutti[j].cartella.clone()).collect::<Vec<_>>().join(" · ");
            tutti[i].problemi.push(p("info", format!("Canzone doppia: c'è anche in {}", altre)));
        }
    }
    tutti.sort_by(|a, b| a.artista.to_lowercase().cmp(&b.artista.to_lowercase()).then(a.titolo.to_lowercase().cmp(&b.titolo.to_lowercase())));
    tutti
}

#[cfg(test)]
mod test {
    use super::*;
    #[test]
    fn trova_i_problemi() {
        let d = std::env::temp_dir().join("starvoice_controllo");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("c.txt"), "#TITLE:Prova\n#ARTIST:Io\n#MP3:manca.mp3\n#BPM:300\n#GAP:100\n: 0 4 0 a\n: 2 4 1 b\n: 8 0 2 c\n- 10\n: 12 2 0 d\nE\n").unwrap();
        std::fs::write(d.join("leggimi.txt"), "ciao, questo non è una canzone").unwrap();
        let r = controlla(&[d.to_string_lossy().into_owned()]);
        assert_eq!(r.len(), 1, "il leggimi va saltato");
        let t: Vec<String> = r[0].problemi.iter().map(|p| p.testo.clone()).collect();
        assert!(t.iter().any(|x| x.contains("manca.mp3")), "{t:?}");
        assert!(t.iter().any(|x| x.contains("sovrapposta")), "{t:?}");
        assert!(t.iter().any(|x| x.contains("lunghezza zero")), "{t:?}");
    }
}
