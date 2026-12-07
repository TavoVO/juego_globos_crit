import test from 'node:test';
import assert from 'node:assert/strict';
import Papa from 'papaparse';
import { Sesion, estadisticas, POSICIONES } from '../src/sesion.js';
import { reconocerMano } from '../src/manos.js';
import { csvPaciente, pacienteValido } from '../src/datos.js';

const config = { categoria: 'colores', cantidad: 2, objetivo: 'aciertos', metaAciertos: 3,
  duracionMs: 30_000, velocidad: 1, posicion: 'inferior-derecha' };
const sesion = opciones => new Sesion({ ...config, ...opciones }, null, () => 0);

test('mide cada entrega, excluye las pausas y separa avance y efectividad', () => {
  const s = sesion();
  s.comenzar(10_000);
  const rojo = s.globos.find(g => g.valor === 'Rojo');
  const azul = s.globos.find(g => g.valor === 'Azul');
  assert.equal(s.entregar(azul, 11_200).correcto, false);
  s.pausar(11_500);
  s.continuar(15_500);
  assert.equal(s.entregar(rojo, 16_600).correcto, true);
  s.terminar(18_000);
  const r = s.registro('p1');
  assert.deepEqual(r.intentos.map(i => i.reaccionMs), [1200, 1400]);
  assert.equal(r.reaccionMediaMs, 1300);
  assert.equal(r.duracionMs, 4000);
  assert.equal(r.efectividad, 50);
  assert.ok(Math.abs(r.avance - 100 / 3) < 0.001);
  assert.deepEqual([r.aciertos, r.errores, r.puntos], [1, 1, 10]);
});

test('cumple ambos objetivos y no duplica el final', () => {
  const tiempo = sesion({ objetivo: 'tiempo', duracionMs: 2200 });
  tiempo.comenzar(0);
  tiempo.actualizar(3010);
  tiempo.terminar(4000);
  assert.deepEqual([tiempo.motivo, tiempo.duracionMs, tiempo.registro('t').avance], ['tiempo', 2200, 100]);
  const aciertos = sesion({ metaAciertos: 1 });
  aciertos.comenzar(0);
  aciertos.entregar(aciertos.globos[0], 5000);
  assert.deepEqual([aciertos.motivo, aciertos.duracionMs, aciertos.registro('a').avance], ['aciertos', 5000, 100]);
});

test('agarra con un gesto nuevo, una mano diferente no entrega el globo', () => {
  const s = sesion();
  s.comenzar(100);
  const { x, y } = s.globos[0];
  const cursor = (id, cerrada, p = { x, y }) => ({ id, cerrada, ...p });
  s.mover([cursor('derecha', true)], 140);
  assert.equal(s.sujeto, null);
  s.mover([cursor('derecha', false)], 160);
  s.mover([cursor('derecha', true)], 190);
  assert.equal(s.sujeto.globo.valor, 'Rojo');
  assert.equal(s.mover([cursor('izquierda', true, s.meta)], 230), null);
  assert.equal(s.mover([cursor('derecha', true, s.meta)], 260).correcto, true);
  assert.equal(s.aciertos, 1);
});

test('hay nueve destinos y cinco velocidades con movimiento diferente', () => {
  assert.equal(new Set(Object.values(POSICIONES).map(p => p.join(','))).size, 9);
  const cambios = Array.from({ length: 5 }, (_, velocidad) => {
    const s = sesion({ velocidad });
    s.comenzar(500);
    const y = s.globos[0].y;
    s.actualizar(600);
    return y - s.globos[0].y;
  });
  assert.ok(cambios.every((c, i) => i === 0 || c > cambios[i - 1]));
});

test('los cuatro dedos se pueden seleccionar para la pinza y conservan histéresis', () => {
  for (const [gesto, yema] of Object.entries({ indice: 8, medio: 12, anular: 16, menique: 20 })) {
    const puntos = Array.from({ length: 21 }, () => ({ x: .4, y: .35 }));
    puntos[0] = { x: .4, y: .7 };
    puntos[9] = { x: .4, y: .4 };
    puntos[yema] = { x: .4, y: .35 };
    assert.equal(reconocerMano(puntos, gesto).cerrada, true);
    puntos[yema].y = .49;
    assert.equal(reconocerMano(puntos, gesto).cerrada, false);
    assert.equal(reconocerMano(puntos, gesto, true).cerrada, true);
    puntos[yema].y = .66;
    assert.equal(reconocerMano(puntos, gesto, true).cerrada, false);
  }
});

test('distingue la flexión de la mano completa', () => {
  const puntos = Array.from({ length: 21 }, () => ({ x: .5, y: .72 }));
  for (const [i, mcp] of [5, 9, 13, 17].entries()) {
    for (let pos = 0; pos < 4; pos++) puntos[mcp + pos] = { x: .3 + .1 * i, y: .6 - pos * .1 };
  }
  assert.equal(reconocerMano(puntos, 'mano', true).cerrada, false);
  for (const mcp of [5, 9, 13, 17]) {
    puntos[mcp + 3].y = .59;
  }
  assert.equal(reconocerMano(puntos, 'mano', false).cerrada, true);
});

test('estadísticas ponderan entregas y separan valores antiguos no medidos', () => {
  const r = estadisticas([
    { puntos: 10, aciertos: 1, errores: 1, duracionMs: 6000, intentos: [{ reaccionMs: 500 }, { reaccionMs: 1500 }] },
    { puntos: 40, aciertos: 4, errores: null, duracionMs: null, intentos: [] },
    { puntos: 0, aciertos: 0, errores: 1, duracionMs: 3000, intentos: [{ reaccionMs: 4500 }] },
  ]);
  assert.deepEqual([r.sesiones, r.puntos, r.aciertos, r.errores, r.duracionMs], [3, 50, 5, 2, 9000]);
  assert.ok(Math.abs(r.efectividad - 100 / 3) < 0.001);
  assert.equal(r.reaccionMediaMs, 6500 / 3);
});

test('CSV es individual por ficha y neutraliza fórmulas introducidas como texto', () => {
  const paciente = pacienteValido({ id: '  CRIT-01 ', nombre: '=1+1', diagnostico: 'Dato de prueba' }, 'a');
  const s = sesion({ metaAciertos: 1 });
  s.comenzar(0);
  s.entregar(s.globos[0], 1800);
  const r = { ...s.registro('s'), pacienteClave: paciente.clave };
  const csv = csvPaciente(paciente, [r, { ...r, pacienteClave: 'b', puntos: 9999 }]);
  assert.equal(paciente.codigo, 'crit-01');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.deepEqual(Papa.parse(csv).data[1].slice(0, 3), ['CRIT-01', "'=1+1", 'Dato de prueba']);
  assert.doesNotMatch(csv, /9999/);
  assert.match(csv, /Reacción promedio \(s\)/);
  assert.match(csv, /1\.8/);
});
