// Raccoglie il suono del microfono e lo porta a 24000 campioni al secondo (quanto basta per la voce).
class Raccogli extends AudioWorkletProcessor {
	constructor() {
		super();
		this.passo = sampleRate / 24000;
		this.pos = 0;
		this.prec = 0;
		this.out = new Float32Array(480);
		this.n = 0;
	}
	process(inputs) {
		const ch = inputs[0] && inputs[0][0];
		if (!ch) return true;
		// interpolazione lineare tra un campione e l'altro
		let pos = this.pos;
		for (let i = 0; i < ch.length; i++) {
			const cur = ch[i];
			while (pos <= i) {
				const t = pos - (i - 1);
				this.out[this.n++] = this.prec + (cur - this.prec) * t;
				if (this.n === this.out.length) { this.port.postMessage(this.out.slice(0)); this.n = 0; }
				pos += this.passo;
			}
			this.prec = cur;
		}
		this.pos = pos - ch.length;
		return true;
	}
}
registerProcessor('raccogli', Raccogli);
