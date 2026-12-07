export const CATEGORIAS = {
  colores: ['Rojo', 'Azul', 'Amarillo'],
  formas: ['Círculo', 'Cuadrado', 'Triángulo'],
  letras: ['A', 'B', 'C'],
};
export const VELOCIDADES = [0.43, 0.68, 1, 1.35, 1.7];
export const POSICIONES = {
  'superior-izquierda': [170, 150], 'superior-centro': [500, 150], 'superior-derecha': [830, 150],
  'media-izquierda': [170, 281], 'media-centro': [500, 281], 'media-derecha': [830, 281],
  'inferior-izquierda': [170, 416], 'inferior-centro': [500, 416], 'inferior-derecha': [830, 416],
};
export const ANCHO = 1000;
export const ALTO = 562;
export const RADIO_GLOBO = 45;
export const RADIO_META = 61;
const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const porcentaje = (valor, total) => total > 0 ? Math.min(100, 100 * valor / total) : null;

export class Sesion {
  constructor(config, paciente, azar = Math.random) {
    this.config = config;
    this.paciente = paciente;
    this.azar = azar;
    const [x, y] = POSICIONES[config.posicion];
    this.meta = { x, y };
    this.opciones = CATEGORIAS[config.categoria].slice(0, config.cantidad);
    this.globos = this.opciones.map((valor, i) => ({
      valor, x: 230 + i * 260 + (3 - this.opciones.length) * 130, y: 350 + i * 53,
      fase: azar() * 2 * Math.PI, listoEn: 0,
    }));
    this.estado = 'lista';
    this.intentos = [];
    this.puntos = this.aciertos = this.errores = this.racha = 0;
    this.sujeto = null;
    this.manos = new Map();
    this.ultimo = 0;
  }

  comenzar(ahora, fecha = new Date().toISOString()) {
    if (this.estado !== 'lista') return;
    this.estado = 'jugando';
    this.fecha = fecha;
    this.inicio = ahora;
    this.pedidoEn = 0;
    this.elegirObjetivo();
    for (const globo of this.globos) {
      if (distancia(globo, this.meta) < RADIO_GLOBO + RADIO_META) {
        globo.y = this.meta.y <= ALTO / 2 ? ALTO - 105 : 160;
      }
    }
  }

  transcurrido(ahora) {
    if (this.estado === 'fin') return this.duracionMs;
    if (this.estado === 'lista') return 0;
    return Math.max(0, (this.estado === 'pausa' ? this.pausaEn : ahora) - this.inicio);
  }

  pausar(ahora) {
    if (this.estado !== 'jugando') return;
    this.estado = 'pausa';
    this.pausaEn = ahora;
    this.soltar();
    this.manos.clear();
  }

  continuar(ahora) {
    if (this.estado !== 'pausa') return;
    this.inicio += ahora - this.pausaEn;
    this.estado = 'jugando';
  }

  elegirObjetivo() {
    const otros = this.opciones.filter(valor => valor !== this.objetivo);
    const valores = otros.length ? otros : this.opciones;
    this.objetivo = valores[Math.floor(this.azar() * valores.length)];
  }

  progreso(ahora) {
    const porTiempo = this.config.objetivo === 'tiempo';
    return porcentaje(porTiempo ? this.transcurrido(ahora) : this.aciertos,
      porTiempo ? this.config.duracionMs : this.config.metaAciertos);
  }

  actualizar(ahora) {
    if (this.estado !== 'jugando') return;
    const activo = this.transcurrido(ahora);
    if (this.config.objetivo === 'tiempo' && activo >= this.config.duracionMs) {
      this.terminar(ahora, 'tiempo');
      return;
    }
    const delta = Math.min(0.1, (activo - this.ultimo) / 1000);
    this.ultimo = activo;
    for (const globo of this.globos) {
      if (globo === this.sujeto?.globo || globo.listoEn > activo) continue;
      globo.y -= delta * 91 * VELOCIDADES[this.config.velocidad];
      globo.x += Math.sin(activo / 850 + globo.fase) * 34 * delta;
      if (globo.y < -RADIO_GLOBO) this.reaparecer(globo, activo);
    }
  }

  reaparecer(globo, activo) {
    const desplazamiento = globo.x < 150 || globo.x > 850 ? 0 : this.azar() * 70 - 35;
    globo.x = Math.max(110, Math.min(890, globo.x + desplazamiento));
    globo.y = ALTO - 35;
    globo.listoEn = activo + 400 / VELOCIDADES[this.config.velocidad];
  }

  visibles(ahora) {
    const activo = this.transcurrido(ahora);
    return this.globos.filter(globo => globo.listoEn <= activo);
  }

  soltar() {
    this.sujeto = null;
  }

