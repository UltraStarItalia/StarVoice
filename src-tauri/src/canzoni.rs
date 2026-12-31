//! Ricerca delle canzoni nelle cartelle e lettura dei file .txt UltraStar.

use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

#[derive(Debug, Clone, Serialize, Default)]
pub struct Canzone {
    pub percorso: String,
    pub cartella: String,
    pub titolo: String,
    pub artista: String,
    pub anno: String,
    pub lingua: String,
    pub genere: String,
    pub edizione: String,
    pub creatore: String,
    pub audio: Option<String>,
    pub video: Option<String>,
    /// codice del video su YouTube (#VIDEOURL, oppure il vecchio #VIDEO:v=...): si guarda online, senza scaricarlo
    #[serde(rename = "videoOnline")]
    pub video_online: Option<String>,
    pub copertina: Option<String>,
    pub sfondo: Option<String>,
    pub voce: Option<String>,
    pub base: Option<String>,
    pub duetto: bool,
    pub medley: bool,
    pub anteprima: f32,
    pub modificato: u64,
    /// note più bassa e più alta della canzone (MIDI, 60 = Do centrale), senza le poche note estreme
    #[serde(skip_serializing_if = "Option::is_none")]
    pub basso: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub alto: Option<i32>,
}

/// Estensione della canzone: le note dal 5% al 95% della durata cantata (le note isolate molto basse o alte non contano).
pub fn estensione(testo: &str) -> Option<(i32, i32)> {
    let mut note: Vec<(i32, u32)> = Vec::new();
    for r in testo.lines() {
        let r = r.trim_start();
        let tipo = r.chars().next().unwrap_or(' ');
        if !matches!(tipo, ':' | '*') { continue; } // le note rap (R, G) e parlate (F) non hanno una nota vera
        let mut p = r[1..].split_whitespace();
        let (_inizio, durata, tono) = (p.next(), p.next().and_then(|d| d.parse::<u32>().ok()), p.next().and_then(|t| t.parse::<i32>().ok()));
        if let (Some(d), Some(t)) = (durata, tono) { if d > 0 && (-60..=60).contains(&t) { note.push((t + 60, d)); } }
    }
    if note.len() < 8 { return None; }
    note.sort();
    let tot: u64 = note.iter().map(|n| n.1 as u64).sum();
    let soglia = |q: f64| { let lim = (tot as f64 * q) as u64; let mut c = 0u64; for n in &note { c += n.1 as u64; if c > lim { return n.0; } } note.last().unwrap().0 };
    Some((soglia(0.05), soglia(0.95)))
}

/// Legge un file di testo provando UTF-8 (anche con BOM) e poi la vecchia codifica Windows.
pub fn leggi_testo(percorso: &Path) -> std::io::Result<String> {
    let byte = fs::read(percorso)?;
    let senza_bom = byte.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&byte);
    match std::str::from_utf8(senza_bom) {
        Ok(s) => Ok(s.to_string()),
        Err(_) => {
            let (testo, _, _) = encoding_rs::WINDOWS_1252.decode(senza_bom);
            Ok(testo.into_owned())
        }
    }
}

/// Riscrive un .txt rispettando la codifica che aveva, così UltraStar Deluxe, WorldParty e gli altri
/// programmi continuano a leggere bene le lettere accentate:
/// - file vecchio in Windows-1252: lo riscrive in Windows-1252, se tutte le lettere ci stanno;
/// - altrimenti in UTF-8 (con il BOM se c'era) e la riga #ENCODING diventa UTF8, perché non dica il falso.
pub fn scrivi_txt(percorso: &Path, testo: &str) -> std::io::Result<()> {
    let prima = fs::read(percorso).ok();
    let bom = prima.as_ref().map(|b| b.starts_with(&[0xEF, 0xBB, 0xBF])).unwrap_or(false);
    let vecchio = prima.as_ref().map(|b| std::str::from_utf8(b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b)).is_err()).unwrap_or(false);
    if vecchio {
        let (byte, _, errori) = encoding_rs::WINDOWS_1252.encode(testo);
        if !errori { return fs::write(percorso, byte); }
    }
    let a_capo = if testo.contains("\r\n") { "\r\n" } else { "\n" };
    let mut uscita: String = testo
        .split_inclusive('\n')
        .map(|r| {
            let nuda = r.trim_end_matches(['\r', '\n']);
            if nuda.to_uppercase().starts_with("#ENCODING:") && !nuda[10..].trim().eq_ignore_ascii_case("utf8") {
                format!("#ENCODING:UTF8{}", if r.ends_with('\n') { a_capo } else { "" })
            } else {
                r.to_string()
            }
        })
        .collect();
    if bom { uscita.insert(0, '\u{FEFF}'); }
    fs::write(percorso, uscita)
}

