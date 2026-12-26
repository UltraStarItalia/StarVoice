//! Riconoscimento della nota cantata.
//!
//! Metodo a "differenza normalizzata" (famiglia YIN): per ogni possibile periodo si misura
//! quanto il suono differisce da se stesso spostato di quel periodo; il primo minimo
//! abbastanza profondo indica il periodo della voce. Scritto da zero per UltraStar Italia.

/// Risultato di un'analisi.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Lettura {
    /// Volume efficace (0..1)
    pub volume: f32,
    /// Nota MIDI con decimali (69.0 = La4 440 Hz), oppure None se non c'è una voce chiara
    pub midi: Option<f32>,
}

pub struct Rilevatore {
    frequenza_campionamento: f32,
    diff: Vec<f32>,
    ridotti: Vec<f32>,
}

impl Rilevatore {
    pub fn new(frequenza_campionamento: f32) -> Self {
        Self { frequenza_campionamento, diff: Vec::new(), ridotti: Vec::new() }
    }

    /// Analizza un blocco di campioni (circa 40-50 ms). `soglia` è il volume minimo.
    /// Per andare veloce (anche con 4 microfoni) il suono viene prima ridotto a circa 16.000
    /// campioni al secondo: per la voce bastano e avanzano, e i calcoli sono 9 volte meno.
    pub fn analizza(&mut self, campioni: &[f32], soglia: f32) -> Lettura {
        let passo = ((self.frequenza_campionamento / 16000.0).round() as usize).max(1);
        if passo > 1 {
            let mut r = std::mem::take(&mut self.ridotti);
            r.clear();
            r.extend(campioni.chunks_exact(passo).map(|c| c.iter().sum::<f32>() / passo as f32));
            let sr = self.frequenza_campionamento;
            self.frequenza_campionamento = sr / passo as f32;
            let l = self.analizza_diretto(&r, soglia);
            self.frequenza_campionamento = sr;
            self.ridotti = r;
            return l;
        }
        self.analizza_diretto(campioni, soglia)
    }

    fn analizza_diretto(&mut self, campioni: &[f32], soglia: f32) -> Lettura {
        let n = campioni.len();
        if n < 128 {
            return Lettura { volume: 0.0, midi: None };
        }
        let media: f32 = campioni.iter().sum::<f32>() / n as f32;
        let energia: f32 = campioni.iter().map(|c| (c - media) * (c - media)).sum();
        let volume = (energia / n as f32).sqrt();
        if volume < soglia {
            return Lettura { volume, midi: None };
        }

        let sr = self.frequenza_campionamento;
        // voce umana: da circa 65 Hz (Do2) a 1100 Hz
        let periodo_min = (sr / 1100.0).floor() as usize;
        let periodo_max = ((sr / 65.0).floor() as usize).min(n / 2);
        if periodo_max <= periodo_min + 2 {
            return Lettura { volume, midi: None };
        }
        let finestra = n - periodo_max - 1;
        self.diff.clear();
        self.diff.resize(periodo_max + 2, 0.0);

        for l in 1..=periodo_max + 1 {
            let mut s = 0.0f32;
            for i in 0..finestra {
                let d = (campioni[i] - media) - (campioni[i + l] - media);
                s += d * d;
            }
            self.diff[l] = s;
        }
        // normalizzazione cumulativa
        self.diff[0] = 1.0;
        let mut somma = 0.0f32;
        for l in 1..=periodo_max + 1 {
            somma += self.diff[l];
            self.diff[l] = if somma > 0.0 { self.diff[l] * l as f32 / somma } else { 1.0 };
        }

        const SOGLIA_PROFONDITA: f32 = 0.18;
        let mut scelto: Option<usize> = None;
        let mut minimo = f32::MAX;
        let mut pos_minimo = periodo_min;
        let mut l = periodo_min;
        while l <= periodo_max {
            let v = self.diff[l];
            if v < SOGLIA_PROFONDITA {
                while l + 1 <= periodo_max && self.diff[l + 1] < self.diff[l] {
                    l += 1;
                }
                scelto = Some(l);
                break;
            }
            if v < minimo {
                minimo = v;
                pos_minimo = l;
            }
            l += 1;
        }
        // come UltraStar: se la voce è forte abbastanza, una nota la diamo comunque (la migliore trovata),
        // così le voci un po' soffiate o roche non fanno "buchi"
        if scelto.is_none() && minimo < 0.5 {
            scelto = Some(pos_minimo);
        }
        let Some(p) = scelto else { return Lettura { volume, midi: None } };

        // affinamento con una parabola sui tre punti vicini
        let a = self.diff[p - 1];
        let b = self.diff[p];
        let c = self.diff[p + 1];
        let den = a + c - 2.0 * b;
        let spost = if den.abs() > 1e-9 { (a - c) / (2.0 * den) } else { 0.0 };
        let freq = sr / (p as f32 + spost.clamp(-1.0, 1.0));
        if !(60.0..=1200.0).contains(&freq) {
            return Lettura { volume, midi: None };
        }
        Lettura { volume, midi: Some(69.0 + 12.0 * (freq / 440.0).log2()) }
    }
}

