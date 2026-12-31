//! Gioca sulla TV: StarVoice apre una pagina nella rete di casa che il browser della TV
//! (per esempio LG webOS) può aprire. La TV mostra il programma completo e suona la musica;
//! il PC ascolta i microfoni (anche i telefoni), calcola la nota e la manda alla TV.
//!
//! È http semplice (la TV non ha bisogno del microfono, quindi niente certificato).
//! Per entrare la TV scrive un codice di 6 cifre mostrato sul PC; poi un cookie la ricorda.
//! Dopo ogni tentativo sbagliato bisogna aspettare un po' di più; le cartelle leggibili le decide solo il PC;
//! «Scollega tutte le TV» cambia la chiave, così le TV già entrate devono rimettere il codice.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

/// La porta 80 su Windows spesso è occupata dal sistema (http.sys): uso porte tutte nostre, come per il telefono.
const PORTE: &[u16] = &[47330, 47331, 47332, 47333, 47334, 47335, 47336, 47337];
const SHIM: &str = include_str!("../tv/tauri.js");
const PAGINA_CODICE: &str = include_str!("../tv/codice.html");

/// Esegue un comando del programma per conto della TV (impostato da lib.rs).
pub type Esecutore = fn(&tauri::AppHandle, &str, serde_json::Value) -> Result<serde_json::Value, String>;

struct Tv {
    porta: u16,
    chiave: String,
    codice: String,
    sbagliati: u32,
    /// dopo i tentativi sbagliati: niente prove fino a questo momento
    attesa: Option<Instant>,
    clienti: Vec<Sender<String>>,
    ultimo: Option<Instant>,
}

static TV: Mutex<Option<Tv>> = Mutex::new(None);
static APP: OnceLock<tauri::AppHandle> = OnceLock::new();
/// certificato per chi apre la pagina in https (lo stesso del telefono come microfono)
static TLS: OnceLock<std::sync::Arc<rustls::ServerConfig>> = OnceLock::new();
static ESEGUI: OnceLock<Esecutore> = OnceLock::new();
/// TV collegate adesso (pagine aperte con gli eventi)
static APERTE: AtomicUsize = AtomicUsize::new(0);
/// cartelle da cui la TV può leggere i file (canzoni e copie dei video)
static PERMESSE: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());
/// dispositivi che hanno già aperto la pagina (per scriverlo una volta sola nel registro)
/// impostazioni del PC (localStorage) da copiare sulla TV: tenute anche prima che il server parta
static IMPOSTAZIONI: Mutex<String> = Mutex::new(String::new());
static VISTI: Mutex<Vec<String>> = Mutex::new(Vec::new());
#[cfg(test)]
static ATTIVI_PROVA: Mutex<Option<PathBuf>> = Mutex::new(None);

#[derive(serde::Serialize)]
pub struct InfoTv {
    pub indirizzo: String,
    pub altri: Vec<String>,
    pub codice: String,
    pub collegata: bool,
}

#[allow(deprecated)]
fn casuale(n: usize) -> Vec<u8> {
    let mut b = vec![0u8; n];
    let _ = rustls::crypto::ring::default_provider().secure_random.fill(&mut b);
    b
}

fn nuovo_codice() -> String {
    let b = casuale(4);
    format!("{:06}", u32::from_le_bytes([b[0], b[1], b[2], b[3]]) % 1_000_000)
}

/// Secondi da aspettare dopo `n` tentativi sbagliati di fila: i primi 2 liberi, poi 5, 10, 20, 40… fino a 5 minuti.
fn secondi_attesa(n: u32) -> u64 {
    if n < 3 { 0 } else { (5u64 << (n - 3).min(6)).min(300) }
}

fn nuova_chiave(cartella: &Path) -> String {
    let f = cartella.join("tv.txt");
    if let Ok(t) = std::fs::read_to_string(&f) {
        if t.trim().len() >= 24 { return t.trim().to_string(); }
    }
    chiave_nuova_su_disco(cartella)
}

fn chiave_nuova_su_disco(cartella: &Path) -> String {
    let f = cartella.join("tv.txt");
    let k: String = casuale(16).iter().map(|x| format!("{x:02x}")).collect();
    let _ = std::fs::create_dir_all(cartella);
    let _ = std::fs::write(&f, &k);
    k
}