/// Il codice di 11 caratteri di un video YouTube, da un link qualsiasi
/// (youtube.com/watch?v=, youtu.be/, shorts/, embed/, live/, o "v=CODICE" come nei file di usdb).
pub fn id_youtube(s: &str) -> Option<String> {
    let s = s.trim();
    let valido = |c: &str| c.len() == 11 && c.chars().all(|x| x.is_ascii_alphanumeric() || x == '-' || x == '_');
    if valido(s) { return Some(s.to_string()); }
    for segno in ["v=", "youtu.be/", "shorts/", "embed/", "live/"] {
        if let Some(i) = s.find(segno) {
            let resto = &s[i + segno.len()..];
            let codice: String = resto.chars().take_while(|x| x.is_ascii_alphanumeric() || *x == '-' || *x == '_').collect();
            if valido(&codice) { return Some(codice); }
        }
    }
    None
}

/// Intestazioni (#CHIAVE:valore) in maiuscolo, fino alla prima riga di note.
pub fn intestazioni(testo: &str) -> HashMap<String, String> {
    let mut h = HashMap::new();
    for riga in testo.lines() {
        let r = riga.trim_start_matches('\u{feff}');
        if let Some(resto) = r.strip_prefix('#') {
            if let Some((k, v)) = resto.split_once(':') {
                h.entry(k.trim().to_uppercase()).or_insert_with(|| v.trim().to_string());
            }
        } else if r.starts_with(':') || r.starts_with('*') || r.starts_with('E') {
            break;
        }
    }
    h
}

fn risolvi(cartella: &Path, nome: Option<&String>) -> Option<String> {
    let nome = nome?.trim();
    if nome.is_empty() {
        return None;
    }
    let p = cartella.join(nome);
    if p.is_file() {
        return Some(p.to_string_lossy().into_owned());
    }
    // nome scritto con maiuscole/minuscole diverse
    let minuscolo = nome.to_lowercase();
    if let Ok(voci) = fs::read_dir(cartella) {
        for v in voci.flatten() {
            if v.file_name().to_string_lossy().to_lowercase() == minuscolo {
                return Some(v.path().to_string_lossy().into_owned());
            }
        }
    }
    None
}

fn cerca_immagine(cartella: &Path, indizi: &[&str]) -> Option<String> {
    let voci = fs::read_dir(cartella).ok()?;
    let mut immagini: Vec<PathBuf> = voci
        .flatten()
        .map(|v| v.path())
        .filter(|p| matches!(p.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()).as_deref(), Some("jpg" | "jpeg" | "png" | "webp")))
        .collect();
    immagini.sort();
    for indizio in indizi {
        if let Some(p) = immagini.iter().find(|p| p.file_name().unwrap().to_string_lossy().to_lowercase().contains(indizio)) {
            return Some(p.to_string_lossy().into_owned());
        }
    }
    None
}

fn cerca_audio(cartella: &Path) -> Option<String> {
    let voci = fs::read_dir(cartella).ok()?;
    voci.flatten()
        .map(|v| v.path())
        .find(|p| matches!(p.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()).as_deref(), Some("mp3" | "m4a" | "ogg" | "opus" | "wav" | "flac")))
        .map(|p| p.to_string_lossy().into_owned())
}

