//! Telefono come microfono.
//!
//! Il programma apre un piccolo server https nella rete di casa. Il telefono inquadra il codice QR,
//! apre la pagina nel browser (nessuna app da installare) e manda il suono della voce al PC
//! (24000 campioni al secondo, 16 bit). Il PC lo analizza come un microfono normale.
//! Ogni risposta porta al telefono lo stato del gioco: nome, colore, testo, punti, giudizi.
//!
//! Il certificato è fatto in casa: la prima volta il telefono avvisa "connessione non privata".
//! Viene salvato, così l'avviso si accetta una volta sola.

use crate::microfoni::{nuovo_buffer, Canali};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::{IpAddr, Ipv4Addr, TcpListener, TcpStream};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

pub const FREQUENZA: u32 = 24000;
pub const MAX_TELEFONI: usize = 4;
const PORTA_BASE: u16 = 47320;

const PAGINA: &str = include_str!("../telefono/pagina.html");
const WORKLET: &str = include_str!("../telefono/worklet.js");

struct Posto {
    id: String,
    nome: String,
    ultimo: Option<Instant>,
    /// stato del gioco mandato dall'interfaccia (JSON già pronto)
    stato: String,
    /// quando è arrivato lo stato: se è vecchio il telefono torna ad "aspetto una canzone"
    stato_t: Option<Instant>,
    buffer: Arc<Mutex<Canali>>,
}

struct Server {
    porta: u16,
    chiave: String,
    testi: String,
    /// coda delle canzoni e nomi dei cantanti, mandati dalle pagine (JSON)
    coda: String,
    libreria: std::path::PathBuf,
}

static APP: OnceLock<tauri::AppHandle> = OnceLock::new();

/// Una canzone della libreria, quanto basta per cercarla dal telefono.
#[derive(Deserialize, Clone)]
struct VoceLib {
    percorso: String,
    #[serde(default)]
    titolo: String,
    #[serde(default)]
    artista: String,
    #[serde(default)]
    anno: String,
    #[serde(default)]
    duetto: bool,
}

/// Libreria letta dal file (riletta solo se il file cambia).
static LIBRERIA: Mutex<(Option<std::time::SystemTime>, Vec<VoceLib>)> = Mutex::new((None, Vec::new()));

struct Stato {
    posti: Vec<Posto>,
    server: Option<Server>,
}

fn stato() -> &'static Mutex<Stato> {
    static S: OnceLock<Mutex<Stato>> = OnceLock::new();
    S.get_or_init(|| {
        Mutex::new(Stato {
            posti: (0..MAX_TELEFONI)
                .map(|_| Posto { id: String::new(), nome: String::new(), ultimo: None, stato: "null".into(), stato_t: None, buffer: nuovo_buffer(1) })
                .collect(),
            server: None,
        })
    })
}

/// Il buffer di campioni di un telefono (posto da 1 a 4), usato da microfoni.rs come un ingresso.
pub fn buffer(posto: usize) -> Option<Arc<Mutex<Canali>>> {
    let s = stato().lock().ok()?;
    s.posti.get(posto.checked_sub(1)?).map(|p| p.buffer.clone())
}

#[derive(Serialize)]
pub struct Collegato {
    pub posto: usize,
    pub nome: String,
    pub attivo: bool,
}

/// Telefoni collegati (sentiti negli ultimi secondi).
pub fn collegati() -> Vec<Collegato> {
    let Ok(s) = stato().lock() else { return vec![] };
    s.posti
        .iter()
        .enumerate()
        .filter(|(_, p)| !p.id.is_empty())
        .map(|(i, p)| Collegato { posto: i + 1, nome: p.nome.clone(), attivo: p.ultimo.map(|t| t.elapsed() < Duration::from_secs(4)).unwrap_or(false) })
        .collect()
}

pub fn imposta_stato(posto: usize, valore: &serde_json::Value) {
    if let Ok(mut s) = stato().lock() {
        if let Some(p) = posto.checked_sub(1).and_then(|i| s.posti.get_mut(i)) {
            p.stato = valore.to_string();
            p.stato_t = Some(Instant::now());
        }
    }
}