fn info(t: &Tv) -> InfoTv {
    let ips = crate::telefono::indirizzi();
    let fmt = |ip: &std::net::Ipv4Addr| format!("{ip}:{}", t.porta);
    InfoTv {
        indirizzo: ips.first().map(fmt).unwrap_or_default(),
        altri: ips.iter().skip(1).map(fmt).collect(),
        codice: t.codice.clone(),
        collegata: APERTE.load(Ordering::Relaxed) > 0,
    }
}

/// Avvia il server per la TV (una volta sola) e dà indirizzo e codice da mostrare sul PC.
pub fn avvia(app: &tauri::AppHandle, esegui: Esecutore) -> Result<InfoTv, String> {
    let _ = APP.set(app.clone());
    let _ = ESEGUI.set(esegui);
    let dati = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let mut permesse = vec![dati.clone()];
    if let Ok(c) = app.path().app_cache_dir() { permesse.push(c); }
    aggiungi_permesse(permesse);
    if TLS.get().is_none() {
        match crate::telefono::config_tls(&dati.join("telefono")) {
            Ok(c) => { let _ = TLS.set(c); }
            Err(e) => crate::registro::errore(&format!("Gioca sulla TV: niente https ({e})")),
        }
    }
    avvia_in(&dati)
}

fn avvia_in(dati: &Path) -> Result<InfoTv, String> {
    if crate::telefono::indirizzi().is_empty() {
        return Err("Il PC non è collegato a una rete: collega il PC al Wi-Fi o al modem di casa.".into());
    }
    let mut g = TV.lock().map_err(|_| "errore interno")?;
    if g.is_none() {
        let mut ascolto = None;
        for &p in PORTE {
            if let Ok(l) = TcpListener::bind(("0.0.0.0", p)) { ascolto = Some((l, p)); break; }
        }
        let Some((l, porta)) = ascolto else { return Err("Nessuna porta libera per la TV.".into()) };
        std::thread::Builder::new()
            .name("tv".into())
            .spawn(move || {
                for c in l.incoming().flatten() {
                    let _ = std::thread::Builder::new().name("tv-conn".into()).spawn(move || connessione(c));
                }
            })
            .map_err(|e| e.to_string())?;
        *g = Some(Tv { porta, chiave: nuova_chiave(dati), codice: nuovo_codice(), sbagliati: 0, attesa: None, clienti: Vec::new(), ultimo: None });
        crate::registro::info(&format!("Gioca sulla TV: pagina pronta sulla porta {porta}"));
    }
    Ok(info(g.as_ref().unwrap()))
}

pub fn stato() -> Option<InfoTv> {
    TV.lock().ok().and_then(|g| g.as_ref().map(info))
}

/// Nuovo codice (per esempio dopo troppi tentativi sbagliati).
pub fn nuovo() -> Option<InfoTv> {
    let mut g = TV.lock().ok()?;
    let t = g.as_mut()?;
    t.codice = nuovo_codice();
    t.sbagliati = 0;
    t.attesa = None;
    Some(info(t))
}

/// «Scollega tutte le TV»: chiave e codice nuovi, le pagine aperte si chiudono.
/// Le TV già entrate dovranno scrivere di nuovo il codice.
pub fn scollega(dati: &Path) -> Option<InfoTv> {
    let mut g = TV.lock().ok()?;
    let t = g.as_mut()?;
    t.chiave = chiave_nuova_su_disco(dati);
    t.codice = nuovo_codice();
    t.sbagliati = 0;
    t.attesa = None;
    t.clienti.clear();
    crate::registro::info("Gioca sulla TV: scollegate tutte le TV (chiave nuova)");
    Some(info(t))
}

/// true se il file o la cartella sta dentro le cartelle che la TV può leggere.
pub fn dentro_permesse(f: &Path) -> bool {
    let Ok(c) = std::fs::canonicalize(f) else { return false };
    PERMESSE.lock().map(|p| p.iter().any(|r| c.starts_with(r))).unwrap_or(false)
}

pub fn imposta_impostazioni(testo: String) {
    if testo.len() > 4 * 1024 * 1024 { return; }
    // le cartelle delle canzoni scelte sul PC: sono le uniche (con quelle di StarVoice) che la TV può leggere
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&testo) {
        if let Some(c) = v.get("svCartelle").and_then(|x| x.as_str()).and_then(|x| serde_json::from_str::<Vec<String>>(x).ok()) {
            aggiungi_permesse(c.into_iter().filter(|x| !x.trim().is_empty()).map(PathBuf::from).collect());
        }
    }
    if let Ok(mut g) = IMPOSTAZIONI.lock() { *g = testo; }
}

