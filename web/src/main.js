import './estilo.css';
import { ANCHO, ALTO, estadisticas, Sesion } from './sesion.js';
import { Camara, GESTOS } from './manos.js';
import { AudioJuego } from './audio.js';
import { Escenario, globeroUrl, parque } from './dibujo.js';
import { csvPaciente, FECHA, FORMATO_PORCENTAJE, guardarPaciente, guardarSesion, importarAnteriores,
  listarPacientes, listarSesiones, NOMBRE_SESION, NUM, SEGUNDOS } from './datos.js';

const $ = id => document.getElementById(id);
const ajustes = $('ajustes');
const formPaciente = $('form-paciente');
const campo = (form, nombre) => form.elements.namedItem(nombre);
const canvas = $('lienzo');
const camara = new Camara($('camara'));
const escenario = new Escenario(canvas);
const audio = new AudioJuego();
const urlFondos = { parque: `url("${parque}")`, contraste: 'none', calma: 'none', camara: 'none' };
const nombresFondos = { parque: 'Parque', contraste: 'Alto contraste', calma: 'Azul liso',
  camara: 'Vista de cámara', propio: 'Imagen propia' };
const textosCategoria = { colores: 'Colores', formas: 'Formas', letras: 'Letras' };
const motivos = { manual: 'Terminada manualmente', tiempo: 'Tiempo cumplido', aciertos: 'Meta de aciertos alcanzada',
  importada: 'Sesión importada del juego de escritorio' };
let pacientes = [];
let sesiones = [];
let edicion = null;
let fondoLocal = null;
let configPendiente = null;
let sesion = null;
let inicioCuenta = null;
let animacion = 0;
let resultado = null;
let guardando = false;
let finMensaje = 0;
let controlActual = null;
let simulador = null;

function elemento(tag, texto, clase) {
  const nodo = document.createElement(tag);
  if (texto != null) nodo.textContent = texto;
  if (clase) nodo.className = clase;
  return nodo;
}

function aviso(texto = '') {
  $('aviso-general').textContent = texto;
  $('aviso-general').hidden = !texto;
}

function mostrar(id) {
  for (const pagina of ['configuracion', 'pacientes', 'historial', 'juego']) $(pagina).hidden = pagina !== id;
  $('navegacion').hidden = id === 'juego';
  for (const boton of $('navegacion').querySelectorAll('[data-pagina]')) {
    const activa = boton.dataset.pagina === id;
    boton.classList.toggle('activa', activa);
    if (activa) boton.setAttribute('aria-current', 'page');
    else boton.removeAttribute('aria-current');
  }
  if (id === 'historial') actualizarHistorial();
  window.scrollTo(0, 0);
}

function seleccionarOpciones(select, opciones, preferencia = select.value) {
  select.replaceChildren(...opciones.map(([value, texto]) => new Option(texto, value)));
  if (opciones.some(([valor]) => valor === preferencia)) select.value = preferencia;
}

function configurarFondo(dom, tipo) {
  dom.dataset.fondo = tipo;
  const url = tipo === 'propio' ? (fondoLocal ? `url("${fondoLocal}")` : urlFondos.parque) : urlFondos[tipo];
  dom.style.setProperty('--imagen-fondo', url);
}

function ajustesVisuales() {
  const objetivo = campo(ajustes, 'objetivo').value;
  const fondo = campo(ajustes, 'fondo').value;
  const control = campo(ajustes, 'control').value;
  const tiempo = objetivo === 'tiempo';
  $('duracion-objetivo').hidden = !tiempo;
  $('aciertos-objetivo').hidden = tiempo;
  campo(ajustes, 'minutos').disabled = campo(ajustes, 'segundos').disabled = !tiempo;
  campo(ajustes, 'aciertos').disabled = tiempo;
  campo(ajustes, 'gesto').disabled = control === 'practica';
  $('ensayo').hidden = control === 'camara';
  $('fondo-propio').hidden = fondo !== 'propio';
  campo(ajustes, 'imagen').disabled = fondo !== 'propio';
  $('nombre-fondo').textContent = nombresFondos[fondo];
  $('texto-volumen').textContent = `${campo(ajustes, 'volumen').value} %`;
  configurarFondo($('fondo-previo'), fondo);
  actualizarVoz();
}
function actualizarVoz() {
  const avisoVoz = $('voz-estado');
  avisoVoz.hidden = !campo(ajustes, 'voz').checked || campo(ajustes, 'silencio').checked || !!audio.vozDisponible();
  avisoVoz.textContent = 'Para oír las instrucciones, activa una voz local en español en los ajustes de tu equipo.';
}