#[derive(Serialize)]
pub struct Indirizzo {
    pub url: String,
    pub qr: String,
    pub ip: String,
    pub porta: u16,
    pub altri: Vec<String>,
}

/// Indirizzi IPv4 della rete di casa (usati anche dalla TV).
pub fn indirizzi() -> Vec<Ipv4Addr> { indirizzi_locali() }

/// Indirizzi IPv4 della rete di casa, il più probabile per primo.
fn indirizzi_locali() -> Vec<Ipv4Addr> {
    let mut v: Vec<Ipv4Addr> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter(|i| !i.is_loopback())
        .filter_map(|i| match i.ip() {
            IpAddr::V4(a) if !a.is_link_local() => Some(a),
            _ => None,
        })
        .collect();
    #[cfg(test)]
    if v.is_empty() {
        v.push(Ipv4Addr::LOCALHOST);
    }
    // prima 192.168.x.x (il Wi-Fi di casa), poi 10.x, poi 172.16-31 (spesso schede virtuali)
    v.sort_by_key(|a| match (a.is_private(), a.octets()[0]) {
        (true, 192) => 0,
        (true, 10) => 1,
        (true, _) => 2,
        _ => 3,
    });
    v.dedup();
    v
}

fn qr_svg(testo: &str) -> String {
    match qrcode::QrCode::new(testo.as_bytes()) {
        Ok(c) => c
            .render::<qrcode::render::svg::Color>()
            .min_dimensions(240, 240)
            .dark_color(qrcode::render::svg::Color("#0b0a1e"))
            .light_color(qrcode::render::svg::Color("#ffffff"))
            .build(),
        Err(_) => String::new(),
    }
}