/// Le cartelle delle canzoni: la TV può leggere i file solo da qui.
pub fn aggiungi_permesse(cartelle: Vec<PathBuf>) {
    if let Ok(mut p) = PERMESSE.lock() {
        for c in cartelle {
            let c = std::fs::canonicalize(&c).unwrap_or(c);
            if !p.contains(&c) { p.push(c); }
        }
    }
}

/// Manda un evento del programma (voce, tasti del telefono...) alle TV collegate.
pub fn inoltra<T: serde::Serialize>(nome: &str, dato: &T) {
    if APERTE.load(Ordering::Relaxed) == 0 { return; }
    let Ok(p) = serde_json::to_string(dato) else { return };
    let riga = format!("{{\"e\":\"{nome}\",\"p\":{p}}}");
    if let Ok(mut g) = TV.lock() {
        if let Some(t) = g.as_mut() { t.clienti.retain(|c| c.send(riga.clone()).is_ok()); }
    }
}

// ------------------------------------------------------------------ http

struct Richiesta {
    metodo: String,
    percorso: String,
    query: HashMap<String, String>,
    intestazioni: HashMap<String, String>,
    corpo: Vec<u8>,
}

fn leggi_richiesta<R: BufRead>(r: &mut R) -> Option<Richiesta> {
    let mut riga = String::new();
    if r.read_line(&mut riga).ok()? == 0 { return None; }
    let mut parti = riga.split_whitespace();
    let metodo = parti.next()?.to_string();
    let dest = parti.next()?.to_string();
    let mut intestazioni = HashMap::new();
    loop {
        let mut h = String::new();
        if r.read_line(&mut h).ok()? == 0 { return None; }
        let h = h.trim_end();
        if h.is_empty() { break; }
        if let Some((n, v)) = h.split_once(':') { intestazioni.insert(n.trim().to_ascii_lowercase(), v.trim().to_string()); }
    }
    let lung: usize = intestazioni.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if lung > 8 * 1024 * 1024 { return None; }
    let mut corpo = vec![0u8; lung];
    r.read_exact(&mut corpo).ok()?;
    let (percorso, q) = dest.split_once('?').unwrap_or((&dest, ""));
    let query = q.split('&').filter_map(|kv| kv.split_once('=').map(|(k, v)| (k.to_string(), decodifica(v)))).collect();
    Some(Richiesta { metodo, percorso: decodifica(percorso), query, intestazioni, corpo })
}

