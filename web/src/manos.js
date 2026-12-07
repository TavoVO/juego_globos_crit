import { ALTO, ANCHO } from './sesion.js';

export const GESTOS = {
  indice: ['Pinza con índice', 'Abre el pulgar y el índice. Apunta con el índice y junta ambas yemas.'],
  medio: ['Pinza con dedo medio', 'Separa el pulgar del dedo medio. Apunta con el dedo medio y júntalo con el pulgar.'],
  anular: ['Pinza con anular', 'Separa el pulgar del anular. Apunta con el anular y júntalo con el pulgar.'],
  menique: ['Pinza con meñique', 'Separa el pulgar del meñique. Apunta con el meñique y júntalo con el pulgar.'],
  mano: ['Abrir y cerrar la mano', 'Abre la mano y apunta con la palma. Cierra la mano para agarrar el globo.'],
};
const YEMAS = { indice: 8, medio: 12, anular: 16, menique: 20 };
const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const puntoMedio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const limitar = (v, max) => Math.max(0, Math.min(v, max));

function angulo(a, centro, b) {
  const u = [a.x - centro.x, a.y - centro.y, a.z - centro.z];
  const v = [b.x - centro.x, b.y - centro.y, b.z - centro.z];
  const magnitud = Math.hypot(...u) * Math.hypot(...v);
  return magnitud ? (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / magnitud : 0;
}

export function reconocerMano(puntos, gesto, anterior = false, relacionCamara = ANCHO / ALTO) {
  if (puntos.length !== 21) return null;
  const pantalla = puntos.map(p => ({ x: limitar((1 - p.x) * ANCHO, ANCHO),
    y: limitar(p.y * ALTO, ALTO) }));
  const fisicos = puntos.map(p => ({ x: p.x * relacionCamara, y: p.y, z: (p.z ?? 0) * relacionCamara }));
  if (gesto === 'mano') {
    const dedos = [5, 9, 13, 17].map(base => angulo(fisicos[base], fisicos[base + 1], fisicos[base + 3]));
    const cerrada = dedos.filter(dedo => dedo > -0.55).length >= 3 ? true
      : dedos.filter(dedo => dedo < -0.82).length >= 3 ? false : anterior;
    return { ...puntoMedio(pantalla[5], pantalla[17]), cerrada };
  }
  const yema = YEMAS[gesto];
  if (yema === undefined) return null;
  const escala = Math.max(distancia(fisicos[0], fisicos[9]), distancia(fisicos[5], fisicos[17]), 0.001);
  const separacion = distancia(fisicos[4], fisicos[yema]);
  const cerrada = separacion / escala < (anterior ? 0.55 : 0.39);
  const apunta = pantalla[yema];
  return { ...(cerrada ? puntoMedio(pantalla[4], apunta) : apunta), apunta, cerrada };
}

export async function cargarDetector() {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const url = nombre => new URL(`vision/${nombre}`, document.baseURI).href;
  const vision = await FilesetResolver.forVisionTasks(url('wasm'));
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: url('hand_landmarker.task') },
    runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.48,
    minHandPresenceConfidence: 0.48, minTrackingConfidence: 0.45,
  });
}

export class Camara {
  constructor(video) {
    this.video = video;
    this.estados = new Map();
    this.cursores = [];
    this.ultimoVideo = -1;
    this.ultimaDeteccion = -Infinity;
  }

  async activar() {
    if (this.video.srcObject) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Abre el juego en localhost o en una página HTTPS para usar la cámara.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
    });
    this.video.srcObject = stream;
    try {
      await this.video.play();
      this.detector ??= await cargarDetector();
    } catch (error) {
      this.detener();
      throw error;
    }
  }

  detectar(ahora, gesto) {
    if (!this.detector || this.video.readyState < 2 || !this.video.srcObject) return [];
    if (ahora - this.ultimaDeteccion < 41 || this.ultimoVideo === this.video.currentTime) {
      return ahora - this.ultimaDeteccion < 180 ? this.cursores : [];
    }
    this.ultimoVideo = this.video.currentTime;
    this.ultimaDeteccion = ahora;
    const resultado = this.detector.detectForVideo(this.video, ahora);
    const nuevos = new Map();
    const aspecto = this.video.videoWidth / this.video.videoHeight;
    this.cursores = resultado.landmarks.flatMap((puntos, indice) => {
      let id = resultado.handedness[indice]?.[0]?.categoryName ?? String(indice);
      if (nuevos.has(id)) id += '-' + indice;
      const anterior = this.estados.get(id);
      const cursor = reconocerMano(puntos, gesto, anterior?.cerrada, aspecto);
      if (!cursor) return [];
      if (anterior && anterior.cerrada === cursor.cerrada) {
        cursor.x = anterior.x * 0.26 + cursor.x * 0.74;
        cursor.y = anterior.y * 0.26 + cursor.y * 0.74;
      }
      nuevos.set(id, cursor);
      return [{ ...cursor, id }];
    });
    this.estados = nuevos;
    return this.cursores;
  }

  detener() {
    this.video.srcObject?.getTracks().forEach(track => track.stop());
    this.video.srcObject = null;
    this.ultimoVideo = -1;
    this.ultimaDeteccion = -Infinity;
    this.estados.clear();
    this.cursores = [];
  }
}
