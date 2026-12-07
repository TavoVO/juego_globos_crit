export class AudioJuego {
  constructor() {
    this.config = { voz: true, volumen: 0.2, silencio: false };
    this.nodos = [];
    this.generacion = 0;
  }

  configurar(config) {
    this.config = config;
    if (this.master) this.master.gain.setTargetAtTime(config.silencio ? 0 : config.volumen, this.ctx.currentTime, 0.12);
    if (config.silencio || !config.voz) window.speechSynthesis?.cancel();
  }

  vozDisponible() {
    return window.speechSynthesis?.getVoices().filter(voz => voz.localService && /^es([-_]|$)/i.test(voz.lang))
      .sort((a, b) => Number(b.lang === 'es-MX') - Number(a.lang === 'es-MX'))[0];
  }

  hablar(...frases) {
    const voz = this.vozDisponible();
    if (!voz || !this.config.voz || this.config.silencio) return;
    window.speechSynthesis.cancel();
    for (const frase of frases) {
      const texto = new SpeechSynthesisUtterance(frase);
      texto.voice = voz;
      texto.lang = voz.lang;
      texto.rate = 0.88;
      window.speechSynthesis.speak(texto);
    }
  }

  async habilitar() {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!Contexto) return;
    this.ctx ??= new Contexto();
    await this.ctx.resume();
  }

  async iniciarAmbiente() {
    if (this.nodos.length) return;
    const generacion = this.generacion;
    await this.habilitar();
    if (!this.ctx || this.nodos.length || generacion !== this.generacion) return;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);
    for (const [frecuencia, intensidad] of [[130.81, 0.075], [196, 0.03]]) {
      const tono = this.ctx.createOscillator();
      const nivel = this.ctx.createGain();
      tono.type = 'sine';
      tono.frequency.value = frecuencia;
      nivel.gain.value = intensidad;
      tono.connect(nivel).connect(this.master);
      tono.start();
      this.nodos.push(tono);
    }
    this.configurar(this.config);
  }

  silenciarVoz() {
    window.speechSynthesis?.cancel();
  }

  detener() {
    this.generacion++;
    this.silenciarVoz();
    for (const tono of this.nodos) tono.stop();
    this.nodos = [];
    this.master?.disconnect();
    this.master = null;
  }
}
