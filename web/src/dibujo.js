import { ALTO, ANCHO, RADIO_GLOBO, RADIO_META } from './sesion.js';
import globeroUrl from './arte/globero.png';
export { default as parque } from '../../recursos/parque.jpg?url';
export { globeroUrl };

const COLORES = {
  Rojo: ['#ffb6ab', '#e9384d', '#a5092f'],
  Azul: ['#a8d9ff', '#2471ef', '#163c99'],
  Amarillo: ['#fff3a3', '#facf34', '#a8720a'],
};
const CELEBRACION = ['#ffd061', '#e74c64', '#5dc4ff', '#63dc9c', '#fff6d7'];
const centro = (ctx, x, y, radio, color) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fill();
};

function pintarGlobo(ctx, globo, categoria, t, sostenido) {
  const { x, y, valor } = globo;
  const r = RADIO_GLOBO;
  const [luz, medio, sombra] = COLORES[valor] ?? COLORES.Azul;
  ctx.beginPath();
  ctx.moveTo(x, y + 53);
  ctx.bezierCurveTo(x - 13, y + 72, x + 14 * Math.cos(t / 420), y + 78, x - 3, y + 99);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffffdf';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + 43);
  ctx.lineTo(x - 8, y + 55);
  ctx.lineTo(x + 8, y + 55);
  ctx.closePath();
  ctx.fillStyle = sombra;
  ctx.fill();
  const brillo = ctx.createRadialGradient(x - 19, y - 24, 0, x + 4, y + 2, 65);
  brillo.addColorStop(0, luz);
  brillo.addColorStop(0.29, medio);
  brillo.addColorStop(1, sombra);
  ctx.fillStyle = brillo;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = sostenido ? 5 : 1.6;
  ctx.strokeStyle = sostenido ? '#fff6b4' : '#ffffffba';
  ctx.stroke();

  if (categoria === 'letras') {
    ctx.font = 'bold 51px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#17356b';
    ctx.strokeText(valor, x, y);
    ctx.fillStyle = '#fff';
    ctx.fillText(valor, x, y);
  } else if (categoria === 'formas') {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    if (valor === 'Círculo') ctx.arc(x, y, 19, 0, Math.PI * 2);
    if (valor === 'Cuadrado') ctx.rect(x - 18, y - 18, 36, 36);
    if (valor === 'Triángulo') {
      ctx.moveTo(x, y - 23);
      ctx.lineTo(x + 23, y + 18);
      ctx.lineTo(x - 23, y + 18);
      ctx.closePath();
    }
    ctx.fill();
  }
}

export class Escenario {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.globero = new Image();
    this.globero.src = globeroUrl;
    this.confeti = [];
    this.metaAnimada = -Infinity;
    this.reducirMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
  }

  celebrar({ x, y }, ahora) {
    this.metaAnimada = ahora;
    if (this.reducirMovimiento.matches) return;
    this.confeti = Array.from({ length: 54 }, (_, i) => ({
      x, y, dx: (Math.random() - 0.5) * 415, dy: -115 - Math.random() * 245,
      color: CELEBRACION[i % CELEBRACION.length], giro: Math.random() * 8,
    }));
  }

  pintar(sesion, cursores, ahora) {
    const ctx = this.ctx;
    const { x, y } = sesion.meta;
    ctx.clearRect(0, 0, ANCHO, ALTO);
    const anim = (ahora - this.metaAnimada) / 1000;
    const salto = !this.reducirMovimiento.matches && anim < 0.65 && anim >= 0 ? -Math.sin(anim / .65 * Math.PI) * 16 : 0;
    if (this.globero.complete && this.globero.naturalWidth) {
      ctx.drawImage(this.globero, x - 24, y - 38 + salto, 125, 174);
    }
    ctx.beginPath();
    ctx.arc(x, y, RADIO_META + (salto ? -salto * 0.3 : 0), 0, Math.PI * 2);
    ctx.fillStyle = '#071f43ba';
    ctx.fill();
    ctx.strokeStyle = sesion.sujeto ? '#ffe48b' : '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([10, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Entrega', x, y);
    for (const globo of sesion.visibles(ahora)) {
      if (globo !== sesion.sujeto?.globo) pintarGlobo(ctx, globo, sesion.config.categoria, ahora, false);
    }
    if (sesion.sujeto) pintarGlobo(ctx, sesion.sujeto.globo, sesion.config.categoria, ahora, true);
    if (anim >= 0 && anim < 1.25) {
      ctx.globalAlpha = Math.min(1, (1.25 - anim) * 4);
      for (const p of this.confeti) {
        ctx.save();
        ctx.translate(p.x + p.dx * anim, p.y + p.dy * anim + 243 * anim * anim);
        ctx.rotate(p.giro * anim);
        ctx.fillStyle = p.color;
        ctx.fillRect(-4, -3, 9, 6);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    for (const cursor of cursores) {
      centro(ctx, cursor.x, cursor.y, cursor.cerrada ? 14 : 12, '#081f37');
      centro(ctx, cursor.x, cursor.y, cursor.cerrada ? 9 : 7, cursor.cerrada ? '#60f5b5' : '#fff2a5');
    }
  }
}