pub fn descrivi(percorso: &Path) -> Option<Canzone> {
    let testo = leggi_testo(percorso).ok()?;
    let h = intestazioni(&testo);
    let titolo = h.get("TITLE")?.clone();
    h.get("BPM")?;
    let cartella = percorso.parent()?.to_path_buf();
    let audio = risolvi(&cartella, h.get("AUDIO")).or_else(|| risolvi(&cartella, h.get("MP3"))).or_else(|| cerca_audio(&cartella));
    let video = risolvi(&cartella, h.get("VIDEO"));
    let video_online = h.get("VIDEOURL").and_then(|v| id_youtube(v))
        .or_else(|| h.get("VIDEO").filter(|v| v.contains("v=")).and_then(|v| id_youtube(v)));
    let copertina = risolvi(&cartella, h.get("COVER")).or_else(|| cerca_immagine(&cartella, &["[co]", "cover", "copertina"]));
    let sfondo = risolvi(&cartella, h.get("BACKGROUND")).or_else(|| cerca_immagine(&cartella, &["[bg]", "background", "sfondo"]));
    let duetto = h.contains_key("P1") || h.contains_key("DUETSINGERP1") || testo.lines().any(|r| r.trim() == "P2" || r.trim() == "P 2");
    let est = estensione(&testo);
    let modificato = fs::metadata(percorso).and_then(|m| m.modified()).ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    Some(Canzone {
        percorso: percorso.to_string_lossy().into_owned(),
        cartella: cartella.to_string_lossy().into_owned(),
        artista: h.get("ARTIST").cloned().unwrap_or_default(),
        titolo,
        anno: h.get("YEAR").cloned().unwrap_or_default(),
        lingua: h.get("LANGUAGE").cloned().unwrap_or_default(),
        genere: h.get("GENRE").cloned().unwrap_or_default(),
        edizione: h.get("EDITION").cloned().unwrap_or_default(),
        creatore: h.get("CREATOR").or(h.get("AUTHOR")).cloned().unwrap_or_default(),
        audio,
        video,
        video_online,
        copertina,
        sfondo,
        voce: risolvi(&cartella, h.get("VOCALS")),
        base: risolvi(&cartella, h.get("INSTRUMENTAL")),
        duetto,
        medley: h.contains_key("MEDLEYSTARTBEAT") && h.contains_key("MEDLEYENDBEAT"),
        anteprima: h.get("PREVIEWSTART").and_then(|v| v.replace(',', ".").parse().ok()).unwrap_or(0.0),
        modificato,
        basso: est.map(|e| e.0),
        alto: est.map(|e| e.1),
    })
}

/// Cerca tutte le canzoni (file .txt con #TITLE e #BPM) nelle cartelle indicate.
pub fn cerca(cartelle: &[String]) -> Vec<Canzone> {
    let mut trovate = Vec::new();
    for c in cartelle {
        for voce in WalkDir::new(c).follow_links(true).max_depth(8).into_iter().flatten() {
            let p = voce.path();
            if voce.file_type().is_file() && p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("txt")).unwrap_or(false) {
                if let Some(s) = descrivi(p) {
                    trovate.push(s);
                }
            }
        }
    }
    trovate.sort_by(|a, b| a.artista.to_lowercase().cmp(&b.artista.to_lowercase()).then(a.titolo.to_lowercase().cmp(&b.titolo.to_lowercase())));
    trovate
}

/// Cambia (o aggiunge) il #GAP nel file, tenendo una copia .bak dell'originale.
pub fn salva_gap(percorso: &Path, gap: i64) -> std::io::Result<()> {
    let testo = leggi_testo(percorso)?;
    let bak = percorso.with_extension("txt.bak");
    if !bak.exists() {
        fs::copy(percorso, &bak)?;
    }
    let a_capo = if testo.contains("\r\n") { "\r\n" } else { "\n" };
    let mut fatto = false;
    let mut righe: Vec<String> = Vec::new();
    for r in testo.lines() {
        if !fatto && r.to_uppercase().starts_with("#GAP:") {
            righe.push(format!("#GAP:{gap}"));
            fatto = true;
        } else {
            righe.push(r.to_string());
        }
    }
    if !fatto {
        let pos = righe.iter().position(|r| r.to_uppercase().starts_with("#BPM:")).map(|i| i + 1).unwrap_or(0);
        righe.insert(pos, format!("#GAP:{gap}"));
    }
    scrivi_txt(percorso, &(righe.join(a_capo) + a_capo))
}

/// Cambia (o aggiunge) una riga di intestazione, per esempio #VIDEO:, tenendo una copia .bak del file.
pub fn imposta_intestazione(percorso: &Path, chiave: &str, valore: &str) -> std::io::Result<()> {
    let testo = leggi_testo(percorso)?;
    let bak = percorso.with_extension("txt.bak");
    if !bak.exists() { fs::copy(percorso, &bak)?; }
    let a_capo = if testo.contains("\r\n") { "\r\n" } else { "\n" };
    let prefisso = format!("#{}:", chiave.to_uppercase());
    let mut fatto = false;
    let mut righe: Vec<String> = Vec::new();
    for r in testo.lines() {
        if !fatto && r.to_uppercase().starts_with(&prefisso) {
            // valore vuoto: la riga si toglie
            if !valore.is_empty() { righe.push(format!("#{}:{}", chiave.to_uppercase(), valore)); }
            fatto = true;
        }
        else { righe.push(r.to_string()); }
    }
    if !fatto && !valore.is_empty() {
        let pos = righe.iter().rposition(|r| r.starts_with('#')).map(|i| i + 1).unwrap_or(0);
        righe.insert(pos, format!("#{}:{}", chiave.to_uppercase(), valore));
    }
    scrivi_txt(percorso, &(righe.join(a_capo) + a_capo))
}