fn decodifica(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => out.push(b' '),
            b'%' if i + 2 < b.len() => match u8::from_str_radix(&s[i + 1..i + 3], 16) {
                Ok(v) => { out.push(v); i += 2; }
                Err(_) => out.push(b'%'),
            },
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn rispondi<W: Write>(w: &mut W, codice: &str, tipo: &str, extra: &str, corpo: &[u8]) -> std::io::Result<()> {
    let testa = format!(
        "HTTP/1.1 {codice}\r\nContent-Type: {tipo}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: keep-alive\r\nX-Content-Type-Options: nosniff\r\n{extra}\r\n",
        corpo.len()
    );
    w.write_all(testa.as_bytes())?;
    w.write_all(corpo)?;
    w.flush()
}

fn chiave_giusta(q: &Richiesta) -> bool {
    let Some(c) = q.intestazioni.get("cookie") else { return false };
    let Ok(g) = TV.lock() else { return false };
    let Some(t) = g.as_ref() else { return false };
    c.split(';').any(|p| p.trim().strip_prefix("svk=").map(|v| v == t.chiave).unwrap_or(false))
}

fn connessione(tcp: TcpStream) {
    let ip = tcp.peer_addr().map(|a| a.ip().to_string()).unwrap_or_default();
    let _ = tcp.set_read_timeout(Some(Duration::from_secs(60)));
    let _ = tcp.set_write_timeout(Some(Duration::from_secs(30)));
    let _ = tcp.set_nodelay(true);
    // la stessa porta risponde sia in http sia in https: guardo il primo byte
    let mut primo = [0u8; 1];
    match tcp.peek(&mut primo) {
        Ok(1) if primo[0] == 0x16 => {
            let Some(cfg) = TLS.get().cloned() else { segna_una_volta(&ip, "https", "ha provato https, ma il certificato non è pronto"); return };
            let Ok(conn) = rustls::ServerConnection::new(cfg) else { return };
            servi(BufReader::new(rustls::StreamOwned::new(conn, tcp)), &ip, "https");
        }
        Ok(1) => servi(BufReader::new(tcp), &ip, "http"),
        _ => {}
    }
}

fn servi<S: Read + Write>(mut r: BufReader<S>, ip: &str, modo: &str) {
    while let Some(q) = leggi_richiesta(&mut r) {
        segna_una_volta(ip, &q.percorso, &format!("chiede {} {} ({modo})", q.metodo, q.percorso));
        if let Err(e) = gestisci(&q, r.get_mut()) {
            if q.percorso != "/tv/eventi" { segna_una_volta(ip, "errore", &format!("errore nella risposta a {}: {e}", q.percorso)); }
            break;
        }
    }
}

/// Scrive nel registro cosa fa un dispositivo, una volta sola per tipo (per capire i problemi di collegamento).
fn segna_una_volta(ip: &str, chiave: &str, testo: &str) {
    let k = format!("{ip} {chiave}");
    if let Ok(mut v) = VISTI.lock() {
        if v.len() < 200 && !v.contains(&k) { v.push(k); crate::registro::info(&format!("Gioca sulla TV: {ip} {testo}")); }
    }
}

fn tipo_di(p: &str) -> &'static str {
    match p.rsplit('.').next().map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("html") => "text/html; charset=utf-8",
        Some("js") => "text/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("json") => "application/json; charset=utf-8",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("ico") => "image/x-icon",
        Some("woff2") => "font/woff2",
        Some("woff") => "font/woff",
        Some("ttf") => "font/ttf",
        Some("mp3") => "audio/mpeg",
        Some("ogg") | Some("oga") => "audio/ogg",
        Some("m4a") | Some("aac") => "audio/mp4",
        Some("wav") => "audio/wav",
        Some("flac") => "audio/flac",
        Some("opus") => "audio/ogg",
        Some("mp4") | Some("m4v") => "video/mp4",
        Some("webm") => "video/webm",
        Some("txt") => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn gestisci<W: Write>(q: &Richiesta, w: &mut W) -> std::io::Result<()> {
    let json = "application/json; charset=utf-8";
    let p = q.percorso.as_str();
    // senza codice: solo la pagina per scriverlo
    if p == "/tv/codice" && q.metodo == "POST" {
        let dato = q.query.get("c").cloned().unwrap_or_default();
        // Ok(chiave) | Err(secondi da aspettare, 0 = codice sbagliato)
        let esito = {
            let mut g = TV.lock().map_err(|_| std::io::Error::other("lock"))?;
            match g.as_mut() {
                Some(t) if t.attesa.map(|a| a > Instant::now()).unwrap_or(false) => {
                    Err(t.attesa.unwrap().saturating_duration_since(Instant::now()).as_secs() + 1)
                }
                Some(t) if t.sbagliati < 8 && !dato.is_empty() && dato == t.codice => { t.sbagliati = 0; t.attesa = None; Ok(t.chiave.clone()) }
                Some(t) => {
                    t.sbagliati += 1;
                    let s = secondi_attesa(t.sbagliati);
                    t.attesa = if s > 0 { Some(Instant::now() + Duration::from_secs(s)) } else { None };
                    // dopo 8 errori il codice cambia: chi tira a indovinare deve ricominciare
                    if t.sbagliati >= 8 { t.codice = nuovo_codice(); }
                    crate::registro::info(&format!("Gioca sulla TV: codice sbagliato ({} di fila)", t.sbagliati));
                    Err(0)
                }
                None => Err(0),
            }
        };
        return match esito {
            Ok(k) => rispondi(w, "200 OK", json, &format!("Set-Cookie: svk={k}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax\r\n"), b"{\"ok\":true}"),
            Err(0) => rispondi(w, "403 Forbidden", json, "", b"{\"ok\":false}"),
            Err(s) => rispondi(w, "429 Too Many Requests", json, &format!("Retry-After: {s}\r\n"), format!("{{\"ok\":false,\"aspetta\":{s}}}").as_bytes()),
        };
    }
    if !chiave_giusta(q) {
        if p == "/" || p.ends_with(".html") {
            return rispondi(w, "200 OK", "text/html; charset=utf-8", "", PAGINA_CODICE.as_bytes());
        }
        return rispondi(w, "403 Forbidden", "text/plain; charset=utf-8", "", b"");
    }
    if let Ok(mut g) = TV.lock() { if let Some(t) = g.as_mut() { t.ultimo = Some(Instant::now()); } }
    match (q.metodo.as_str(), p) {
        ("GET", "/") => rispondi(w, "302 Found", "text/plain", "Location: /index.html\r\n", b""),
        ("GET", "/tv/tauri.js") => rispondi(w, "200 OK", "text/javascript; charset=utf-8", "", SHIM.as_bytes()),
        ("GET", "/tv/impostazioni") => {
            let s = IMPOSTAZIONI.lock().map(|g| g.clone()).unwrap_or_default();
            let s = if s.is_empty() { "{}".to_string() } else { s };
            rispondi(w, "200 OK", json, "", s.as_bytes())
        }
        ("POST", "/tv/invoke") => {
            let v: serde_json::Value = serde_json::from_slice(&q.corpo).unwrap_or_default();
            let cmd = v.get("cmd").and_then(|x| x.as_str()).unwrap_or("").to_string();
            let args = v.get("args").cloned().unwrap_or_else(|| serde_json::json!({}));
            let esito = esegui(&cmd, args);
            let corpo = match esito { Ok(v) => serde_json::json!({ "ok": v }), Err(e) => serde_json::json!({ "err": e }) };
            rispondi(w, "200 OK", json, "", corpo.to_string().as_bytes())
        }
        ("GET", "/tv/file") => manda_file(q, w),
        ("GET", "/tv/eventi") => eventi(w),
        ("GET", _) => manda_pagina(p, w),
        _ => rispondi(w, "404 Not Found", "text/plain", "", b""),
    }
}

fn esegui(cmd: &str, args: serde_json::Value) -> Result<serde_json::Value, String> {
    // la TV non sceglie quali cartelle leggere: le decide il PC (vedi imposta_impostazioni)
    if let Some(e) = percorso_vietato(cmd, &args) { return Err(e); }
    #[cfg(test)]
    { return prove::esegui_prova(cmd, args); }
    #[allow(unreachable_code)]
    match (APP.get(), ESEGUI.get()) {
        (Some(a), Some(f)) => f(a, cmd, args),
        _ => Err("Il programma non è pronto.".into()),
    }
}

/// I comandi della TV che ricevono percorsi: devono stare dentro le cartelle permesse.
fn percorso_vietato(cmd: &str, args: &serde_json::Value) -> Option<String> {
    let mut percorsi: Vec<String> = Vec::new();
    for k in ["percorso", "txt"] {
        if let Some(p) = args.get(k).and_then(|x| x.as_str()) { percorsi.push(p.to_string()); }
    }
    if matches!(cmd, "cerca_canzoni" | "controlla_canzoni" | "osserva_cartelle") {
        if let Some(c) = args.get("cartelle").and_then(|x| x.as_array()) {
            percorsi.extend(c.iter().filter_map(|x| x.as_str()).map(String::from));
        }
    }
    let fuori = percorsi.iter().find(|p| !p.trim().is_empty() && !dentro_permesse(Path::new(p)));
    #[cfg(test)]
    if fuori.is_some() && ATTIVI_PROVA.lock().ok().and_then(|g| g.clone()).is_some() { return None; }
    fuori.map(|p| {
        crate::registro::scrivi("AVVISO", &format!("Gioca sulla TV: rifiutato {cmd} fuori dalle cartelle delle canzoni ({p})"));
        "Questa cartella non è tra le cartelle delle canzoni scelte sul PC.".to_string()
    })
}

/// Un file dell'interfaccia (index.html, js, css, immagini). Nelle pagine aggiunge il ponte per la TV.
fn manda_pagina<W: Write>(p: &str, w: &mut W) -> std::io::Result<()> {
    let nome = p.trim_start_matches('/');
    if nome.contains("..") || nome.is_empty() { return rispondi(w, "404 Not Found", "text/plain", "", b""); }
    let Some(byte) = risorsa(nome) else { return rispondi(w, "404 Not Found", "text/plain", "", b"") };
    if nome.ends_with(".html") {
        let s = String::from_utf8_lossy(&byte);
        let ponte = "<script src=\"/tv/tauri.js\"></script>";
        let s = match s.find("<head>") { Some(i) => format!("{}{}{}", &s[..i + 6], ponte, &s[i + 6..]), None => format!("{ponte}{s}") };
        return rispondi(w, "200 OK", "text/html; charset=utf-8", "", s.as_bytes());
    }
    rispondi(w, "200 OK", tipo_di(nome), "", &byte)
}

fn risorsa(nome: &str) -> Option<Vec<u8>> {
    #[cfg(test)]
    { return std::fs::read(Path::new(env!("CARGO_MANIFEST_DIR")).join("../ui").join(nome)).ok(); }
    #[allow(unreachable_code)]
    {
        if let Some(a) = APP.get() {
            if let Some(x) = a.asset_resolver().get(nome.to_string()) { return Some(x.bytes().to_vec()); }
        }
        // durante lo sviluppo: direttamente dalla cartella ui
        if cfg!(debug_assertions) {
            return std::fs::read(Path::new(env!("CARGO_MANIFEST_DIR")).join("../ui").join(nome)).ok();
        }
        None
    }
}

fn permesso(f: &Path) -> Option<PathBuf> {
    let c = std::fs::canonicalize(f).ok()?;
    let p = PERMESSE.lock().ok()?;
    #[cfg(test)]
    if let Some(r) = ATTIVI_PROVA.lock().ok()?.as_ref() { if c.starts_with(r) { return Some(c); } }
    if p.iter().any(|r| c.starts_with(r)) && c.is_file() { Some(c) } else { None }
}

/// File delle canzoni (audio, video, copertine), anche a pezzi (Range) per poter saltare avanti.
fn manda_file<W: Write>(q: &Richiesta, w: &mut W) -> std::io::Result<()> {
    let Some(percorso) = q.query.get("p").and_then(|p| permesso(Path::new(p))) else {
        return rispondi(w, "404 Not Found", "text/plain", "", b"");
    };
    let Ok(mut f) = std::fs::File::open(&percorso) else { return rispondi(w, "404 Not Found", "text/plain", "", b"") };
    let tot = f.metadata().map(|m| m.len()).unwrap_or(0);
    let tipo = tipo_di(&percorso.to_string_lossy());
    let (da, a) = match q.intestazioni.get("range").and_then(|r| r.strip_prefix("bytes=")).and_then(|r| r.split(',').next()).and_then(|r| r.split_once('-')) {
        Some((x, y)) if tot > 0 => {
            let (da, a) = if x.trim().is_empty() {
                let n: u64 = y.trim().parse().unwrap_or(0).min(tot);
                (tot - n, tot - 1)
            } else {
                let da: u64 = x.trim().parse().unwrap_or(0);
                let a: u64 = y.trim().parse().unwrap_or(tot - 1).min(tot - 1);
                (da, a)
            };
            if da > a || da >= tot {
                return rispondi(w, "416 Range Not Satisfiable", "text/plain", &format!("Content-Range: bytes */{tot}\r\n"), b"");
            }
            (Some(da), a)
        }
        _ => (None, tot.saturating_sub(1)),
    };
    let inizio = da.unwrap_or(0);
    let lung = if tot == 0 { 0 } else { a - inizio + 1 };
    let testa = format!(
        "HTTP/1.1 {}\r\nContent-Type: {tipo}\r\nContent-Length: {lung}\r\nAccept-Ranges: bytes\r\n{}Cache-Control: private, max-age=3600\r\nConnection: keep-alive\r\n\r\n",
        if da.is_some() { "206 Partial Content" } else { "200 OK" },
        if da.is_some() { format!("Content-Range: bytes {inizio}-{a}/{tot}\r\n") } else { String::new() }
    );
    w.write_all(testa.as_bytes())?;
    f.seek(SeekFrom::Start(inizio))?;
    std::io::copy(&mut (&mut f).take(lung), w)?;
    w.flush()
}

/// Flusso di eventi (server-sent events): voce dei microfoni, tasti del telefono, canzoni nuove.
fn eventi<W: Write>(w: &mut W) -> std::io::Result<()> {
    let (tx, rx): (Sender<String>, Receiver<String>) = channel();
    if let Ok(mut g) = TV.lock() { if let Some(t) = g.as_mut() { t.clienti.push(tx); } }
    let prima = APERTE.fetch_add(1, Ordering::Relaxed) == 0;
    if prima { avvisa_pc("tv-collegata"); }
    struct Chiudi;
    impl Drop for Chiudi {
        fn drop(&mut self) { if APERTE.fetch_sub(1, Ordering::Relaxed) == 1 { avvisa_pc("tv-scollegata"); } }
    }
    let _c = Chiudi;
    w.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: keep-alive\r\nX-Accel-Buffering: no\r\n\r\nretry: 1000\n\n")?;
    w.flush()?;
    loop {
        match rx.recv_timeout(Duration::from_secs(15)) {
            Ok(m) => {
                let mut s = format!("data: {m}\n\n");
                // se ne sono arrivati altri nel frattempo, partono tutti insieme
                while let Ok(m) = rx.try_recv() { s.push_str("data: "); s.push_str(&m); s.push_str("\n\n"); }
                w.write_all(s.as_bytes())?;
            }
            Err(RecvTimeoutError::Timeout) => w.write_all(b": ciao\n\n")?,
            Err(RecvTimeoutError::Disconnected) => return Ok(()),
        }
        w.flush()?;
    }
}

fn avvisa_pc(nome: &str) {
    crate::registro::info(if nome == "tv-collegata" { "Gioca sulla TV: TV collegata" } else { "Gioca sulla TV: TV scollegata" });
    if let Some(a) = APP.get() { let _ = a.emit(nome, ()); }
}

#[cfg(test)]
mod prove {
    use super::*;

    /// Comandi finti per la prova con il browser: libreria, canzone di prova, microfoni.
    pub fn esegui_prova(cmd: &str, args: serde_json::Value) -> Result<serde_json::Value, String> {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../test/canzoni");
        match cmd {
            "libreria_leggi" => Ok(serde_json::Value::String(std::fs::read_to_string("/tmp/sv-tv/libreria.json").unwrap_or_else(|_| "[]".into()))),
            "leggi_canzone" => {
                let p = args.get("percorso").and_then(|x| x.as_str()).unwrap_or("");
                let txt = std::fs::read_to_string(p).map_err(|e| e.to_string())?;
                Ok(serde_json::json!({ "txt": txt, "info": std::fs::read_to_string("/tmp/sv-tv/info.json").ok().and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok()) }))
            }
            "elenca_microfoni" => Ok(serde_json::json!([{ "id": "prova", "nome": "Microfono di prova", "canali": 2, "predefinito": true }])),
            "canzoni_cambiate" => Ok(serde_json::Value::Bool(false)),
            "video_stato" => Ok(serde_json::json!({ "mbConvertitore": 0, "mbCopie": 0 })),
            "telefono_elenco" => Ok(serde_json::json!([])),
            _ => { let _ = dir; Ok(serde_json::Value::Null) }
        }
    }

    /// Avvia il server della TV e manda una voce finta: usato dalla prova con il browser.
    #[test]
    #[ignore]
    fn server_di_prova() {
        let _ = std::fs::create_dir_all("/tmp/sv-tv");
        *ATTIVI_PROVA.lock().unwrap() = Some(std::fs::canonicalize("/tmp/sv-tv").unwrap());
        let _ = TLS.set(crate::telefono::config_tls(Path::new("/tmp/sv-tv/telefono")).unwrap());
        let i = avvia_in(Path::new("/tmp/sv-tv")).unwrap();
        imposta_impostazioni(std::fs::read_to_string("/tmp/sv-tv/imp.json").unwrap_or_default());
        std::fs::write("/tmp/sv-tv/info.txt", format!("{}\n{}\n{}", TV.lock().unwrap().as_ref().unwrap().porta, i.codice, i.indirizzo)).unwrap();
        let fine = Instant::now() + Duration::from_secs(90);
        let mut k = 0u32;
        while Instant::now() < fine {
            std::thread::sleep(Duration::from_millis(20));
            k += 1;
            let midi = 60.0 + ((k / 40) % 5) as f32;
            inoltra("voce", &serde_json::json!([{ "g": 0, "midi": midi, "liv": 0.4 }, { "g": 1, "midi": midi + 2.0, "liv": 0.4 }]));
        }
    }

    #[test]
    fn codice_e_range() {
        assert_eq!(nuovo_codice().len(), 6);
        assert_eq!(secondi_attesa(1), 0);
        assert_eq!(secondi_attesa(3), 5);
        assert_eq!(secondi_attesa(4), 10);
        assert_eq!(secondi_attesa(20), 300);
        assert_eq!(tipo_di("a/b/Canzone.MP3"), "audio/mpeg");
        assert_eq!(decodifica("C%3A%5CKaraoke%5Ca+b.txt"), "C:\\Karaoke\\a b.txt");
    }
}