#[allow(deprecated)]
fn casuale() -> String {
    // abbastanza per non farsi indovinare nella rete di casa
    let mut b = [0u8; 12];
    let _ = rustls::crypto::ring::default_provider().secure_random.fill(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// Certificato e chiave segreta: creati la prima volta e poi riusati.
fn certificato(cartella: &std::path::Path) -> Result<(Vec<u8>, Vec<u8>, String), String> {
    std::fs::create_dir_all(&cartella).map_err(|e| e.to_string())?;
    let (fc, fk, ft) = (cartella.join("cert.der"), cartella.join("chiave.der"), cartella.join("codice.txt"));
    if let (Ok(c), Ok(k), Ok(t)) = (std::fs::read(&fc), std::fs::read(&fk), std::fs::read_to_string(&ft)) {
        if !c.is_empty() && !k.is_empty() && t.trim().len() >= 16 {
            return Ok((c, k, t.trim().to_string()));
        }
    }
    let ck = rcgen::generate_simple_self_signed(vec!["starvoice.local".to_string(), "localhost".to_string()]).map_err(|e| e.to_string())?;
    let c = ck.cert.der().to_vec();
    let k = ck.key_pair.serialize_der();
    let t = casuale();
    std::fs::write(&fc, &c).map_err(|e| e.to_string())?;
    std::fs::write(&fk, &k).map_err(|e| e.to_string())?;
    std::fs::write(&ft, &t).map_err(|e| e.to_string())?;
    Ok((c, k, t))
}

/// Avvia il server (una volta sola) e restituisce l'indirizzo da mostrare col codice QR.
pub fn avvia(app: &tauri::AppHandle, testi: serde_json::Value) -> Result<Indirizzo, String> {
    let dati = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let _ = APP.set(app.clone());
    let r = avvia_in(&dati.join("telefono"), testi);
    if let Ok(mut s) = stato().lock() { if let Some(srv) = s.server.as_mut() { srv.libreria = dati.join("libreria.json"); } }
    r
}

/// La coda delle canzoni (e i nomi dei cantanti) da mostrare sul telefono.
pub fn imposta_coda(valore: &serde_json::Value) {
    if let Ok(mut s) = stato().lock() { if let Some(srv) = s.server.as_mut() { srv.coda = valore.to_string(); } }
}

fn cerca_canzoni(q: &str) -> String {
    let file = stato().lock().ok().and_then(|s| s.server.as_ref().map(|v| v.libreria.clone())).unwrap_or_default();
    let mut lib = match LIBRERIA.lock() { Ok(l) => l, Err(_) => return "{\"canzoni\":[]}".into() };
    let quando = std::fs::metadata(&file).and_then(|m| m.modified()).ok();
    if lib.0.is_none() || lib.0 != quando {
        let testo = std::fs::read_to_string(&file).unwrap_or_else(|_| "[]".into());
        let mut v: Vec<VoceLib> = serde_json::from_str(&testo).unwrap_or_default();
        v.sort_by(|a, b| a.artista.to_lowercase().cmp(&b.artista.to_lowercase()).then(a.titolo.to_lowercase().cmp(&b.titolo.to_lowercase())));
        *lib = (quando, v);
    }
    let parole: Vec<String> = q.to_lowercase().split_whitespace().map(|x| x.to_string()).collect();
    let trovate: Vec<&VoceLib> = lib.1.iter().filter(|c| {
        let dove = format!("{} {}", c.artista, c.titolo).to_lowercase();
        parole.iter().all(|p| dove.contains(p.as_str()))
    }).collect();
    let tot = trovate.len();
    let canzoni: Vec<serde_json::Value> = trovate.iter().take(60).map(|c| serde_json::json!({ "p": c.percorso, "t": c.titolo, "a": c.artista, "y": c.anno, "d": c.duetto })).collect();
    serde_json::json!({ "tot": tot, "canzoni": canzoni }).to_string()
}

fn nome_di(percorso: &str) -> String {
    LIBRERIA.lock().ok().and_then(|l| l.1.iter().find(|c| c.percorso == percorso).map(|c| format!("{} - {}", c.artista, c.titolo))).unwrap_or_default()
}

/// Il certificato del PC (lo stesso del telefono) per la pagina della TV in https.
#[allow(deprecated)]
pub fn config_tls(cartella: &std::path::Path) -> Result<Arc<rustls::ServerConfig>, String> {
    let (c, k, _) = certificato(cartella)?;
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let cfg = rustls::ServerConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .with_no_client_auth()
        .with_single_cert(vec![CertificateDer::from(c)], PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(k)))
        .map_err(|e| e.to_string())?;
    Ok(Arc::new(cfg))
}

#[allow(deprecated)]
fn avvia_in(cartella: &std::path::Path, testi: serde_json::Value) -> Result<Indirizzo, String> {
    let ips = indirizzi_locali();
    let Some(ip) = ips.first().copied() else {
        return Err("Il PC non è collegato a una rete: collega il PC al Wi-Fi o al modem di casa.".into());
    };
    let mut s = stato().lock().map_err(|_| "errore interno")?;
    if s.server.is_none() {
        let (c, k, chiave) = certificato(cartella)?;
        let provider = Arc::new(rustls::crypto::ring::default_provider());
        let cfg = rustls::ServerConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()
            .map_err(|e| e.to_string())?
            .with_no_client_auth()
            .with_single_cert(vec![CertificateDer::from(c)], PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(k)))
            .map_err(|e| e.to_string())?;
        let cfg = Arc::new(cfg);
        let mut ascolto = None;
        for porta in PORTA_BASE..PORTA_BASE + 20 {
            if let Ok(l) = TcpListener::bind(("0.0.0.0", porta)) {
                ascolto = Some((l, porta));
                break;
            }
        }
        let Some((l, porta)) = ascolto else { return Err("Nessuna porta libera per il telefono.".into()) };
        std::thread::Builder::new()
            .name("telefono".into())
            .spawn(move || {
                for c in l.incoming().flatten() {
                    let cfg = cfg.clone();
                    let _ = std::thread::Builder::new().name("telefono-conn".into()).spawn(move || connessione(c, cfg));
                }
            })
            .map_err(|e| e.to_string())?;
        s.server = Some(Server { porta, chiave, testi: String::new(), coda: "{}".into(), libreria: std::path::PathBuf::new() });
    }
    let srv = s.server.as_mut().unwrap();
    if !testi.is_null() {
        srv.testi = testi.to_string();
    }
    let url = format!("https://{}:{}/?k={}", ip, srv.porta, srv.chiave);
    let porta = srv.porta;
    let chiave = srv.chiave.clone();
    Ok(Indirizzo {
        qr: qr_svg(&url),
        url,
        ip: ip.to_string(),
        porta,
        altri: ips.iter().skip(1).map(|a| format!("https://{}:{}/?k={}", a, porta, chiave)).collect(),
    })
}