#[cfg(test)]
mod prove_codifica {
    use super::*;
    #[test]
    fn codifica_rispettata() {
        let d = std::env::temp_dir().join(format!("sv-cod-{}", std::process::id()));
        let _ = fs::create_dir_all(&d);
        // file vecchio in Windows-1252 con #ENCODING:CP1252: resta in Windows-1252
        let f = d.join("a.txt");
        let (b, _, _) = encoding_rs::WINDOWS_1252.encode("#TITLE:Perché\r\n#ENCODING:CP1252\r\n#BPM:100\r\n: 0 1 0 è\r\nE\r\n");
        fs::write(&f, &b).unwrap();
        salva_gap(&f, 1234).unwrap();
        let dopo = fs::read(&f).unwrap();
        assert!(std::str::from_utf8(&dopo).is_err(), "deve restare Windows-1252");
        let t = leggi_testo(&f).unwrap();
        assert!(t.contains("Perché") && t.contains("#GAP:1234") && t.contains("#ENCODING:CP1252"));
        // una lettera che in Windows-1252 non c'è: UTF-8 e #ENCODING aggiornato
        scrivi_txt(&f, "#TITLE:Ελλάδα\r\n#ENCODING:CP1252\r\nE\r\n").unwrap();
        let t = fs::read_to_string(&f).unwrap();
        assert!(t.contains("Ελλάδα") && t.contains("#ENCODING:UTF8\r\n") && !t.contains("CP1252"));
        // file UTF-8 con BOM: il BOM resta
        let g = d.join("b.txt");
        fs::write(&g, "\u{FEFF}#TITLE:Città\nE\n").unwrap();
        imposta_intestazione(&g, "VIDEO", "v.mp4").unwrap();
        let b = fs::read(&g).unwrap();
        assert!(b.starts_with(&[0xEF, 0xBB, 0xBF]));
        assert!(String::from_utf8_lossy(&b).contains("#VIDEO:v.mp4"));
        let _ = fs::remove_dir_all(&d);
    }
}

#[cfg(test)]
mod prove_estensione {
    #[test]
    fn estensione_senza_note_isolate() {
        let mut t = String::from("#TITLE:x\n#BPM:100\n");
        for i in 0..40 { t += &format!(": {} 4 {} la\n", i * 4, i % 8); }
        t += ": 200 1 30 ah\n"; // una nota altissima cortissima: non conta
        t += "F 210 4 -40 eh\n"; // parlata: non conta
        assert_eq!(super::estensione(&t), Some((60, 67)));
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn riconosce_i_link_di_youtube() {
        for l in ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=3", "youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/embed/dQw4w9WgXcQ", "v=dQw4w9WgXcQ,co=cover.jpg", "dQw4w9WgXcQ", "https://m.youtube.com/watch?feature=x&v=dQw4w9WgXcQ&list=y"] {
            assert_eq!(id_youtube(l).as_deref(), Some("dQw4w9WgXcQ"), "{l}");
        }
        assert_eq!(id_youtube("video.mp4"), None);
        assert_eq!(id_youtube("https://example.com/watch?v=corto"), None);
    }

    #[test]
    fn legge_intestazioni_e_file() {
        let dir = std::env::temp_dir().join("canta_test_canzone");
        let _ = fs::create_dir_all(&dir);
        fs::write(dir.join("Prova - Canzone.mp3"), b"x").unwrap();
        fs::write(dir.join("Prova - Canzone [CO].jpg"), b"x").unwrap();
        let txt = "\u{feff}#TITLE:Canzone\n#ARTIST:Prova\n#MP3:prova - canzone.MP3\n#BPM:300\n#GAP:1000\nP1\n: 0 4 0 La\nP2\n: 5 4 0 la\nE\n";
        let p = dir.join("Prova - Canzone.txt");
        fs::write(&p, txt).unwrap();
        let c = descrivi(&p).unwrap();
        assert_eq!(c.titolo, "Canzone");
        assert_eq!(c.artista, "Prova");
        assert!(c.audio.is_some(), "audio trovato anche con maiuscole diverse");
        assert!(c.copertina.unwrap().contains("[CO]"));
        assert!(c.duetto);
        salva_gap(&p, 1234).unwrap();
        assert!(leggi_testo(&p).unwrap().contains("#GAP:1234"));
        assert!(dir.join("Prova - Canzone.txt.bak").exists());
    }

    #[test]
    fn legge_file_con_codifica_vecchia() {
        let dir = std::env::temp_dir().join("canta_test_codifica");
        let _ = fs::create_dir_all(&dir);
        let p = dir.join("a.txt");
        fs::write(&p, b"#TITLE:Perch\xe9\n#BPM:200\nE\n").unwrap();
        assert_eq!(descrivi(&p).unwrap().titolo, "Perché");
    }
}
