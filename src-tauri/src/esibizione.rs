//! Riascolto dell'esibizione: la voce registrata durante il canto viene unita alla musica
//! e salvata come file WAV nella cartella Musica › StarVoice.

use serde::Deserialize;
use std::io::Write;
use std::path::{Path, PathBuf};
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

#[derive(Debug, Deserialize)]
pub struct TracciaVoce {
    pub file: String,
    pub freq: u32,
    /// (campione da cui parte il pezzo, punto della musica in ms)
    pub pezzi: Vec<(u64, f64)>,
    /// ritardo in più di questo microfono (i telefoni arrivano un po' dopo), in ms
    #[serde(default)]
    pub rit: f64,
}

#[derive(Debug, Deserialize)]
pub struct Richiesta {
    /// file della musica (vuoto se la musica arrivava da YouTube: si salva solo la voce)
    pub musica: Option<String>,
    pub tracce: Vec<TracciaVoce>,
    /// ritardo del microfono in ms: la voce va anticipata di tanto
    pub ritardo: f64,
    /// da 0 a 1
    pub vol_musica: f32,
    pub vol_voce: f32,
    /// nome del file, senza estensione
    pub nome: String,
    pub cartella: String,
}

/// Musica in due canali (sinistro, destro alternati) e frequenza.
fn decodifica_stereo(percorso: &Path) -> Result<(Vec<f32>, u32), String> {
    let file = std::fs::File::open(percorso).map_err(|e| e.to_string())?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(est) = percorso.extension().and_then(|e| e.to_str()) { hint.with_extension(est); }
    let probe = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .map_err(|e| format!("formato audio non riconosciuto: {e}"))?;
    let mut formato = probe.format;
    let traccia = formato.default_track().ok_or("nessuna traccia audio")?;
    let id = traccia.id;
    let mut dec = symphonia::default::get_codecs().make(&traccia.codec_params, &DecoderOptions::default()).map_err(|e| e.to_string())?;
    let mut sr = traccia.codec_params.sample_rate.unwrap_or(44100);
    let mut out: Vec<f32> = Vec::new();
    let mut buf: Option<SampleBuffer<f32>> = None;
    while let Ok(pacchetto) = formato.next_packet() {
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
        for f in b.samples().chunks_exact(canali) {
            out.push(f[0]);
            out.push(if canali > 1 { f[1] } else { f[0] });
        }
    }
    if out.is_empty() { return Err("il file audio sembra vuoto".into()); }
    Ok((out, sr))
}

/// Legge un WAV a 16 bit scritto da StarVoice (un canale).
fn leggi_voce(percorso: &Path) -> Result<Vec<f32>, String> {
    let byte = std::fs::read(percorso).map_err(|e| e.to_string())?;
    if byte.len() < 44 || &byte[0..4] != b"RIFF" { return Err("file della voce non valido".into()); }
    Ok(byte[44..].chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]]) as f32 / 32768.0).collect())
}

/// Nome di file sicuro su Windows.
pub fn nome_pulito(n: &str) -> String {
    let s: String = n.chars().map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { ' ' } else { c }).collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let s = s.trim_matches('.').trim().to_string();
    if s.is_empty() { "Esibizione".into() } else { s.chars().take(120).collect() }
}

