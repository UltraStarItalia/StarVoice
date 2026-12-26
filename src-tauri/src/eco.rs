//! Riverbero semplice per "sentirsi in cuffia": 4 filtri a pettine in parallelo e 2 passa-tutto
//! in serie (schema classico tipo Schroeder/Freeverb, di pubblico dominio).

struct Pettine {
    buf: Vec<f32>,
    pos: usize,
    filtro: f32,
}

impl Pettine {
    fn new(n: usize) -> Self {
        Self { buf: vec![0.0; n.max(1)], pos: 0, filtro: 0.0 }
    }
    fn elabora(&mut self, x: f32, ritorno: f32, smorzamento: f32) -> f32 {
        let y = self.buf[self.pos];
        self.filtro = y * (1.0 - smorzamento) + self.filtro * smorzamento;
        self.buf[self.pos] = x + self.filtro * ritorno;
        self.pos = (self.pos + 1) % self.buf.len();
        y
    }
}

struct PassaTutto {
    buf: Vec<f32>,
    pos: usize,
}

impl PassaTutto {
    fn new(n: usize) -> Self {
        Self { buf: vec![0.0; n.max(1)], pos: 0 }
    }
    fn elabora(&mut self, x: f32) -> f32 {
        let b = self.buf[self.pos];
        let y = -x + b;
        self.buf[self.pos] = x + b * 0.5;
        self.pos = (self.pos + 1) % self.buf.len();
        y
    }
}

pub struct Riverbero {
    pettini: Vec<Pettine>,
    passa: Vec<PassaTutto>,
}

impl Riverbero {
    pub fn new(frequenza: f32) -> Self {
        let k = frequenza / 44100.0;
        let scala = |n: f32| (n * k) as usize;
        Self {
            pettini: [1116.0, 1188.0, 1277.0, 1356.0].iter().map(|n| Pettine::new(scala(*n))).collect(),
            passa: [556.0, 441.0].iter().map(|n| PassaTutto::new(scala(*n))).collect(),
        }
    }

    /// Restituisce solo la parte "eco" (da sommare al suono originale).
    pub fn elabora(&mut self, x: f32) -> f32 {
        let ingresso = x * 0.25;
        let mut s = 0.0;
        for p in self.pettini.iter_mut() {
            s += p.elabora(ingresso, 0.82, 0.25);
        }
        for a in self.passa.iter_mut() {
            s = a.elabora(s);
        }
        s
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn la_coda_dell_eco_si_spegne() {
        let mut r = Riverbero::new(48000.0);
        let mut picco_dopo = 0.0f32;
        r.elabora(1.0);
        for i in 0..48000 * 3 {
            let y = r.elabora(0.0);
            if i > 48000 * 2 {
                picco_dopo = picco_dopo.max(y.abs());
            }
        }
        assert!(picco_dopo < 0.01, "{picco_dopo}");
    }
}