// ------------------------------------------------------------------ http minimo

struct Richiesta {
    metodo: String,
    percorso: String,
    query: HashMap<String, String>,
    corpo: Vec<u8>,
    chiudi: bool,
}

fn decodifica(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => out.push(b' '),
            b'%' if i + 2 < b.len() => {
                if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                    out.push(v);
                    i += 2;
                } else {
                    out.push(b'%');
                }
            }
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn leggi_richiesta<R: BufRead>(r: &mut R) -> Option<Richiesta> {
    let mut riga = String::new();
    if r.read_line(&mut riga).ok()? == 0 {
        return None;
    }
    let mut parti = riga.split_whitespace();
    let metodo = parti.next()?.to_string();
    let destinazione = parti.next()?.to_string();
    let mut lunghezza = 0usize;
    let mut chiudi = false;
    loop {
        let mut h = String::new();
        if r.read_line(&mut h).ok()? == 0 {
            return None;
        }
        let h = h.trim_end();
        if h.is_empty() {
            break;
        }
        if let Some((n, v)) = h.split_once(':') {
            let n = n.trim().to_ascii_lowercase();
            let v = v.trim();
            if n == "content-length" {
                lunghezza = v.parse().ok()?;
            } else if n == "connection" && v.eq_ignore_ascii_case("close") {
                chiudi = true;
            }
        }
    }
    if lunghezza > 512 * 1024 {
        return None;
    }
    let mut corpo = vec![0u8; lunghezza];
    r.read_exact(&mut corpo).ok()?;
    let (percorso, q) = destinazione.split_once('?').unwrap_or((&destinazione, ""));
    let query = q
        .split('&')
        .filter_map(|kv| kv.split_once('=').map(|(k, v)| (k.to_string(), decodifica(v))))
        .collect();
    Some(Richiesta { metodo, percorso: percorso.to_string(), query, corpo, chiudi })
}

fn rispondi<W: Write>(w: &mut W, codice: &str, tipo: &str, corpo: &[u8]) -> std::io::Result<()> {
    let testa = format!(
        "HTTP/1.1 {codice}\r\nContent-Type: {tipo}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: keep-alive\r\nX-Content-Type-Options: nosniff\r\n\r\n",
        corpo.len()
    );
    w.write_all(testa.as_bytes())?;
    w.write_all(corpo)?;
    w.flush()
}

fn connessione(tcp: TcpStream, cfg: Arc<rustls::ServerConfig>) {
    let _ = tcp.set_read_timeout(Some(Duration::from_secs(30)));
    let _ = tcp.set_write_timeout(Some(Duration::from_secs(10)));
    let _ = tcp.set_nodelay(true);
    let Ok(conn) = rustls::ServerConnection::new(cfg) else { return };
    let tls = rustls::StreamOwned::new(conn, tcp);
    let mut r = BufReader::new(tls);
    while let Some(q) = leggi_richiesta(&mut r) {
        let (codice, tipo, corpo) = gestisci(&q);
        if rispondi(r.get_mut(), codice, tipo, &corpo).is_err() || q.chiudi {
            break;
        }
    }
}

fn chiave_giusta(q: &Richiesta) -> bool {
    let Ok(s) = stato().lock() else { return false };
    match (&s.server, q.query.get("k")) {
        (Some(srv), Some(k)) => !k.is_empty() && *k == srv.chiave,
        _ => false,
    }
}