/// Filtro contro le letture isolate sbagliate: mediana delle ultime 5 e tenuta breve nei buchi.
pub struct Filtro {
    storia: Vec<f32>,
    ultima: Option<f32>,
    ms_senza_voce: f32,
}

impl Default for Filtro {
    fn default() -> Self {
        Self { storia: Vec::with_capacity(5), ultima: None, ms_senza_voce: 1e9 }
    }
}

impl Filtro {
    pub fn aggiungi(&mut self, midi: Option<f32>, ms_passati: f32) -> Option<f32> {
        match midi {
            Some(m) => {
                self.storia.push(m);
                if self.storia.len() > 5 {
                    self.storia.remove(0);
                }
                self.ms_senza_voce = 0.0;
            }
            None => {
                self.ms_senza_voce += ms_passati;
                if self.ms_senza_voce > 200.0 {
                    self.storia.clear();
                    self.ultima = None;
                }
            }
        }
        if self.storia.is_empty() {
            return None;
        }
        let mut ord = self.storia.clone();
        ord.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let m = ord[ord.len() / 2];
        self.ultima = Some(m);
        Some(m)
    }
}

#[cfg(test)]
mod test {
    use super::*;

    fn sinusoide(freq: f32, sr: f32, n: usize, ampiezza: f32) -> Vec<f32> {
        (0..n).map(|i| ampiezza * (2.0 * std::f32::consts::PI * freq * i as f32 / sr).sin()).collect()
    }

    fn voce(freq: f32, sr: f32, n: usize) -> Vec<f32> {
        // fondamentale + armoniche, come una voce
        (0..n)
            .map(|i| {
                let t = i as f32 / sr;
                let w = 2.0 * std::f32::consts::PI * freq * t;
                0.5 * w.sin() + 0.3 * (2.0 * w).sin() + 0.15 * (3.0 * w).sin()
            })
            .collect()
    }

    #[test]
    fn riconosce_il_la_440() {
        let mut r = Rilevatore::new(48000.0);
        let l = r.analizza(&sinusoide(440.0, 48000.0, 2048, 0.3), 0.01);
        let m = l.midi.expect("nota");
        assert!((m - 69.0).abs() < 0.1, "{m}");
    }

    #[test]
    fn riconosce_note_basse_e_alte_con_armoniche() {
        let mut r = Rilevatore::new(44100.0);
        for (f, atteso) in [(98.0, 43.0), (196.0, 55.0), (261.63, 60.0), (523.25, 72.0), (880.0, 81.0)] {
            let l = r.analizza(&voce(f, 44100.0, 2048), 0.01);
            let m = l.midi.expect("nota");
            assert!((m - atteso).abs() < 0.3, "f={f} m={m}");
        }
    }

    #[test]
    fn voce_con_fruscio_quasi_sempre_riconosciuta() {
        // voce "soffiata": nota + rumore forte. Deve essere riconosciuta quasi sempre (niente buchi)
        let sr = 48000.0;
        let mut r = Rilevatore::new(sr);
        let mut seme: u32 = 12345;
        let mut prese = 0;
        for k in 0..60 {
            let f = 150.0 + k as f32 * 8.0;
            let v: Vec<f32> = voce(f, sr, 2048).into_iter().map(|x| {
                seme = seme.wrapping_mul(1103515245).wrapping_add(12345);
                x + ((seme >> 9) as f32 / 4194304.0 - 1.0) * 0.25
            }).collect();
            if let Some(m) = r.analizza(&v, 0.01).midi {
                let atteso = 69.0 + 12.0 * (f / 440.0).log2();
                let d = ((m - atteso) % 12.0 + 18.0) % 12.0 - 6.0; // l'ottava non conta per il punteggio
                if d.abs() < 0.6 { prese += 1; }
            }
        }
        assert!(prese >= 55, "prese {prese} su 60");
    }

    #[test]
    fn veloce_anche_con_quattro_microfoni() {
        let mut r = Rilevatore::new(48000.0);
        let v = voce(220.0, 48000.0, 2048);
        let t = std::time::Instant::now();
        for _ in 0..240 { r.analizza(&v, 0.01); } // 4 microfoni per 1 secondo (60 letture al secondo)
        let ms = t.elapsed().as_millis();
        println!("240 analisi in {ms} ms");
        assert!(ms < 1000, "troppo lento: {ms} ms");
    }

    #[test]
    fn ignora_il_silenzio() {
        let mut r = Rilevatore::new(48000.0);
        let l = r.analizza(&sinusoide(440.0, 48000.0, 2048, 0.001), 0.01);
        assert!(l.midi.is_none());
    }

    #[test]
    fn filtro_scarta_una_lettura_sbagliata() {
        let mut f = Filtro::default();
        for _ in 0..4 {
            f.aggiungi(Some(60.0), 16.0);
        }
        let m = f.aggiungi(Some(72.0), 16.0).unwrap();
        assert!((m - 60.0).abs() < 0.01);
    }
}