async function recargarPacientes() {
  pacientes = (await listarPacientes()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX') || a.id.localeCompare(b.id));
  const opciones = pacientes.map(p => [p.clave, `${p.nombre} · ${p.id}`]);
  seleccionarOpciones($('paciente-juego'), [['', 'Sin paciente'], ...opciones]);
  seleccionarOpciones($('filtro-paciente'), [['', 'Todos los pacientes'], ['invitado', 'Sin ficha'], ...opciones]);
  pintarPacientes();
}

function pintarPacientes() {
  const lista = $('lista-pacientes');
  lista.replaceChildren();
  if (!pacientes.length) {
    lista.append(elemento('li', 'Todavía no hay fichas.', 'vacio'));
    return;
  }
  for (const p of pacientes) {
    const li = elemento('li');
    const info = elemento('div');
    info.append(elemento('strong', p.nombre), elemento('span', p.id, 'id-paciente'));
    if (p.diagnostico) info.append(elemento('p', p.diagnostico, 'ayuda'));
    const acciones = elemento('div', null, 'acciones');
    const usar = elemento('button', 'Usar', 'boton');
    usar.type = 'button';
    usar.setAttribute('aria-label', `Usar paciente ${p.nombre}`);
    usar.addEventListener('click', () => {
      $('paciente-juego').value = p.clave;
      aviso(`Paciente seleccionado: ${p.nombre}.`);
      mostrar('configuracion');
    });
    const editar = elemento('button', 'Editar', 'boton');
    editar.type = 'button';
    editar.setAttribute('aria-label', `Editar paciente ${p.nombre}`);
    editar.addEventListener('click', () => editarPaciente(p));
    acciones.append(usar, editar);
    li.append(info, acciones);
    lista.append(li);
  }
}

function editarPaciente(p = null) {
  edicion = p;
  $('titulo-paciente').textContent = p ? 'Editar paciente' : 'Nuevo paciente';
  $('cancelar-edicion').hidden = !p;
  formPaciente.reset();
  if (p) for (const nombre of ['id', 'nombre', 'diagnostico']) campo(formPaciente, nombre).value = p[nombre];
  campo(formPaciente, 'id').focus();
}

function listaEstadisticas(destino, filas) {
  destino.replaceChildren(...filas.map(([nombre, valor]) => {
    const caja = elemento('div');
    caja.append(elemento('dt', nombre), elemento('dd', valor ?? '—'));
    return caja;
  }));
}
const numero = n => n == null ? '—' : NUM.format(n);
function actualizarTexto(id, valor) {
  const texto = String(valor);
  const nodo = $(id);
  if (nodo.textContent !== texto) nodo.textContent = texto;
}

function sesionesFiltradas() {
  const filtro = $('filtro-paciente').value;
  if (!filtro) return sesiones;
  return sesiones.filter(s => s.pacienteClave === (filtro === 'invitado' ? null : filtro));
}
function pacienteSesion(s) {
  return pacientes.find(p => p.clave === s.pacienteClave) ?? s.paciente;
}

let cargaHistorial = 0;
async function actualizarHistorial() {
  const carga = ++cargaHistorial;
  try {
    const encontrados = await listarSesiones();
    if (carga !== cargaHistorial) return;
    sesiones = encontrados.sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
    pintarHistorial();
  } catch {
    if (carga === cargaHistorial) aviso('No se pudo abrir el historial local.');
  }
}

function pintarHistorial() {
  const filas = sesionesFiltradas();
  const a = estadisticas(filas);
  listaEstadisticas($('estadisticas'), [
    ['Sesiones', numero(a.sesiones)], ['Puntos', numero(a.puntos)], ['Aciertos', numero(a.aciertos)],
    ['Errores medidos', numero(a.errores)], ['Efectividad', FORMATO_PORCENTAJE(a.efectividad)],
    ['Duración activa', SEGUNDOS(a.duracionMs)], ['Reacción promedio', SEGUNDOS(a.reaccionMediaMs)],
  ]);
  $('exportar').disabled = !pacientes.some(p => p.clave === $('filtro-paciente').value) || !filas.length;
  $('filas').replaceChildren();
  if (!filas.length) {
    const tr = elemento('tr');
    const vacio = elemento('td', 'Todavía no hay sesiones en esta vista.', 'vacio');
    vacio.colSpan = 12;
    tr.append(vacio);
    $('filas').append(tr);
    return;
  }
  for (const s of filas) {
    const p = pacienteSesion(s);
    const fila = elemento('tr');
    for (const valor of [FECHA.format(new Date(s.fecha)), p?.id ?? '—', p?.nombre ?? NOMBRE_SESION(s),
      p?.diagnostico || '—', FORMATO_PORCENTAJE(s.avance), FORMATO_PORCENTAJE(s.efectividad), numero(s.puntos),
      numero(s.aciertos), numero(s.errores), SEGUNDOS(s.duracionMs), SEGUNDOS(s.reaccionMediaMs)]) {
      fila.append(elemento('td', valor));
    }
    const celda = elemento('td');
    const detalle = elemento('button', 'Detalle', 'boton compacto');
    detalle.addEventListener('click', () => verDetalle(s));
    celda.append(detalle);
    fila.append(celda);
    $('filas').append(fila);
  }
}

function verDetalle(s) {
  const body = $('detalle-body');
  const p = pacienteSesion(s);
  body.replaceChildren(elemento('p', `${p?.nombre ?? NOMBRE_SESION(s)} · ${FECHA.format(new Date(s.fecha))}`));
  const categoria = textosCategoria[s.config.categoria] ?? s.config.categoria;
  const meta = s.config.objetivo === 'aciertos' ? `Meta de ${s.config.metaAciertos} aciertos`
    : s.config.objetivo === 'tiempo' ? `Meta de ${SEGUNDOS(s.config.duracionMs)}` : '';
  const gesto = GESTOS[s.config.gesto]?.[0] ?? '';
  body.append(elemento('p', [categoria, meta, gesto, motivos[s.motivo]].filter(Boolean).join(' · '), 'ayuda'));
  if (!s.intentos.length) body.append(elemento('p', 'Esta sesión no tiene tiempos por entrega.'));
  else {
    const lista = elemento('ol', null, 'detalle-entregas');
    for (const i of s.intentos) lista.append(elemento('li',
      `Pedido: ${i.objetivo}. Entrega: ${i.globo}. ${i.correcto ? 'Acierto' : 'Error'} en ${SEGUNDOS(i.reaccionMs)}.`));
    body.append(lista);
  }
  $('detalle').showModal();
}

function descargarCsv() {
  const p = pacientes.find(paciente => paciente.clave === $('filtro-paciente').value);
  if (!p) return;
  const url = URL.createObjectURL(new Blob([csvPaciente(p, sesiones)], { type: 'text/csv;charset=utf-8' }));
  const link = elemento('a');
  link.href = url;
  link.download = `atrapa-globos-paciente-${p.id.replace(/[^a-z0-9_-]/gi, '_')}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function leerConfig() {
  const c = nombre => campo(ajustes, nombre);
  const n = nombre => Number(c(nombre).value);
  const duracionMs = (n('minutos') * 60 + n('segundos')) * 1000;
  if (c('objetivo').value === 'tiempo' && duracionMs <= 0) throw new Error('Elige una duración de al menos un segundo.');
  if (c('fondo').value === 'propio' && !fondoLocal) throw new Error('Selecciona una imagen JPG, PNG o WebP.');
  if (c('control').value === 'practica' && c('fondo').value === 'camara') {
    throw new Error('Para usar la cámara como fondo, elige el control Cámara y gesto.');
  }
  return {
    pacienteClave: c('paciente').value, categoria: c('categoria').value, cantidad: n('cantidad'), velocidad: n('velocidad'),
    objetivo: c('objetivo').value, duracionMs, metaAciertos: n('aciertos'), control: c('control').value,
    gesto: c('gesto').value, posicion: c('posicion').value, fondo: c('fondo').value,
    voz: c('voz').checked, volumen: n('volumen') / 100, silencio: c('silencio').checked,
  };
}
function mostrarTutorial(config) {
  configPendiente = config;
  const practica = config.control === 'practica';
  $('tutorial').returnValue = '';
  $('tutorial-gesto').textContent = practica
    ? 'Presiona un globo y arrástralo. Con el teclado, mueve el cursor con las flechas y presiona Espacio para agarrar.'
    : GESTOS[config.gesto][1];
  $('tutorial-entrega').textContent = 'Lleva el globo hasta el aro de entrega. Si lo sueltas antes, puedes volver a agarrarlo.';
  $('tutorial-meta').textContent = config.objetivo === 'tiempo'
    ? `Tiempo de la sesión: ${SEGUNDOS(config.duracionMs)}.` : `Meta: ${config.metaAciertos} ${config.metaAciertos === 1 ? 'acierto' : 'aciertos'}.`;
  $('tutorial').showModal();
}

function frasePedido() {
  const valor = sesion.objetivo;
  if (sesion.config.categoria === 'letras') return `Busca la letra ${valor === 'B' ? 'be' : valor === 'C' ? 'ce' : 'a'}.`;
  if (sesion.config.categoria === 'formas') return `Busca el ${valor.toLocaleLowerCase('es-MX')}.`;
  return `Busca el globo ${valor.toLocaleLowerCase('es-MX')}.`;
}

function hud(ahora) {
  actualizarTexto('pedido', sesion.objetivo ?? '—');
  actualizarTexto('puntos', sesion.puntos);
  actualizarTexto('aciertos', sesion.aciertos);
  actualizarTexto('errores', sesion.errores);
  const tiempo = sesion.config.objetivo === 'tiempo';
  actualizarTexto('etiqueta-meta', tiempo ? 'Tiempo restante' : 'Meta de aciertos');
  const segundos = Math.max(0, Math.ceil((sesion.config.duracionMs - sesion.transcurrido(ahora)) / 1000));
  actualizarTexto('meta', tiempo
    ? `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`
    : `${sesion.aciertos} / ${sesion.config.metaAciertos}`);
}

function mensaje(texto, positivo, ahora) {
  $('mensaje-juego').textContent = texto;
  $('mensaje-juego').classList.toggle('positivo', positivo);
  $('mensaje-juego').hidden = false;
  finMensaje = ahora + 1900;
}

function feedback(intento, ahora) {
  const jugando = sesion.estado === 'jugando';
  if (intento.correcto) {
    escenario.celebrar(sesion.meta, ahora);
    mensaje('¡Muy bien!', true, ahora);
    audio.hablar(...(jugando ? ['¡Muy bien!', frasePedido()] : ['¡Muy bien!']));
  } else {
    mensaje(`Sigue intentando. Busca: ${sesion.objetivo}`, false, ahora);
    audio.hablar(frasePedido());
  }
}

function cuadro(ahora) {
  if (!sesion) return;
  if (sesion.estado === 'lista') {
    const restante = Math.ceil((inicioCuenta - ahora) / 1000);
    if (restante > 0) actualizarTexto('titulo-capa', restante);
    else {
      $('capa-juego').hidden = true;
      activarControles();
      sesion.comenzar(ahora);
      audio.hablar(frasePedido());
    }
  }
  sesion.actualizar(ahora);
  let cursores = [];
  if (sesion.estado === 'jugando') {
    try {
      cursores = controlActual === 'camara' ? camara.detectar(ahora, sesion.config.gesto) : [simulador];
    } catch {
      sesion.pausar(ahora);
      pausarInterfaz();
      aviso('La detección de mano se interrumpió. Puedes continuar o guardar la sesión con Terminar.');
    }
    const intento = sesion.mover(cursores, ahora);
    if (intento) {
      feedback(intento, ahora);
      if (sesion.estado === 'fin') {
        // Conserva un instante la celebración al lograr el último acierto.
        hud(ahora);
        escenario.pintar(sesion, cursores, ahora);
        cerrarSesion(true);
        return;
      }
    }
  }
  if (ahora > finMensaje) $('mensaje-juego').hidden = true;
  hud(ahora);
  escenario.pintar(sesion, cursores, sesion.estado === 'pausa' ? sesion.pausaEn : ahora);
  if (sesion.estado === 'fin') cerrarSesion();
  else if (sesion.estado !== 'pausa') animacion = requestAnimationFrame(cuadro);
}

function activarControles() {
  for (const id of ['pausa', 'terminar', 'repetir']) $(id).disabled = false;
}
function pausarInterfaz() {
  cancelAnimationFrame(animacion);
  $('titulo-capa').textContent = 'Pausa';
  $('capa-juego').hidden = false;
  $('pausa').textContent = 'Continuar';
  $('repetir').disabled = true;
  audio.detener();
  simulador.cerrada = false;
}

function alternarPausa() {
  if (sesion?.estado === 'jugando') {
    sesion.pausar(performance.now());
    pausarInterfaz();
  } else if (sesion?.estado === 'pausa') {
    sesion.continuar(performance.now());
    $('capa-juego').hidden = true;
    $('pausa').textContent = 'Pausar';
    $('repetir').disabled = false;
    sonidoAmbiente();
    audio.hablar(frasePedido());
    animacion = requestAnimationFrame(cuadro);
    if (controlActual === 'practica') canvas.focus();
  }
}

function errorCamara(error) {
  const mensajes = {
    NotAllowedError: 'Da permiso a la cámara en el navegador y vuelve a intentar.',
    NotFoundError: 'No se encontró una cámara. Conecta una o abre el modo práctica.',
    NotReadableError: 'No se pudo usar la cámara. Cierra otras aplicaciones que puedan ocuparla.',
  };
  return mensajes[error.name] ?? error.message ?? 'No se pudo iniciar la cámara.';
}
function sonidoAmbiente() {
  audio.iniciarAmbiente().catch(() => aviso('El audio ambiental no está disponible en este navegador.'));
}

async function entrar(config) {
  aviso();
  $('preparar').disabled = true;
  if (config.control === 'camara') {
    $('estado-camara').textContent = 'Activando cámara…';
    try {
      await camara.activar();
    } catch (error) {
      $('estado-camara').textContent = 'Cámara sin activar';
      aviso(errorCamara(error));
      $('preparar').disabled = false;
      return;
    }
  }
  try {
    if (document.hidden) {
      camara.detener();
      aviso('Vuelve a la pestaña del juego y comienza de nuevo.');
      return;
    }
    $('estado-camara').textContent = config.control === 'camara' ? 'Cámara activa' : 'Modo práctica';
    const paciente = pacientes.find(p => p.clave === config.pacienteClave);
    const { pacienteClave, ...opciones } = config;
    sesion = new Sesion(opciones, paciente);
    controlActual = config.control;
    simulador = { id: 'practica', x: ANCHO / 2, y: ALTO / 2, cerrada: false };
    escenario.confeti = [];
    escenario.metaAnimada = -Infinity;
    configurarFondo($('escenario'), config.fondo);
    $('escenario').dataset.posicion = config.posicion;
    $('escenario').classList.toggle('con-camara', config.control === 'camara');
    $('ayuda-juego').textContent = config.control === 'camara' ? GESTOS[config.gesto][0]
      : 'Práctica: presiona y arrastra, o usa las flechas y Espacio.';
    $('pausa').textContent = 'Pausar';
    for (const id of ['pausa', 'repetir']) $(id).disabled = true;
    $('terminar').disabled = false;
    $('mensaje-juego').hidden = true;
    $('capa-juego').hidden = false;
    inicioCuenta = performance.now() + 3000;
    audio.configurar(config);
    sonidoAmbiente();
    mostrar('juego');
    if (controlActual === 'practica') canvas.focus();
    animacion = requestAnimationFrame(cuadro);
  } finally {
    $('preparar').disabled = false;
    if (!sesion) $('estado-camara').textContent = 'Cámara sin activar';
  }
}

async function persistirResultado() {
  if (guardando || !resultado || controlActual === 'practica') return;
  guardando = true;
  $('estado-resultado').textContent = 'Guardando sesión…';
  for (const id of ['volver', 'resultado-historial', 'reintentar']) $(id).disabled = true;
  try {
    await guardarSesion(resultado);
    $('reintentar').hidden = true;
    $('estado-resultado').textContent = `${motivos[resultado.motivo]}. Sesión guardada en este navegador.`;
  } catch {
    $('estado-resultado').textContent = 'El navegador no pudo guardar la sesión. Puedes reintentar antes de salir.';
    $('reintentar').hidden = false;
  } finally {
    guardando = false;
    for (const id of ['volver', 'resultado-historial', 'reintentar']) $(id).disabled = false;
  }
}

function mostrarResultados() {
  const r = resultado;
  listaEstadisticas($('resumen-resultado'), [
    ['Puntos', r.puntos], ['Aciertos', r.aciertos], ['Errores', r.errores],
    ['Avance', FORMATO_PORCENTAJE(r.avance)], ['Efectividad', FORMATO_PORCENTAJE(r.efectividad)],
    ['Duración activa', SEGUNDOS(r.duracionMs)], ['Reacción promedio', SEGUNDOS(r.reaccionMediaMs)],
  ]);
  $('reintentar').hidden = true;
  $('resultado-historial').hidden = controlActual === 'practica';
  if (controlActual === 'practica') $('estado-resultado').textContent = 'Práctica completada.';
  $('resultados').showModal();
  persistirResultado();
}

function cerrarSesion(celebracion = false) {
  if (resultado) return;
  cancelAnimationFrame(animacion);
  const ahora = performance.now();
  sesion.terminar(ahora);
  resultado = sesion.registro(crypto.randomUUID());
  const finalizar = () => {
    camara.detener();
    audio.detener();
    $('estado-camara').textContent = 'Cámara sin activar';
    mostrarResultados();
  };
  if (celebracion) {
    for (const id of ['pausa', 'terminar', 'repetir']) $(id).disabled = true;
    const hasta = ahora + 1250;
    const celebrar = t => {
      escenario.pintar(sesion, [], t);
      if (t < hasta) animacion = requestAnimationFrame(celebrar);
      else finalizar();
    };
    animacion = requestAnimationFrame(celebrar);
  } else finalizar();
}

function cancelarCuenta() {
  cancelAnimationFrame(animacion);
  camara.detener();
  audio.detener();
  sesion = null;
  $('estado-camara').textContent = 'Cámara sin activar';
  mostrar('configuracion');
}

function salirResultado(pantalla) {
  if (guardando) return;
  $('resultados').close();
  if (pantalla === 'historial' && resultado?.pacienteClave) $('filtro-paciente').value = resultado.pacienteClave;
  resultado = null;
  sesion = null;
  mostrar(pantalla);
}

function moverPuntero(evento) {
  const area = canvas.getBoundingClientRect();
  simulador.x = Math.max(0, Math.min(ANCHO, (evento.clientX - area.left) * ANCHO / area.width));
  simulador.y = Math.max(0, Math.min(ALTO, (evento.clientY - area.top) * ALTO / area.height));
}
const practicaActiva = () => controlActual === 'practica' && sesion?.estado === 'jugando';

for (const [valor, [titulo]] of Object.entries(GESTOS)) $('ajuste-gesto').add(new Option(titulo, valor));
$('globero-previo').src = globeroUrl;
ajustes.addEventListener('input', ajustesVisuales);
campo(ajustes, 'imagen').addEventListener('change', async evento => {
  const archivo = evento.target.files[0];
  if (fondoLocal) URL.revokeObjectURL(fondoLocal);
  fondoLocal = null;
  if (!archivo) return ajustesVisuales();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > 12_000_000) {
    evento.target.value = '';
    aviso('Elige una imagen JPG, PNG o WebP de hasta 12 MB.');
    return ajustesVisuales();
  }
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    await imagen.decode();
    if (evento.target.files[0] !== archivo) return URL.revokeObjectURL(url);
    fondoLocal = url;
    aviso();
  } catch {
    URL.revokeObjectURL(url);
    aviso('El archivo no se pudo abrir como imagen.');
  }
  ajustesVisuales();
});
window.speechSynthesis?.addEventListener('voiceschanged', actualizarVoz);
$('navegacion').addEventListener('click', evento => {
  const boton = evento.target.closest('[data-pagina]');
  if (!boton || !$('preparar').matches(':enabled')) return;
  aviso();
  mostrar(boton.dataset.pagina);
});
ajustes.addEventListener('submit', evento => {
  evento.preventDefault();
  try {
    aviso();
    mostrarTutorial(leerConfig());
  } catch (error) {
    aviso(error.message);
  }
});
$('tutorial').addEventListener('close', () => {
  if ($('tutorial').returnValue === 'jugar') entrar(configPendiente);
});
$('tutorial').addEventListener('submit', evento => {
  if (evento.submitter?.value === 'jugar') audio.habilitar().catch(() => {});
});
formPaciente.addEventListener('submit', async evento => {
  evento.preventDefault();
  const boton = formPaciente.querySelector('[type="submit"]');
  boton.disabled = true;
  try {
    const datos = Object.fromEntries(new FormData(formPaciente));
    await guardarPaciente(datos, edicion);
    await recargarPacientes();
    editarPaciente();
    aviso('Ficha guardada.');
  } catch (error) {
    aviso(error.message ?? 'No se pudo guardar la ficha.');
  } finally {
    boton.disabled = false;
  }
});
$('cancelar-edicion').addEventListener('click', () => editarPaciente());
$('filtro-paciente').addEventListener('change', pintarHistorial);
$('exportar').addEventListener('click', descargarCsv);
$('importar').addEventListener('change', async evento => {
  const archivo = evento.target.files[0];
  if (!archivo) return;
  evento.target.disabled = true;
  try {
    if (archivo.size > 15_000_000) throw new Error('El archivo de importación supera 15 MB.');
    const n = await importarAnteriores(JSON.parse(await archivo.text()));
    await recargarPacientes();
    await actualizarHistorial();
    aviso(n ? `Importación completada. Sesiones agregadas: ${n}.` : 'Importación completada. No había sesiones nuevas.');
  } catch (error) {
    aviso(`No se pudo importar el archivo. ${error.message}`);
  } finally {
    evento.target.disabled = false;
    evento.target.value = '';
  }
});
$('pausa').addEventListener('click', alternarPausa);
$('terminar').addEventListener('click', () => sesion?.estado === 'lista' ? cancelarCuenta() : cerrarSesion());
$('repetir').addEventListener('click', () => audio.hablar(frasePedido()));
$('volver').addEventListener('click', () => salirResultado('configuracion'));
$('resultado-historial').addEventListener('click', () => salirResultado('historial'));
$('reintentar').addEventListener('click', persistirResultado);
$('resultados').addEventListener('cancel', evento => evento.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (sesion?.estado === 'jugando') alternarPausa();
  else if (sesion?.estado === 'lista') cancelarCuenta();
  else if (sesion?.estado === 'fin' && resultado && !$('resultados').open) {
    cancelAnimationFrame(animacion);
    camara.detener();
    audio.detener();
    $('estado-camara').textContent = 'Cámara sin activar';
    mostrarResultados();
  }
});
window.addEventListener('pagehide', () => {
  camara.detener();
  audio.detener();
});

canvas.addEventListener('pointermove', evento => {
  if (practicaActiva()) moverPuntero(evento);
});
canvas.addEventListener('pointerdown', evento => {
  if (!practicaActiva() || !evento.isPrimary || evento.button !== 0) return;
  moverPuntero(evento);
  const ahora = performance.now();
  sesion.mover([simulador], ahora);
  simulador.cerrada = true;
  canvas.setPointerCapture(evento.pointerId);
});
for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(e, () => {
  if (simulador) simulador.cerrada = false;
});
canvas.addEventListener('keydown', evento => {
  if (!practicaActiva()) return;
  const movimiento = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[evento.key];
  if (movimiento) {
    simulador.x = Math.max(0, Math.min(ANCHO, simulador.x + 18 * movimiento[0]));
    simulador.y = Math.max(0, Math.min(ALTO, simulador.y + 18 * movimiento[1]));
  } else if (evento.code === 'Space') {
    if (!evento.repeat) simulador.cerrada = !simulador.cerrada;
  } else return;
  evento.preventDefault();
});
ajustesVisuales();
recargarPacientes().catch(() => aviso('No se pudo abrir el registro local. Puedes usar el modo práctica.'));