  mover(cursores, ahora) {
    if (this.estado !== 'jugando') return null;
    const activo = this.transcurrido(ahora);
    const actuales = new Map(cursores.map(cursor => [cursor.id, cursor]));
    if (this.sujeto) {
      const cursor = actuales.get(this.sujeto.id);
      if (cursor?.cerrada) {
        this.sujeto.visto = ahora;
        this.sujeto.abierta = null;
        this.sujeto.globo.x = cursor.x;
        this.sujeto.globo.y = cursor.y;
        if (distancia(this.sujeto.globo, this.meta) <= RADIO_META + 6) {
          const evento = this.entregar(this.sujeto.globo, ahora);
          this.manos.delete(cursor.id);
          return evento;
        }
      } else if (cursor) {
        this.sujeto.abierta ??= ahora;
        if (ahora - this.sujeto.abierta >= 65) this.soltar();
      } else if (ahora - this.sujeto.visto > 180) {
        this.soltar();
      }
    }

    for (const cursor of cursores) {
      const anterior = this.manos.get(cursor.id);
      if (!cursor.cerrada) {
        this.manos.set(cursor.id, ahora);
        continue;
      }
      this.manos.delete(cursor.id);
      if (anterior === undefined || ahora - anterior > 190 || this.sujeto) continue;
      let mejor;
      let cerca = RADIO_GLOBO * 1.32;
      for (const globo of this.globos) {
        if (globo.listoEn > activo) continue;
        const d = Math.min(distancia(globo, cursor), distancia(globo, cursor.apunta ?? cursor));
        if (d <= cerca) {
          cerca = d;
          mejor = globo;
        }
      }
      if (mejor) this.sujeto = { globo: mejor, id: cursor.id, visto: ahora, abierta: null };
    }
    for (const [id, visto] of this.manos) {
      if (ahora - visto > 190) this.manos.delete(id);
    }
    return null;
  }

  entregar(globo, ahora) {
    if (this.estado !== 'jugando') return null;
    const activo = this.transcurrido(ahora);
    const correcto = globo.valor === this.objetivo;
    const intento = { objetivo: this.objetivo, globo: globo.valor, correcto,
      reaccionMs: Math.round(activo - this.pedidoEn) };
    this.intentos.push(intento);
    this.soltar();
    this.reaparecer(globo, activo);
    if (correcto) {
      this.aciertos++;
      this.racha++;
      this.puntos += 10 + 5 * Math.min(4, this.racha - 1);
      this.elegirObjetivo();
    } else {
      this.errores++;
      this.racha = 0;
    }
    this.pedidoEn = activo;
    if (this.config.objetivo === 'aciertos' && this.aciertos >= this.config.metaAciertos) {
      this.terminar(ahora, 'aciertos');
    }
    return intento;
  }

  terminar(ahora, motivo = 'manual') {
    if (this.estado === 'lista' || this.estado === 'fin') return;
    const activo = this.transcurrido(ahora);
    this.duracionMs = Math.round(motivo === 'tiempo' ? this.config.duracionMs : activo);
    this.motivo = motivo;
    this.estado = 'fin';
    this.soltar();
  }

  registro(id) {
    if (this.estado !== 'fin') throw new Error('La sesión sigue en curso.');
    return {
      id, fecha: this.fecha, paciente: this.paciente, pacienteClave: this.paciente?.clave ?? null,
      config: this.config, motivo: this.motivo, aciertos: this.aciertos, errores: this.errores,
      puntos: this.puntos, duracionMs: this.duracionMs, efectividad: porcentaje(this.aciertos, this.intentos.length),
      avance: this.progreso(0), reaccionMediaMs: mediaReaccion(this.intentos), intentos: this.intentos,
    };
  }
}

export function mediaReaccion(intentos) {
  return intentos.length ? intentos.reduce((suma, intento) => suma + intento.reaccionMs, 0) / intentos.length : null;
}

export function estadisticas(sesiones) {
  const total = propiedad => sesiones.reduce((suma, sesion) => suma + (sesion[propiedad] ?? 0), 0);
  const evaluadas = sesiones.filter(sesion => sesion.errores != null);
  const aciertosMedidos = evaluadas.reduce((suma, s) => suma + s.aciertos, 0);
  return {
    sesiones: sesiones.length, aciertos: total('aciertos'), errores: evaluadas.length ? total('errores') : null,
    puntos: total('puntos'), duracionMs: sesiones.some(s => s.duracionMs != null) ? total('duracionMs') : null,
    efectividad: porcentaje(aciertosMedidos, aciertosMedidos + total('errores')),
    reaccionMediaMs: mediaReaccion(sesiones.flatMap(s => s.intentos ?? [])),
  };
}
