//! Analisi di un file audio intero (per l'editor): volume e nota cantata ogni 10 ms.
//! Decodifica con symphonia (mp3, ogg, flac, wav, m4a) e usa lo stesso riconoscimento della voce del gioco.

use crate::intonazione::Rilevatore;
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

#[derive(serde::Serialize)]
pub struct Analisi {
    /// millisecondi tra una misura e l'altra
    pub passo_ms: u32,
    /// nota × 10 (es. 693 = La4), -1 se non c'è voce intonata
    pub note: Vec<i16>,
    /// volume 0..255
    pub volume: Vec<u8>,
    pub durata_ms: u32,
}

/// Legge tutto il file e lo riduce a un solo canale.
pub fn decodifica(percorso: &Path) -> Result<(Vec<f32>, u32), String> {
    let file = std::fs::File::open(percorso).map_err(|e| e.to_string())?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(est) = percorso.extension().and_then(|e| e.to_str()) { hint.with_extension(est); }
    let probe = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .map_err(|e| format!("formato audio non riconosciuto: {}", e))?;
    let mut formato = probe.format;
    let traccia = formato.default_track().ok_or("nessuna traccia audio")?;
    let id = traccia.id;
    let mut dec = symphonia::default::get_codecs().make(&traccia.codec_params, &DecoderOptions::default()).map_err(|e| e.to_string())?;
    let mut sr = traccia.codec_params.sample_rate.unwrap_or(44100);
    let mut mono: Vec<f32> = Vec::new();
    let mut buf: Option<SampleBuffer<f32>> = None;
    loop {
        let pacchetto = match formato.next_packet() { Ok(p) => p, Err(_) => break };
        if pacchetto.track_id() != id { continue; }
        let audio = match dec.decode(&pacchetto) { Ok(a) => a, Err(symphonia::core::errors::Error::DecodeError(_)) => continue, Err(_) => break };
        let spec = *audio.spec();
        sr = spec.rate;
        let canali = spec.channels.count().max(1);
        if buf.as_ref().map(|b| b.capacity() < audio.capacity() * canali).unwrap_or(true) {
            buf = Some(SampleBuffer::<f32>::new(audio.capacity() as u64, spec));
        }
        let b = buf.as_mut().unwrap();
        b.copy_interleaved_ref(audio);
        for f in b.samples().chunks_exact(canali) { mono.push(f.iter().sum::<f32>() / canali as f32); }
    }
    if mono.is_empty() { return Err("il file audio sembra vuoto".into()); }
    Ok((mono, sr))
}

pub fn analizza(percorso: &Path) -> Result<Analisi, String> {
    let (x, sr) = decodifica(percorso)?;
    let finestra = if sr > 32000 { 2048 } else { 1024 };
    let passo = (sr as usize) / 100; // 10 ms
    let mut r = Rilevatore::new(sr as f32);
    let n = if x.len() > finestra { (x.len() - finestra) / passo + 1 } else { 0 };
    let mut note = Vec::with_capacity(n);
    let mut volume = Vec::with_capacity(n);
    let mut massimo = 1e-6f32;
    let mut vol_f = Vec::with_capacity(n);
    for k in 0..n {
        let blocco = &x[k * passo..k * passo + finestra];
        let l = r.analizza(blocco, 0.004);
        note.push(l.midi.map(|m| (m * 10.0).round() as i16).unwrap_or(-1));
        vol_f.push(l.volume);
        if l.volume > massimo { massimo = l.volume; }
    }
    for v in vol_f { volume.push(((v / massimo).sqrt() * 255.0).min(255.0) as u8); }
    Ok(Analisi { passo_ms: 10, note, volume, durata_ms: (x.len() as u64 * 1000 / sr as u64) as u32 })
}

#[cfg(test)]
mod test {
    use super::*;