fn gestisci(q: &Richiesta) -> (&'static str, &'static str, Vec<u8>) {
    let json = "application/json; charset=utf-8";
    match (q.metodo.as_str(), q.percorso.as_str()) {
        ("GET", "/") => {
            if !chiave_giusta(q) {
                return ("403 Forbidden", "text/plain; charset=utf-8", "Inquadra di nuovo il codice QR nel programma StarVoice.".into());
            }
            let testi = stato().lock().ok().and_then(|s| s.server.as_ref().map(|v| v.testi.clone())).unwrap_or_default();
            let testi = if testi.is_empty() { "{}".to_string() } else { testi.replace("</", "<\\/") };
            ("200 OK", "text/html; charset=utf-8", PAGINA.replace("/*TESTI*/{}", &testi).into_bytes())
        }
        ("GET", "/worklet.js") => ("200 OK", "text/javascript; charset=utf-8", WORKLET.as_bytes().to_vec()),
        ("POST", "/ciao") => {
            if !chiave_giusta(q) {
                return ("403 Forbidden", json, b"{\"errore\":\"chiave\"}".to_vec());
            }
            let id = q.query.get("id").cloned().unwrap_or_default();
            let nome = q.query.get("nome").cloned().unwrap_or_default();
            let posto = assegna(&id, &nome);
            (if posto > 0 { "200 OK" } else { "409 Conflict" }, json, format!("{{\"posto\":{posto}}}").into_bytes())
        }
        ("POST", "/audio") => {
            if !chiave_giusta(q) {
                return ("403 Forbidden", json, b"{\"errore\":\"chiave\"}".to_vec());
            }
            let id = q.query.get("id").cloned().unwrap_or_default();
            let posto: usize = q.query.get("p").and_then(|v| v.parse().ok()).unwrap_or(0);
            match ricevi(posto, &id, &q.corpo) {
                Some(st) => ("200 OK", json, format!("{{\"posto\":{posto},\"stato\":{st}}}").into_bytes()),
                None => ("409 Conflict", json, b"{\"posto\":0}".to_vec()),
            }
        }
        ("GET", "/canzoni") => {
            if !chiave_giusta(q) { return ("403 Forbidden", json, b"{}".to_vec()); }
            ("200 OK", json, cerca_canzoni(q.query.get("q").map(|s| s.as_str()).unwrap_or("")).into_bytes())
        }
        ("GET", "/coda") => {
            if !chiave_giusta(q) { return ("403 Forbidden", json, b"{}".to_vec()); }
            let c = stato().lock().ok().and_then(|s| s.server.as_ref().map(|v| v.coda.clone())).unwrap_or_else(|| "{}".into());
            ("200 OK", json, c.into_bytes())
        }
        ("POST", "/coda") => {
            // aggiungi o togli una canzone: lo fa la pagina aperta sul PC, che tiene la coda
            if !chiave_giusta(q) { return ("403 Forbidden", json, b"{}".to_vec()); }
            let Ok(mut v) = serde_json::from_slice::<serde_json::Value>(&q.corpo) else { return ("400 Bad Request", json, b"{}".to_vec()) };
            if let Some(p) = v.get("p").and_then(|x| x.as_str()).map(|x| x.to_string()) {
                let n = nome_di(&p);
                if !n.is_empty() { v["n"] = serde_json::Value::String(n); }
            }
            crate::tv::inoltra("telefono-coda", &v);
            if let Some(app) = APP.get() { let _ = app.emit("telefono-coda", v); }
            ("200 OK", json, b"{\"ok\":true}".to_vec())
        }
        ("POST", "/tasto") => {
            if !chiave_giusta(q) { return ("403 Forbidden", json, b"{}".to_vec()); }
            let t = q.query.get("t").cloned().unwrap_or_default();
            if !["su", "giu", "sinistra", "destra", "invio", "indietro", "pausa"].contains(&t.as_str()) { return ("400 Bad Request", json, b"{}".to_vec()); }
            crate::tv::inoltra("telefono-tasto", &t);
            if let Some(app) = APP.get() { let _ = app.emit("telefono-tasto", t); }
            ("200 OK", json, b"{\"ok\":true}".to_vec())
        }
        _ => ("404 Not Found", "text/plain; charset=utf-8", b"".to_vec()),
    }
}

