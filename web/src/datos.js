import Papa from 'papaparse';

const BASE = 'atrapa-globos-crit-v1';
const SIN_PACIENTE = 'Sin paciente';
let conexion;

function pedido(solicitud) {
  return new Promise((resolve, reject) => {
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () => reject(solicitud.error);
  });
}

function abrir() {
  if (!conexion) {
    conexion = new Promise((resolve, reject) => {
      const solicitud = indexedDB.open(BASE, 1);
      solicitud.onupgradeneeded = () => {
        const db = solicitud.result;
        db.createObjectStore('pacientes', { keyPath: 'clave' }).createIndex('codigo', 'codigo', { unique: true });
        db.createObjectStore('sesiones', { keyPath: 'id' });
      };
      solicitud.onerror = () => reject(solicitud.error);
      solicitud.onblocked = () => reject(new Error('Cierra otras pestañas del juego y vuelve a intentar.'));
      solicitud.onsuccess = () => {
        const db = solicitud.result;
        db.onversionchange = () => {
          db.close();
          conexion = null;
        };
        resolve(db);
      };
    }).catch(error => {
      conexion = null;
      throw error;
    });
  }
  return conexion;
}

async function transaccion(tablas, modo, ejecutar) {
  const db = await abrir();
  const tx = db.transaction(tablas, modo);
  const fin = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? new Error('No se pudo guardar el cambio.'));
  });
  try {
    const resultados = await Promise.all([ejecutar(tx), fin]);
    return resultados[0];
  } catch (error) {
    try { tx.abort(); } catch { /* La transacción ya terminó. */ }
    await fin.catch(() => {});
    throw error;
  }
}

const listar = tabla => transaccion([tabla], 'readonly', tx => pedido(tx.objectStore(tabla).getAll()));
export const listarPacientes = () => listar('pacientes');
export const listarSesiones = () => listar('sesiones');

export function pacienteValido(datos, clave = crypto.randomUUID()) {
  const id = datos.id.trim();
  const nombre = datos.nombre.trim();
  const diagnostico = datos.diagnostico.trim();
  if (!id || !nombre) throw new Error('Escribe el ID y el nombre del paciente.');
  if (id.length > 36 || nombre.length > 80 || diagnostico.length > 160) {
    throw new Error('La ficha supera el largo permitido de alguno de sus campos.');
  }
  return { clave, id, codigo: id.normalize('NFKC').toLocaleLowerCase('es-MX'), nombre, diagnostico };
}

export async function guardarPaciente(datos, pacienteAnterior) {
  const paciente = pacienteValido(datos, pacienteAnterior?.clave);
  try {
    await transaccion(['pacientes'], 'readwrite', tx =>
      pedido(tx.objectStore('pacientes')[pacienteAnterior ? 'put' : 'add'](paciente)));
  } catch (error) {
    if (error.name === 'ConstraintError') throw new Error('Ese ID ya pertenece a otro paciente.');
    throw error;
  }
  return paciente;
}

export function guardarSesion(sesion) {
  // Una reanudación tras un error de guardado usa el mismo identificador.
  return transaccion(['sesiones'], 'readwrite', tx => pedido(tx.objectStore('sesiones').put(sesion)));
}