    fn scrivi_wav(p: &Path, sr: u32, campioni: &[f32]) {
        let mut v: Vec<u8> = Vec::new();
        let dati = campioni.len() as u32 * 2;
        v.extend(b"RIFF"); v.extend((36 + dati).to_le_bytes()); v.extend(b"WAVEfmt ");
        v.extend(16u32.to_le_bytes()); v.extend(1u16.to_le_bytes()); v.extend(1u16.to_le_bytes());
        v.extend(sr.to_le_bytes()); v.extend((sr * 2).to_le_bytes()); v.extend(2u16.to_le_bytes()); v.extend(16u16.to_le_bytes());
        v.extend(b"data"); v.extend(dati.to_le_bytes());
        for c in campioni { v.extend(((c * 32767.0) as i16).to_le_bytes()); }
        std::fs::write(p, v).unwrap();
    }

    #[test]
    fn analizza_un_file_con_due_note() {
        let sr = 44100u32;
        let mut x = Vec::new();
        for (f, sec) in [(220.0f32, 1.0f32), (0.0, 0.5), (330.0, 1.0)] {
            for i in 0..(sr as f32 * sec) as usize {
                let w = 2.0 * std::f32::consts::PI * f * i as f32 / sr as f32;
                x.push(if f > 0.0 { 0.4 * w.sin() + 0.2 * (2.0 * w).sin() } else { 0.0 });
            }
        }
        let p = std::env::temp_dir().join("starvoice_prova_analisi.wav");
        scrivi_wav(&p, sr, &x);
        let a = analizza(&p).unwrap();
        assert!((a.durata_ms as i32 - 2500).abs() < 30, "durata {}", a.durata_ms);
        let a_50 = a.note[50]; // 0,5 s: La3 = 57
        let a_200 = a.note[200]; // 2,0 s: Mi4 = 64
        assert!((a_50 - 570).abs() <= 3, "{a_50}");
        assert!((a_200 - 640).abs() <= 3, "{a_200}");
        assert_eq!(a.note[125], -1); // 1,25 s: silenzio
        let o = onda(&p, 250).unwrap();
        assert_eq!(o.punti.len(), 250);
        assert!(o.punti[125] < 10, "silenzio {}", o.punti[125]);
        assert!(o.punti[50] > 200, "canto {}", o.punti[50]);
    }
}

/// Forma d'onda della canzone per la barra di avanzamento: `punti` valori 0-255
/// (volume di ogni pezzetto), così si vede dove ci sono silenzi, strofe e ritornelli.
#[derive(serde::Serialize)]
pub struct Onda {
    pub durata_ms: u32,
    pub punti: Vec<u8>,
}

pub fn onda(percorso: &Path, punti: usize) -> Result<Onda, String> {
    let (x, sr) = decodifica(percorso)?;
    let punti = punti.clamp(50, 4000);
    let passo = (x.len() as f64 / punti as f64).max(1.0);
    let mut rms: Vec<f32> = Vec::with_capacity(punti);
    for i in 0..punti {
        let a = (i as f64 * passo) as usize;
        let b = (((i + 1) as f64 * passo) as usize).min(x.len());
        if a >= b { rms.push(0.0); continue; }
        /* non serve leggere ogni campione: uno su 4 basta per il volume */
        let mut s = 0.0f64; let mut n = 0usize;
        let mut k = a;
        while k < b { let v = x[k] as f64; s += v * v; n += 1; k += 4; }
        rms.push(((s / n.max(1) as f64).sqrt()) as f32);
    }
    /* il punto più forte (escluso qualche picco isolato) vale 255 */
    let mut ord = rms.clone();
    ord.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let max = ord[((ord.len() as f32 * 0.98) as usize).min(ord.len() - 1)].max(1e-6);
    let punti_u8 = rms.iter().map(|v| ((v / max).min(1.0).sqrt() * 255.0) as u8).collect();
    Ok(Onda { durata_ms: (x.len() as f64 / sr as f64 * 1000.0) as u32, punti: punti_u8 })
}