/// Dà un posto (1..4) al telefono: lo stesso di prima se lo aveva già, altrimenti il primo libero.
fn assegna(id: &str, nome: &str) -> usize {
    if id.len() < 8 || id.len() > 64 {
        return 0;
    }
    let Ok(mut s) = stato().lock() else { return 0 };
    let nome: String = nome.chars().filter(|c| !c.is_control()).take(40).collect();
    if let Some(i) = s.posti.iter().position(|p| p.id == id) {
        s.posti[i].ultimo = Some(Instant::now());
        if !nome.is_empty() {
            s.posti[i].nome = nome;
        }
        return i + 1;
    }
    let libero = |p: &Posto| p.id.is_empty() || p.ultimo.map(|t| t.elapsed() > Duration::from_secs(60)).unwrap_or(true);
    if let Some(i) = s.posti.iter().position(|p| p.id.is_empty()).or_else(|| s.posti.iter().position(libero)) {
        let p = &mut s.posti[i];
        p.id = id.to_string();
        p.nome = nome;
        p.ultimo = Some(Instant::now());
        p.stato = "null".into();
        return i + 1;
    }
    0
}

/// Campioni arrivati da un telefono: li mette nel suo buffer e restituisce lo stato del gioco.
fn ricevi(posto: usize, id: &str, corpo: &[u8]) -> Option<String> {
    let (buffer, st) = {
        let mut s = stato().lock().ok()?;
        let p = s.posti.get_mut(posto.checked_sub(1)?)?;
        if p.id != id {
            return None;
        }
        p.ultimo = Some(Instant::now());
        let fresco = p.stato_t.map(|t| t.elapsed() < Duration::from_millis(2500)).unwrap_or(false);
        (p.buffer.clone(), if fresco { p.stato.clone() } else { "null".to_string() })
    };
    if let Ok(mut b) = buffer.lock() {
        for c in corpo.chunks_exact(2) {
            b.aggiungi(&[i16::from_le_bytes([c[0], c[1]]) as f32 / 32768.0]);
        }
    }
    Some(st)
}

#[cfg(test)]
mod prove {
    /// Avvia il server e aspetta un telefono simulato (usato dalla prova con il browser).
    #[test]
    #[ignore]
    fn server_di_prova() {
        let ind = super::avvia_in(std::path::Path::new("/tmp/sv-telefono"), serde_json::json!({"Tocca per iniziare": "Tocca qui"})).unwrap();
        std::fs::write("/tmp/sv-telefono/url.txt", &ind.url).unwrap();
        let mut analisi = crate::intonazione::Rilevatore::new(super::FREQUENZA as f32);
        let inizio = std::time::Instant::now();
        while inizio.elapsed().as_secs() < 40 {
            std::thread::sleep(std::time::Duration::from_millis(500));
            super::imposta_stato(1, &serde_json::json!({"nome":"Gabriele","col":"#34d399","punti":1234,"riga":[["Can",0,4,0],["ta ",4,4,0],["con ",8,4,1],["me",12,8,0]],"prossima":"sotto le stelle","b":6,"mspb":120,"gioca":true,"target":69,"midi":69.3,"tol":1,"giud":{"id":"x1","testo":"Ottimo!","col":"#4ade80","bonus":54,"voto":6}}));
            if let Some(b) = super::buffer(1) {
                let campioni: Vec<f32> = { let b = b.lock().unwrap(); let q = &b.q[0]; q.iter().rev().take(2048).rev().copied().collect() };
                let scritti = b.lock().unwrap().scritti;
                if campioni.len() >= 2048 {
                    let l = analisi.analizza(&campioni, 0.001);
                    println!("RISULTATO scritti={} midi={:?} volume={:.3}", scritti, l.midi, l.volume);
                }
            }
        }
    }
}