export async function importarAnteriores(contenido) {
  if (contenido?.formato !== 'atrapa-globos-escritorio-v1' ||
      !Array.isArray(contenido.pacientes) || !Array.isArray(contenido.sesiones)) {
    throw new Error('Selecciona un archivo generado por el importador de Atrapa Globos.');
  }
  const pacientes = contenido.pacientes.map(item => pacienteValido(item, `escritorio:${item.id}`));
  if (new Set(pacientes.map(p => p.codigo)).size !== pacientes.length) {
    throw new Error('El archivo tiene IDs de paciente duplicados.');
  }
  const sesiones = contenido.sesiones.map(s => {
    if (!/^escritorio:[a-f0-9]{64}$/.test(s.id) || !Number.isFinite(Date.parse(s.fecha)) ||
        !Number.isSafeInteger(s.puntos) || s.puntos < 0 || !Number.isSafeInteger(s.aciertos) ||
        s.aciertos < 0 || typeof s.nombre !== 'string' || typeof s.categoria !== 'string' ||
        (s.pacienteId != null && typeof s.pacienteId !== 'string')) {
      throw new Error('El archivo contiene una sesión anterior con datos inválidos.');
    }
    return s;
  });
  return transaccion(['pacientes', 'sesiones'], 'readwrite', async tx => {
    const fichas = tx.objectStore('pacientes');
    const historial = tx.objectStore('sesiones');
    const [actuales, ids] = await Promise.all([pedido(fichas.getAll()), pedido(historial.getAllKeys())]);
    const porCodigo = new Map(actuales.map(p => [p.codigo, p]));
    const correspondencia = new Map();
    const existentes = new Set(ids);
    let nuevas = 0;
    for (const paciente of pacientes) {
      const existente = porCodigo.get(paciente.codigo);
      if (existente && existente.clave !== paciente.clave) {
        throw new Error(`El ID ${paciente.id} ya está en uso en la versión web. Cambia ese ID y reintenta.`);
      }
      correspondencia.set(paciente.id, existente ?? paciente);
      if (!existente) fichas.add(paciente);
    }
    for (const s of sesiones) {
      if (existentes.has(s.id)) continue;
      existentes.add(s.id);
      const paciente = correspondencia.get(s.pacienteId) ?? null;
      historial.add({
        id: s.id, fecha: s.fecha, paciente, pacienteClave: paciente?.clave ?? null,
        nombreAnterior: s.nombre, config: { categoria: s.categoria, velocidadAnterior: s.velocidad },
        motivo: 'importada', puntos: s.puntos, aciertos: s.aciertos, errores: null,
        duracionMs: null, efectividad: null, avance: null, reaccionMediaMs: null, intentos: [],
      });
      nuevas++;
    }
    return nuevas;
  });
}

export const NUM = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });
export const FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short' });
export const FORMATO_PORCENTAJE = n => n == null ? '—' : NUM.format(n) + ' %';
export const SEGUNDOS = n => n == null ? '—' : NUM.format(n / 1000) + ' s';
export const NOMBRE_SESION = s => s.paciente?.nombre ?? s.nombreAnterior ?? SIN_PACIENTE;

function numeroExcel(numero, divisor = 1) {
  return numero == null ? '' : Math.round(100 * numero / divisor) / 100;
}

export function csvPaciente(paciente, sesiones) {
  const fields = ['ID', 'Nombre', 'Diagnóstico', 'Fecha', 'Categoría', 'Velocidad',
    'Objetivo', 'Meta (segundos o aciertos)', 'Fin', 'Avance (%)', 'Efectividad (%)', 'Puntos',
    'Aciertos', 'Errores', 'Duración activa (s)', 'Reacción promedio (s)', 'Entregas (resultado y reacción en s)'];
  const data = sesiones.filter(s => s.pacienteClave === paciente.clave).map(s => [
    paciente.id, paciente.nombre, paciente.diagnostico, FECHA.format(new Date(s.fecha)),
    s.config.categoria, s.config.velocidadAnterior ?? (s.config.velocidad + 1),
    s.config.objetivo ?? '', s.config.objetivo === 'tiempo' ? s.config.duracionMs / 1000 : s.config.metaAciertos ?? '',
    s.motivo, numeroExcel(s.avance), numeroExcel(s.efectividad), s.puntos, s.aciertos, s.errores ?? '',
    numeroExcel(s.duracionMs, 1000), numeroExcel(s.reaccionMediaMs, 1000),
    s.intentos.map(i => `${i.objetivo} / ${i.globo} / ${i.correcto ? 'acierto' : 'error'} / ${numeroExcel(i.reaccionMs, 1000)}`).join(' | '),
  ]);
  return '\uFEFF' + Papa.unparse({ fields, data }, { escapeFormulae: /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u });
}