/// Mescola voce e musica e scrive il file. Restituisce il percorso del file salvato.
pub fn salva(r: Richiesta) -> Result<PathBuf, String> {
    let (mut mix, sr) = match r.musica.as_deref().filter(|m| !m.is_empty()) {
        Some(m) => {
            let (mut v, sr) = decodifica_stereo(Path::new(m))?;
            for x in v.iter_mut() { *x *= r.vol_musica; }
            (v, sr)
        }
        None => (Vec::new(), 44100),
    };
    for t in &r.tracce {
        let voce = leggi_voce(Path::new(&t.file))?;
        if voce.is_empty() || t.freq == 0 { continue; }
        for (k, (da, ms)) in t.pezzi.iter().enumerate() {
            let a = t.pezzi.get(k + 1).map(|p| p.0).unwrap_or(voce.len() as u64).min(voce.len() as u64);
            if a <= *da { continue; }
            let pezzo = &voce[*da as usize..a as usize];
            // dove cade il pezzo nella musica (anticipato del ritardo del microfono)
            let inizio = ((ms - r.ritardo - t.rit) / 1000.0 * sr as f64).round() as i64;
            let passo = t.freq as f64 / sr as f64;
            let lung = (pezzo.len() as f64 / passo) as i64;
            for i in 0..lung {
                let pos = inizio + i;
                if pos < 0 { continue; }
                // ricampiono con interpolazione lineare
                let x = i as f64 * passo;
                let j = x as usize;
                let f = (x - j as f64) as f32;
                let v = pezzo[j] * (1.0 - f) + pezzo.get(j + 1).copied().unwrap_or(pezzo[j]) * f;
                let idx = pos as usize * 2;
                if idx + 1 >= mix.len() { mix.resize(idx + 2, 0.0); }
                mix[idx] += v * r.vol_voce;
                mix[idx + 1] += v * r.vol_voce;
            }
        }
    }
    if mix.is_empty() { return Err("Non c'è niente da salvare: la voce non è stata registrata.".into()); }
    // niente distorsione: se si va oltre il massimo abbasso tutto
    let picco = mix.iter().fold(0f32, |m, x| m.max(x.abs()));
    let k = if picco > 0.98 { 0.98 / picco } else { 1.0 };
    let cartella = PathBuf::from(&r.cartella);
    std::fs::create_dir_all(&cartella).map_err(|e| e.to_string())?;
    let base = nome_pulito(&r.nome);
    let mut percorso = cartella.join(format!("{base}.wav"));
    let mut n = 2;
    while percorso.exists() { percorso = cartella.join(format!("{base} ({n}).wav")); n += 1; }
    let mut f = std::io::BufWriter::new(std::fs::File::create(&percorso).map_err(|e| e.to_string())?);
    f.write_all(&crate::microfoni::intestazione_wav(sr, 2, (mix.len() * 2) as u32)).map_err(|e| e.to_string())?;
    for x in mix { f.write_all(&(((x * k).clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes()).map_err(|e| e.to_string())?; }
    f.flush().map_err(|e| e.to_string())?;
    Ok(percorso)
}

#[cfg(test)]
mod prove {
    use super::*;

    fn scrivi_wav(p: &Path, sr: u32, canali: u16, v: &[f32]) {
        let mut f = std::fs::File::create(p).unwrap();
        f.write_all(&crate::microfoni::intestazione_wav(sr, canali, (v.len() * 2) as u32)).unwrap();
        for x in v { f.write_all(&((x * 32767.0) as i16).to_le_bytes()).unwrap(); }
    }

    #[test]
    fn voce_messa_al_punto_giusto() {
        let dir = std::env::temp_dir().join("sv-esibizione");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        // musica: 2 s di silenzio a 44100, stereo
        let musica = dir.join("m.wav");
        scrivi_wav(&musica, 44100, 2, &vec![0.0; 44100 * 2 * 2]);
        // voce a 24000: due pezzi da 0,1 s di valore 0,5; il primo a 500 ms, il secondo (dopo una pausa) a 1500 ms
        let voce = dir.join("v.wav");
        scrivi_wav(&voce, 24000, 1, &vec![0.5; 4800]);
        let r = Richiesta {
            musica: Some(musica.to_string_lossy().into()),
            tracce: vec![TracciaVoce { file: voce.to_string_lossy().into(), freq: 24000, pezzi: vec![(0, 500.0), (2400, 1500.0)], rit: 0.0 }],
            ritardo: 100.0, vol_musica: 1.0, vol_voce: 1.0, nome: "Prova: a/b".into(), cartella: dir.to_string_lossy().into(),
        };
        let p = salva(r).unwrap();
        assert!(p.file_name().unwrap().to_string_lossy().starts_with("Prova a b"));
        let byte = std::fs::read(&p).unwrap();
        let v: Vec<f32> = byte[44..].chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]]) as f32 / 32768.0).collect();
        let a = |ms: f64| v[((ms / 1000.0 * 44100.0) as usize) * 2];
        // anticipata di 100 ms: suona da 400 a 500 ms e da 1400 a 1500 ms
        assert!(a(390.0).abs() < 0.01);
        assert!((a(450.0) - 0.5).abs() < 0.02);
        assert!(a(520.0).abs() < 0.01);
        assert!((a(1450.0) - 0.5).abs() < 0.02);
        assert!(a(1550.0).abs() < 0.01);
    }
}
