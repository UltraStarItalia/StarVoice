//! Microfoni: elenco, apertura (anche più dispositivi e canali insieme) e analisi continua.
//! I risultati vengono mandati all'interfaccia con l'evento "voce" circa 60 volte al secondo.

use crate::eco::Riverbero;
use crate::intonazione::{Filtro, Rilevatore};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct Microfono {
    pub id: String,
    pub nome: String,
    pub canali: u16,
    pub predefinito: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Assegnazione {
    pub giocatore: usize,
    /// id del microfono ("" = quello predefinito)
    pub dispositivo: String,
    /// canale: -1 = tutti mescolati, 0 = sinistro, 1 = destro, 2.. = altri canali
    pub canale: i32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Voce {
    pub g: usize,
    pub midi: Option<f32>,
    pub liv: f32,
}

enum Comando {
    Avvia(Vec<Assegnazione>, AppHandle),
    Ferma,
    Soglia(f32),
    Monitor { attivo: bool, volume: f32, eco: f32 },
    /// la canzone parte o riprende (ms = punto della musica): la voce si registra da qui
    RegInizia { cartella: std::path::PathBuf, ms: f64 },
    /// pausa: la registrazione si ferma finché la canzone non riprende
    RegPausa,
    /// canzone finita: chiude i file e risponde con l'elenco (JSON)
    RegFine(Sender<String>),
}

static MOTORE: OnceLock<Mutex<Sender<Comando>>> = OnceLock::new();

fn motore() -> Sender<Comando> {
    MOTORE
        .get_or_init(|| {
            let (tx, rx) = channel::<Comando>();
            std::thread::Builder::new()
                .name("microfoni".into())
                .spawn(move || ciclo(rx))
                .expect("thread microfoni");
            Mutex::new(tx)
        })
        .lock()
        .unwrap()
        .clone()
}

fn nomi_unici(host: &cpal::Host) -> Vec<(String, cpal::Device)> {
    let mut visti: HashMap<String, usize> = HashMap::new();
    let mut out = Vec::new();
    if let Ok(dispositivi) = host.input_devices() {
        for d in dispositivi {
            let nome = d.name().unwrap_or_else(|_| "Microfono".into());
            let n = visti.entry(nome.clone()).or_insert(0);
            *n += 1;
            let id = if *n > 1 { format!("{nome} #{n}") } else { nome };
            out.push((id, d));
        }
    }
    out
}

pub fn elenca() -> Vec<Microfono> {
    let host = cpal::default_host();
    let predefinito = host.default_input_device().and_then(|d| d.name().ok()).unwrap_or_default();
    nomi_unici(&host)
        .into_iter()
        .map(|(id, d)| {
            let canali = d.default_input_config().map(|c| c.channels()).unwrap_or(1);
            let nome = d.name().unwrap_or_default();
            Microfono { predefinito: nome == predefinito, nome, id, canali }
        })
        .chain(crate::telefono::collegati().into_iter().map(|t| Microfono {
            id: format!("telefono:{}", t.posto),
            nome: if t.nome.is_empty() { format!("📱 Telefono {}", t.posto) } else { format!("📱 Telefono {} · {}", t.posto, t.nome) },
            canali: 1,
            predefinito: false,
        }))
        .collect()
}

pub fn avvia(assegnazioni: Vec<Assegnazione>, app: AppHandle) {
    let _ = motore().send(Comando::Avvia(assegnazioni, app));
}
pub fn ferma() {
    let _ = motore().send(Comando::Ferma);
}
/// Registrazione della voce per il riascolto: parte (o riprende) al punto `ms` della musica.
pub fn registra_inizia(cartella: std::path::PathBuf, ms: f64) {
    let _ = motore().send(Comando::RegInizia { cartella, ms });
}
pub fn registra_pausa() {
    let _ = motore().send(Comando::RegPausa);
}
/// Chiude i file registrati e dice dove sono e da che punto della musica parte ogni pezzo.
pub fn registra_fine() -> String {
    let (tx, rx) = channel();
    if motore().send(Comando::RegFine(tx)).is_err() { return "{\"tracce\":[]}".into(); }
    rx.recv_timeout(Duration::from_secs(5)).unwrap_or_else(|_| "{\"tracce\":[]}".into())
}

pub fn imposta_soglia(s: f32) {
    let _ = motore().send(Comando::Soglia(s));
}
pub fn imposta_monitor(attivo: bool, volume: f32, eco: f32) {
    let _ = motore().send(Comando::Monitor { attivo, volume: volume.clamp(0.0, 2.0), eco: eco.clamp(0.0, 1.0) });
}

/// Voce da mandare in cuffia: campioni alla frequenza del microfono, con volume ed eco.
struct Passaggio {
    coda: VecDeque<f32>,
    frequenza_ingresso: f32,
    volume: f32,
    eco: f32,
}

/// Apre l'uscita audio predefinita e la riempie con la voce (ricampionata) più l'eco.
fn apri_uscita(stato: Arc<Mutex<Passaggio>>) -> Result<cpal::Stream, String> {
    let host = cpal::default_host();
    let dev = host.default_output_device().ok_or("nessuna uscita audio")?;
    let cfg = dev.default_output_config().map_err(|e| e.to_string())?;
    let canali = cfg.channels() as usize;
    let freq_uscita = cfg.sample_rate().0 as f32;
    let config: cpal::StreamConfig = cfg.clone().into();
    let mut rev = Riverbero::new(freq_uscita);
    let mut pos = 0.0f32;
    let mut precedente = 0.0f32;
    let mut riempi = move |uscita: &mut [f32]| {
        let Ok(mut st) = stato.lock() else { return };
        let passo = st.frequenza_ingresso / freq_uscita;
        // non accumulare ritardo: se la coda cresce troppo, salta avanti
        let massimo = (st.frequenza_ingresso * 0.06) as usize;
        while st.coda.len() > massimo.max(512) {
            st.coda.pop_front();
        }
        for frame in uscita.chunks_mut(canali) {
            let x = if st.coda.len() >= 2 {
                let a = st.coda[0];
                let b = st.coda[1];
                let v = a + (b - a) * pos;
                pos += passo;
                while pos >= 1.0 && !st.coda.is_empty() {
                    pos -= 1.0;
                    precedente = st.coda.pop_front().unwrap_or(0.0);
                }
                v
            } else {
                precedente *= 0.95;
                precedente
            };
            let y = (x + rev.elabora(x) * st.eco * 2.5) * st.volume;
            let y = y.clamp(-1.0, 1.0);
            for c in frame.iter_mut() {
                *c = y;
            }
        }
    };
    let errore = |e| { eprintln!("errore uscita: {e}"); crate::registro::errore(&format!("Cuffia: {e}")); };
    let flusso = match cfg.sample_format() {
        cpal::SampleFormat::F32 => dev.build_output_stream(&config, move |d: &mut [f32], _| riempi(d), errore, None),
        cpal::SampleFormat::I16 => {
            let mut tmp = Vec::new();
            dev.build_output_stream(&config, move |d: &mut [i16], _| {
                tmp.resize(d.len(), 0.0);
                riempi(&mut tmp);
                for (o, v) in d.iter_mut().zip(tmp.iter()) { *o = (*v * 32767.0) as i16; }
            }, errore, None)
        }
        cpal::SampleFormat::U16 => {
            let mut tmp = Vec::new();
            dev.build_output_stream(&config, move |d: &mut [u16], _| {
                tmp.resize(d.len(), 0.0);
                riempi(&mut tmp);
                for (o, v) in d.iter_mut().zip(tmp.iter()) { *o = ((*v * 32767.0) + 32768.0) as u16; }
            }, errore, None)
        }
        altro => return Err(format!("formato uscita non supportato: {altro:?}")),
    }
    .map_err(|e| e.to_string())?;
    flusso.play().map_err(|e| e.to_string())?;
    Ok(flusso)
}

/// Campioni recenti di un dispositivo, separati per canale.
pub struct Canali {
    pub(crate) q: Vec<VecDeque<f32>>,
    /// quanti campioni (per canale) sono arrivati in tutto
    pub(crate) scritti: u64,
}

impl Canali {
    /// Aggiunge un gruppo di campioni (uno per canale).
    pub fn aggiungi(&mut self, valori: &[f32]) {
        for (c, v) in valori.iter().enumerate() {
            if let Some(q) = self.q.get_mut(c) {
                if q.len() >= TENUTI {
                    q.pop_front();
                }
                q.push_back(*v);
            }
        }
        self.scritti += 1;
    }
}

pub fn nuovo_buffer(canali: usize) -> Arc<Mutex<Canali>> {
    Arc::new(Mutex::new(Canali { q: vec![VecDeque::with_capacity(TENUTI); canali], scritti: 0 }))
}

struct Ingresso {
    /// None per i telefoni: i campioni arrivano dalla rete
    _flusso: Option<cpal::Stream>,
    frequenza: u32,
    canali: usize,
    buffer: Arc<Mutex<Canali>>,
}

const TENUTI: usize = 8192;

/// Per avvisare la pagina anche dall'interno del flusso audio (microfono staccato mentre si canta).
static APP_MIC: std::sync::OnceLock<AppHandle> = std::sync::OnceLock::new();

fn avvisa(testo: String) {
    crate::registro::scrivi("AVVISO", &format!("Microfono: {testo}"));
    crate::tv::inoltra("errore-microfono", &testo);
    if let Some(a) = APP_MIC.get() { let _ = a.emit("errore-microfono", testo); }
}

fn apri(dispositivo: &cpal::Device) -> Result<Ingresso, String> {
    let cfg = dispositivo.default_input_config().map_err(|e| e.to_string())?;
    let canali = cfg.channels() as usize;
    let frequenza = cfg.sample_rate().0;
    let buffer = Arc::new(Mutex::new(Canali { q: vec![VecDeque::with_capacity(TENUTI); canali], scritti: 0 }));
    let b2 = buffer.clone();
    let nome = dispositivo.name().unwrap_or_default();
    let avvisato = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let errore = move |e: cpal::StreamError| {
        eprintln!("errore microfono: {e}");
        crate::registro::errore(&format!("Microfono (durante il canto): {e}"));
        // una volta sola per flusso: di solito vuol dire che il microfono è stato staccato
        if !avvisato.swap(true, std::sync::atomic::Ordering::Relaxed) {
            avvisa(format!("«{nome}» non risponde più: è stato staccato? Ricollegalo e riapri la canzone."));
        }
    };
    let scrivi = move |dati: &mut dyn Iterator<Item = f32>| {
        if let Ok(mut b) = b2.lock() {
            let mut c = 0usize;
            for v in dati {
                let q = &mut b.q[c];
                if q.len() >= TENUTI {
                    q.pop_front();
                }
                q.push_back(v);
                c += 1;
                if c == canali {
                    c = 0;
                    b.scritti += 1;
                }
            }
        }
    };
    let config: cpal::StreamConfig = cfg.clone().into();
    let flusso = match cfg.sample_format() {
        cpal::SampleFormat::F32 => {
            let s = scrivi;
            dispositivo.build_input_stream(&config, move |d: &[f32], _| s(&mut d.iter().copied()), errore, None)
        }
        cpal::SampleFormat::I16 => {
            let s = scrivi;
            dispositivo.build_input_stream(&config, move |d: &[i16], _| s(&mut d.iter().map(|v| *v as f32 / 32768.0)), errore, None)
        }
        cpal::SampleFormat::U16 => {
            let s = scrivi;
            dispositivo.build_input_stream(&config, move |d: &[u16], _| s(&mut d.iter().map(|v| (*v as f32 - 32768.0) / 32768.0)), errore, None)
        }
        cpal::SampleFormat::I32 => {
            let s = scrivi;
            dispositivo.build_input_stream(&config, move |d: &[i32], _| s(&mut d.iter().map(|v| *v as f32 / 2147483648.0)), errore, None)
        }
        altro => return Err(format!("formato audio non supportato: {altro:?}")),
    }
    .map_err(|e| e.to_string())?;
    flusso.play().map_err(|e| e.to_string())?;
    Ok(Ingresso { _flusso: Some(flusso), frequenza, canali, buffer })
}

/// Voce di un giocatore registrata su file WAV (un canale, 16 bit), a pezzi:
/// ogni pezzo comincia quando la canzone parte, riprende o salta in un altro punto.
struct Traccia {
    g: usize,
    frequenza: u32,
    percorso: std::path::PathBuf,
    file: std::io::BufWriter<std::fs::File>,
    scritti: u64,
    /// (campione da cui parte il pezzo, punto della musica in ms)
    pezzi: Vec<(u64, f64)>,
    inizio_pezzo: Instant,
    nel_pezzo: u64,
}

impl Traccia {
    fn nuova(cartella: &std::path::Path, g: usize, frequenza: u32) -> std::io::Result<Traccia> {
        use std::io::Write;
        let percorso = cartella.join(format!("voce-{}.wav", g + 1));
        let mut file = std::io::BufWriter::new(std::fs::File::create(&percorso)?);
        file.write_all(&intestazione_wav(frequenza, 1, 0))?;
        Ok(Traccia { g, frequenza, percorso, file, scritti: 0, pezzi: Vec::new(), inizio_pezzo: Instant::now(), nel_pezzo: 0 })
    }
    fn scrivi(&mut self, v: &[f32]) {
        use std::io::Write;
        for x in v {
            let c = (x.clamp(-1.0, 1.0) * 32767.0) as i16;
            let _ = self.file.write_all(&c.to_le_bytes());
        }
        self.scritti += v.len() as u64;
        self.nel_pezzo += v.len() as u64;
    }
    /// Se dal microfono non arriva niente (telefono lontano, attimo di blocco) metto silenzio,
    /// così la voce non si sposta rispetto alla musica.
    fn riempi(&mut self, margine: f32) {
        let atteso = (self.inizio_pezzo.elapsed().as_secs_f32() - margine).max(0.0) * self.frequenza as f32;
        let mancano = atteso as i64 - self.nel_pezzo as i64;
        if mancano > 0 { self.scrivi(&vec![0.0; mancano as usize]); }
    }
    fn chiudi(mut self) -> serde_json::Value {
        use std::io::{Seek, SeekFrom, Write};
        let _ = self.file.flush();
        if let Ok(mut f) = self.file.into_inner() {
            let _ = f.seek(SeekFrom::Start(0));
            let _ = f.write_all(&intestazione_wav(self.frequenza, 1, self.scritti as u32 * 2));
        }
        serde_json::json!({ "g": self.g, "file": self.percorso.to_string_lossy(), "freq": self.frequenza, "campioni": self.scritti, "pezzi": self.pezzi })
    }
}

/// Intestazione di un file WAV PCM a 16 bit.
pub fn intestazione_wav(frequenza: u32, canali: u16, byte_dati: u32) -> Vec<u8> {
    let mut h = Vec::with_capacity(44);
    h.extend_from_slice(b"RIFF");
    h.extend_from_slice(&(36 + byte_dati).to_le_bytes());
    h.extend_from_slice(b"WAVEfmt ");
    h.extend_from_slice(&16u32.to_le_bytes());
    h.extend_from_slice(&1u16.to_le_bytes());
    h.extend_from_slice(&canali.to_le_bytes());
    h.extend_from_slice(&frequenza.to_le_bytes());
    h.extend_from_slice(&(frequenza * canali as u32 * 2).to_le_bytes());
    h.extend_from_slice(&(canali * 2).to_le_bytes());
    h.extend_from_slice(&16u16.to_le_bytes());
    h.extend_from_slice(b"data");
    h.extend_from_slice(&byte_dati.to_le_bytes());
    h
}

struct Registrazione {
    cartella: std::path::PathBuf,
    attiva: bool,
    tracce: Vec<Traccia>,
}

impl Registrazione {
    /// Un pezzo nuovo per ogni giocatore (al primo avvio crea i file).
    fn riparti(&mut self, giocatori: &[Giocatore], ingressi: &HashMap<String, Ingresso>, ms: f64) {
        for g in giocatori {
            if self.tracce.iter().any(|t| t.g == g.a.giocatore) { continue; }
            let freq = ingressi.get(&g.chiave).map(|i| i.frequenza).unwrap_or(48000);
            match Traccia::nuova(&self.cartella, g.a.giocatore, freq) {
                Ok(t) => self.tracce.push(t),
                Err(e) => crate::registro::errore(&format!("Registrazione della voce: {e}")),
            }
        }
        if self.attiva { for t in self.tracce.iter_mut() { t.riempi(0.0); } }
        for t in self.tracce.iter_mut() {
            t.pezzi.push((t.scritti, ms));
            t.inizio_pezzo = Instant::now();
            t.nel_pezzo = 0;
        }
        self.attiva = true;
    }
    fn pausa(&mut self) {
        if self.attiva { for t in self.tracce.iter_mut() { t.riempi(0.0); } }
        self.attiva = false;
    }
}

/// Volume automatico per i microfoni del PC (i telefoni lo fanno già da soli):
/// se la voce arriva debole la alza, fino a 8 volte, senza alzare troppo il rumore di fondo.
struct Volume {
    attivo: bool,
    /// il punto più forte della voce negli ultimi secondi di canto
    picco: f32,
    /// il rumore di fondo (il punto più forte quando nessuno canta)
    rumore: f32,
    guadagno: f32,
}

impl Volume {
    fn nuovo(attivo: bool) -> Volume { Volume { attivo, picco: 0.3, rumore: f32::MAX, guadagno: 1.0 } }
    /// `p`: il punto più forte del pezzo appena arrivato. Ritorna il guadagno da usare.
    fn aggiorna(&mut self, p: f32) -> f32 {
        if !self.attivo { return 1.0; }
        if p < self.rumore { self.rumore = p.max(0.0001); } else { self.rumore = (self.rumore * 1.0002).min(p); }
        if p > (self.rumore * 4.0).max(0.002) { self.picco = p.max(self.picco * 0.998); }
        // voce a circa 0,3; il rumore alzato non deve superare la soglia normale
        let tetto = (0.006 / self.rumore).max(1.0);
        let voluto = (0.3 / self.picco.max(0.0001)).clamp(1.0, 8.0).min(tetto);
        self.guadagno += (voluto - self.guadagno) * 0.05;
        self.guadagno
    }
}

/// Il canale con più suono (molti microfoni USB dicono di avere due canali ma ne usano uno solo:
/// mescolarli dimezzava la voce).
fn canale_migliore(q: &[VecDeque<f32>], da: usize, a: usize) -> usize {
    let mut meglio = (0usize, -1.0f32);
    for (c, cq) in q.iter().enumerate() {
        let e: f32 = (da..a).map(|i| cq[i] * cq[i]).sum();
        if e > meglio.1 { meglio = (c, e); }
    }
    meglio.0
}

struct Giocatore {
    volume: Volume,
    a: Assegnazione,
    chiave: String,
    rilevatore: Rilevatore,
    filtro: Filtro,
    campioni: Vec<f32>,
    /// fin dove la voce è già stata mandata in cuffia
    letti: u64,
    /// quando sono arrivati campioni nuovi l'ultima volta (un telefono può smettere di mandarli)
    nuovo: Instant,
}

fn ciclo(rx: std::sync::mpsc::Receiver<Comando>) {
    let mut ingressi: HashMap<String, Ingresso> = HashMap::new();
    let mut giocatori: Vec<Giocatore> = Vec::new();
    let mut app: Option<AppHandle> = None;
    let mut soglia = 0.004f32;
    let mut ultimo = Instant::now();
    let passaggio = Arc::new(Mutex::new(Passaggio { coda: VecDeque::new(), frequenza_ingresso: 48000.0, volume: 0.6, eco: 0.35 }));
    let mut uscita_cuffia: Option<cpal::Stream> = None;
    let mut monitor_attivo = false;
    let mut reg: Option<Registrazione> = None;
    loop {
        match rx.recv_timeout(Duration::from_millis(16)) {
            Ok(Comando::Avvia(assegnazioni, a)) => {
                let _ = APP_MIC.set(a.clone());
                ingressi.clear();
                giocatori.clear();
                let host = cpal::default_host();
                let tutti = nomi_unici(&host);
                let predefinito = host.default_input_device().and_then(|d| d.name().ok()).unwrap_or_default();
                // chi canta con quale microfono, per accorgersi se due giocatori finiscono sullo stesso
                let mut usati: Vec<(String, String, i32)> = Vec::new();
                for mut asg in assegnazioni {
                    // microfono scelto che non c'è più (USB staccato o in un'altra porta, nome cambiato da Windows)
                    if !asg.dispositivo.is_empty() && !asg.dispositivo.starts_with("telefono:") && !tutti.iter().any(|(id, _)| *id == asg.dispositivo) {
                        avvisa(format!("«{}» non c'è: forse è staccato o in un'altra porta USB. Per ora uso il microfono predefinito{}. Controlla in Impostazioni › Microfoni.",
                            asg.dispositivo, if predefinito.is_empty() { String::new() } else { format!(" «{predefinito}»") }));
                        asg.dispositivo = String::new();
                    }
                    let chiave = if asg.dispositivo.is_empty() {
                        host.default_input_device().and_then(|d| d.name().ok()).unwrap_or_default()
                    } else {
                        asg.dispositivo.clone()
                    };
                    if !ingressi.contains_key(&chiave) {
                        if let Some(n) = chiave.strip_prefix("telefono:").and_then(|n| n.parse::<usize>().ok()) {
                            // telefono: il suono arriva dalla rete, 24000 campioni al secondo, 1 canale
                            if let Some(b) = crate::telefono::buffer(n) {
                                ingressi.insert(chiave.clone(), Ingresso { _flusso: None, frequenza: crate::telefono::FREQUENZA, canali: 1, buffer: b });
                            } else {
                                continue;
                            }
                        }
                    }
                    if !ingressi.contains_key(&chiave) {
                        let dev = tutti.iter().find(|(id, _)| *id == chiave).map(|(_, d)| d.clone()).or_else(|| host.default_input_device());
                        match dev.map(|d| apri(&d)) {
                            Some(Ok(i)) => {
                                ingressi.insert(chiave.clone(), i);
                            }
                            Some(Err(e)) => {
                                crate::registro::errore(&format!("Microfono {chiave}: {e}"));
                                { let m_ = format!("{chiave}: {e}"); crate::tv::inoltra("errore-microfono", &m_); let _ = a.emit("errore-microfono", m_); }
                                continue;
                            }
                            None => {
                                crate::registro::errore("Nessun microfono trovato");
                                { let m_ = "Nessun microfono trovato".to_string(); crate::tv::inoltra("errore-microfono", &m_); let _ = a.emit("errore-microfono", m_); }
                                continue;
                            }
                        }
                    }
                    let chi = format!("Giocatore {}", asg.giocatore + 1);
                    // stesso microfono e stesso canale (due canali diversi di una scheda audio vanno bene)
                    if let Some((altro, _, _)) = usati.iter().find(|(_, k, c)| *k == chiave && !k.starts_with("telefono:") && (*c == asg.canale || *c < 0 || asg.canale < 0)) {
                        avvisa(format!("{altro} e {chi} usano lo stesso microfono: cantando insieme si confondono. Scegli microfoni diversi in Impostazioni › Microfoni."));
                    }
                    usati.push((chi, chiave.clone(), asg.canale));
                    let freq = ingressi[&chiave].frequenza as f32;
                    let letti = ingressi[&chiave].buffer.lock().map(|b| b.scritti).unwrap_or(0);
                    let pc = !chiave.starts_with("telefono:");
                    giocatori.push(Giocatore { volume: Volume::nuovo(pc), a: asg, chiave, rilevatore: Rilevatore::new(freq), filtro: Filtro::default(), campioni: Vec::new(), letti, nuovo: Instant::now() });
                }
                app = Some(a);
            }
            Ok(Comando::Ferma) => {
                ingressi.clear();
                giocatori.clear();
                uscita_cuffia = None;
                monitor_attivo = false;
            }
            Ok(Comando::Soglia(s)) => soglia = s,
            Ok(Comando::RegInizia { cartella, ms }) => {
                let r = reg.get_or_insert_with(|| {
                    let _ = std::fs::create_dir_all(&cartella);
                    Registrazione { cartella: cartella.clone(), attiva: false, tracce: Vec::new() }
                });
                r.riparti(&giocatori, &ingressi, ms);
            }
            Ok(Comando::RegPausa) => { if let Some(r) = reg.as_mut() { r.pausa(); } }
            Ok(Comando::RegFine(tx)) => {
                let mut tracce = Vec::new();
                if let Some(mut r) = reg.take() {
                    r.pausa();
                    for t in r.tracce { tracce.push(t.chiudi()); }
                }
                let _ = tx.send(serde_json::json!({ "tracce": tracce }).to_string());
            }
            Ok(Comando::Monitor { attivo, volume, eco }) => {
                if let Ok(mut p) = passaggio.lock() {
                    p.volume = volume;
                    p.eco = eco;
                    p.coda.clear();
                }
                monitor_attivo = attivo;
                if attivo && uscita_cuffia.is_none() {
                    match apri_uscita(passaggio.clone()) {
                        Ok(f) => uscita_cuffia = Some(f),
                        Err(e) => {
                            if let Some(a) = &app {
                                crate::registro::errore(&format!("Cuffia: {e}"));
                                { let m_ = format!("cuffia: {e}"); crate::tv::inoltra("errore-microfono", &m_); let _ = a.emit("errore-microfono", m_); }
                            }
                            monitor_attivo = false;
                        }
                    }
                }
                if !attivo {
                    uscita_cuffia = None;
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        let passati = ultimo.elapsed().as_secs_f32() * 1000.0;
        if passati < 14.0 || giocatori.is_empty() {
            continue;
        }
        ultimo = Instant::now();
        let mut uscita = Vec::with_capacity(giocatori.len());
        let registra = reg.as_ref().map(|r| r.attiva).unwrap_or(false);
        for g in giocatori.iter_mut() {
            let Some(ing) = ingressi.get(&g.chiave) else { continue };
            // circa 43 ms di suono: abbastanza per le note basse
            let finestra = if ing.frequenza > 32000 { 2048 } else { 1024 };
            g.campioni.clear();
            let mut nuovi: Vec<f32> = Vec::new();
            if let Ok(b) = ing.buffer.lock() {
                let len = b.q.first().map(|q| q.len()).unwrap_or(0);
                if len < finestra {
                    continue;
                }
                let canale = if g.a.canale >= 0 && (g.a.canale as usize) < ing.canali {
                    g.a.canale as usize
                } else {
                    canale_migliore(&b.q, len - finestra, len)
                };
                let valore = |i: usize| -> f32 { b.q[canale][i] };
                for i in len - finestra..len {
                    g.campioni.push(valore(i));
                }
                // voce arrivata dall'ultima volta, per la cuffia
                let arrivati = (b.scritti - g.letti.min(b.scritti)).min(len as u64) as usize;
                if monitor_attivo || registra {
                    for i in len - arrivati..len {
                        nuovi.push(valore(i));
                    }
                }
                if b.scritti != g.letti {
                    g.nuovo = Instant::now();
                }
                g.letti = b.scritti;
            }
            // volume automatico (solo microfoni del PC)
            let picco = g.campioni.iter().fold(0.0f32, |m, v| m.max(v.abs()));
            let k = g.volume.aggiorna(picco);
            if k > 1.01 {
                for v in g.campioni.iter_mut() { *v = (*v * k).clamp(-1.0, 1.0); }
                for v in nuovi.iter_mut() { *v = (*v * k).clamp(-1.0, 1.0); }
            }
            if registra {
                if let Some(t) = reg.as_mut().and_then(|r| r.tracce.iter_mut().find(|t| t.g == g.a.giocatore)) {
                    // se il microfono è rimasto indietro di più di un quinto di secondo, prima metto silenzio
                    t.riempi(0.2 + nuovi.len() as f32 / t.frequenza as f32);
                    t.scrivi(&nuovi);
                }
            }
            // niente suono nuovo da un po' (telefono spento o lontano): silenzio, non l'ultima nota sentita
            if g.nuovo.elapsed() > Duration::from_millis(250) {
                uscita.push(Voce { g: g.a.giocatore, midi: None, liv: 0.0 });
                continue;
            }
            if monitor_attivo && !nuovi.is_empty() {
                if let Ok(mut p) = passaggio.lock() {
                    p.frequenza_ingresso = ing.frequenza as f32;
                    // più giocatori: le voci si sommano
                    let base = p.coda.len().saturating_sub(nuovi.len());
                    if uscita.is_empty() {
                        p.coda.extend(nuovi.iter().copied());
                    } else {
                        for (k, v) in nuovi.iter().enumerate() {
                            if let Some(x) = p.coda.get_mut(base + k) { *x += *v; } else { p.coda.push_back(*v); }
                        }
                    }
                }
            }
            let l = g.rilevatore.analizza(&g.campioni, soglia);
            let midi = g.filtro.aggiungi(l.midi, passati);
            uscita.push(Voce { g: g.a.giocatore, midi, liv: l.volume });
        }
        if let Some(a) = &app {
            let _ = a.emit("voce", &uscita);
            crate::tv::inoltra("voce", &uscita);
        }
    }
}

#[cfg(test)]
mod prove_registrazione {
    use super::*;

    #[test]
    fn volume_automatico() {
        let mut v = Volume::nuovo(true);
        // rumore di fondo basso, poi voce debole (0,03): il guadagno sale verso 8 ma non oltre
        for _ in 0..200 { v.aggiorna(0.0005); }
        let mut k = 1.0;
        // si canta con qualche respiro in mezzo
        for i in 0..2000 { k = v.aggiorna(if i % 40 < 37 { 0.03 } else { 0.0005 }); }
        assert!(k > 6.0 && k <= 8.0, "{k}");
        // voce normale (0,4): torna a 1
        for i in 0..3000 { k = v.aggiorna(if i % 40 < 37 { 0.4 } else { 0.0005 }); }
        assert!(k < 1.1, "{k}");
        // stanza rumorosa (0,01 senza voce): non alza il rumore
        let mut v = Volume::nuovo(true);
        for _ in 0..3000 { k = v.aggiorna(0.01); }
        assert!(k < 1.1, "{k}");
        // telefono: niente
        assert_eq!(Volume::nuovo(false).aggiorna(0.01), 1.0);
    }

    #[test]
    fn canale_con_la_voce() {
        let q = vec![VecDeque::from(vec![0.0f32; 10]), VecDeque::from(vec![0.5f32; 10])];
        assert_eq!(canale_migliore(&q, 0, 10), 1);
    }

    #[test]
    fn traccia_con_pezzi_e_silenzio() {
        let dir = std::env::temp_dir().join("sv-reg");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut t = Traccia::nuova(&dir, 0, 1000).unwrap();
        t.pezzi.push((0, 0.0));
        t.scrivi(&[0.5; 100]);
        // sono passati 0,3 s ma ho solo 100 campioni (0,1 s): riempie fino a 0,3 s meno il margine
        t.inizio_pezzo = Instant::now() - Duration::from_millis(300);
        t.riempi(0.0);
        assert!(t.nel_pezzo >= 299 && t.nel_pezzo <= 310, "{}", t.nel_pezzo);
        t.pezzi.push((t.scritti, 5000.0));
        let v = t.chiudi();
        let campioni = v["campioni"].as_u64().unwrap();
        let byte = std::fs::read(dir.join("voce-1.wav")).unwrap();
        assert_eq!(byte.len() as u64, 44 + campioni * 2);
        assert_eq!(u32::from_le_bytes([byte[40], byte[41], byte[42], byte[43]]) as u64, campioni * 2);
        assert_eq!(v["pezzi"][1][1].as_f64().unwrap(), 5000.0);
    }
}
