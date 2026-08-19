/* =============================================================
   Panel de Fisioterapia — lógica de la aplicación
   Sin base de datos: datos de ejemplo en código + localStorage
   Catálogos (servicios y fisioterapeutas) editables por el usuario
   ============================================================= */
'use strict';

import * as nube from './datos.js';

/* Modo de trabajo: con base de datos compartida o solo en este navegador */
const MODO = { nube: false, listo: false };
const enNube = () => MODO.nube && MODO.listo;

function marcarEstado(estado, texto) {
  const el = $('#nube-estado');
  if (!el) return;
  el.classList.toggle('malo', estado === 'malo');
  el.classList.toggle('local', estado === 'local');
  el.textContent = texto || (estado === 'malo' ? 'Sin guardar' : estado === 'local' ? 'Solo aquí' : 'Conectado');
}
async function sincronizar(fn, etiqueta) {
  if (!enNube()) return;
  try {
    await fn();
    marcarEstado('bien');
  } catch (e) {
    marcarEstado('malo');
    toast(`No se pudo guardar ${etiqueta} en la base: ${esc(e.message)}`);
  }
}

const KEY = 'consultorio.fisio.v1';
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- Catálogos base (solo semilla inicial) ---------- */
const SERVICIOS_BASE = [
  { id: 'fisio',      nombre: 'Fisioterapia',              color: 'var(--s1)', activo: true },
  { id: 'ultra',      nombre: 'Ultrasonido',               color: 'var(--s2)', activo: true },
  { id: 'ondas',      nombre: 'Ondas de choque',           color: 'var(--s3)', activo: true },
  { id: 'compresas',  nombre: 'Compresas frías/calientes', color: 'var(--s4)', activo: true },
  { id: 'suelo',      nombre: 'Suelo pélvico',             color: 'var(--s5)', activo: true },
  { id: 'pediatrica', nombre: 'Fisioterapia pediátrica',   color: 'var(--s6)', activo: true },
  { id: 'otros',      nombre: 'Otros',                     color: 'var(--s7)', activo: true, abierto: true }
];
const TERAPEUTAS_BASE = [
  { id: 't1', nombre: 'Lic. A. Quijano',  esp: 'Fisioterapia general',    cedula: 'CED-4471', activo: true },
  { id: 't2', nombre: 'Lic. M. Sandoval', esp: 'Suelo pélvico',           cedula: 'CED-5928', activo: true },
  { id: 't3', nombre: 'Lic. R. Bermúdez', esp: 'Fisioterapia pediátrica', cedula: 'CED-6310', activo: true },
  { id: 't4', nombre: 'Lic. J. Ortega',   esp: 'Terapia deportiva',       cedula: 'CED-7104', activo: true }
];
const PERFIL_BASE = {
  nombre: 'Consultorio Fisio', lema: 'Expedientes clínicos',
  logo: null, tel: '', mail: '', dir: '', turno: 't1'
};
const PALETA = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)',
  '#0E8F7A', '#C2410C', '#4F46E5', '#0369A1', '#15803D', '#A21CAF', '#B91C1C'];

/* ---------- Utilidades ---------- */
const pad = n => String(n).padStart(2, '0');
// Identificadores compatibles con Postgres (uuid), para que el mismo id sirva local y en la nube
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'ffffffff-ffff-4fff-8fff-' + Date.now().toString(16).padStart(12, '0'));
const hoy = () => new Date();
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const HOY = iso(hoy());
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

function dParse(f) { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d); }
function fFecha(f) { const d = dParse(f); return `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}`; }
function fCorta(f) { const d = dParse(f); return `${DIAS[d.getDay()]} ${d.getDate()} ${MES[d.getMonth()]}`; }
function fDur(m) {
  if (m == null) return '—';
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
function cron(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}
function inic(n) {
  return String(n).trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function hl(txt, q) {
  const t = esc(txt || '');
  if (!q) return t;
  const i = norm(t).indexOf(norm(q));
  if (i < 0) return t;
  return t.slice(0, i) + '<mark>' + t.slice(i, i + q.length) + '</mark>' + t.slice(i + q.length);
}
function tiempoRel(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

/* ---------- Datos de ejemplo ---------- */
let _s = 20260818;
const rnd = () => (_s = (_s * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = a => a[Math.floor(rnd() * a.length)];
const ent = (a, b) => Math.floor(rnd() * (b - a + 1)) + a;

function semilla() {
  const base = [
    ['María Fernanda Delgado', 34, 'Femenino', 'Lumbalgia mecánica', 'Dr. Ureña · Ortopedia', ['fisio', 'compresas', 'ultra']],
    ['Carlos Andrés Morales', 47, 'Masculino', 'Tendinopatía de hombro derecho', 'Dr. Beltrán · Traumatología', ['ondas', 'fisio', 'ultra']],
    ['Ana Lucía Rentería', 29, 'Femenino', 'Rehabilitación de suelo pélvico posparto', 'Dra. Paredes · Ginecología', ['suelo', 'fisio']],
    ['Diego Alejandro Fuentes', 8, 'Masculino', 'Retraso motor leve', 'Dra. Nava · Pediatría', ['pediatrica', 'fisio']],
    ['Rosa Elvira Cabrera', 62, 'Femenino', 'Gonartrosis bilateral', 'Dr. Ureña · Ortopedia', ['fisio', 'compresas', 'ultra']],
    ['Jorge Iván Salgado', 38, 'Masculino', 'Fascitis plantar crónica', 'Consulta directa', ['ondas', 'compresas']],
    ['Valeria Sofía Trejo', 26, 'Femenino', 'Cervicalgia postural', 'Consulta directa', ['fisio', 'ultra']],
    ['Héctor Ramón Aguilar', 55, 'Masculino', 'Postoperatorio de manguito rotador', 'Dr. Beltrán · Traumatología', ['fisio', 'ultra', 'compresas']],
    ['Camila Andrea Villalba', 31, 'Femenino', 'Incontinencia urinaria de esfuerzo', 'Dra. Paredes · Ginecología', ['suelo']],
    ['Luis Emilio Contreras', 5, 'Masculino', 'Tortícolis congénita', 'Dra. Nava · Pediatría', ['pediatrica']],
    ['Patricia Noemí Guzmán', 44, 'Femenino', 'Síndrome de túnel carpiano', 'Dr. Ureña · Ortopedia', ['ultra', 'fisio']],
    ['Sergio Antonio Peralta', 51, 'Masculino', 'Epicondilitis lateral', 'Consulta directa', ['ondas', 'ultra']],
    ['Daniela Estefanía Ríos', 23, 'Femenino', 'Esguince de tobillo grado II', 'Dr. Beltrán · Traumatología', ['fisio', 'compresas']],
    ['Ricardo Manuel Osorio', 68, 'Masculino', 'Rehabilitación post ACV', 'Dr. Lira · Neurología', ['fisio', 'compresas']]
  ];
  const notas = [
    'Buena tolerancia al ejercicio. Se progresa carga en 10 %.',
    'Disminución del dolor de 7/10 a 4/10 en escala EVA.',
    'Se refuerza pauta domiciliaria de 3 series diarias.',
    'Rango articular mejorado en 15° respecto a la sesión previa.',
    'Ligera molestia al final de la sesión; se ajusta intensidad.',
    'Paciente cumple con ejercicios en casa. Evolución favorable.',
    'Se aplica terapia manual previa a electroterapia.',
    'Se documenta fotografía de postura para control mensual.'
  ];
  const otrosTxt = ['Vendaje neuromuscular', 'Punción seca', 'Electroestimulación', 'Terapia manual miofascial',
    'Vendaje neuromuscular', 'Drenaje linfático', 'Electroestimulación', 'Crioterapia localizada'];
  const tids = TERAPEUTAS_BASE.map(t => t.id);

  // Solo 5 expedientes de ejemplo: suficientes para probar, fáciles de borrar al arrancar en serio
  const pacientes = base.slice(0, 5).map(([nombre, edad, sexo, dx, ref, favs], i) => ({
    id: 'p' + (i + 1), nombre, edad, sexo, dx, ref, favs, activo: true,
    tel: `${ent(300, 899)}-${ent(100, 999)}-${ent(1000, 9999)}`,
    correo: `${norm(nombre).split(' ')[0]}.${norm(nombre).split(' ').pop()}@ejemplo.mx`,
    autorizaCorreo: true,
    notas: pick(['Sin alergias conocidas.', 'Alergia a AINEs.', 'Hipertensión controlada.', 'Sin antecedentes relevantes.']),
    creado: Date.now() - ent(40, 400) * 864e5
  }));

  const sesiones = [];
  const hoyD = hoy();

  pacientes.forEach(p => {
    const n = ent(3, 9);
    for (let k = 0; k < n; k++) {
      const atras = ent(1, 45);
      const d = new Date(hoyD); d.setDate(d.getDate() - atras);
      if (d.getDay() === 0) continue;                     // el consultorio no abre domingo
      const servicios = [...new Set([pick(p.favs), ...(rnd() > .55 ? [pick(p.favs)] : []), ...(rnd() > .88 ? ['otros'] : [])])];
      const h = ent(8, 18), min = pick([0, 15, 30, 45]);
      const dur = ent(25, 65), espera = ent(2, 14);
      const ingreso = new Date(d); ingreso.setHours(h, min, 0, 0);
      sesiones.push({
        id: uid('s'), pid: p.id, fecha: iso(d), hora: `${pad(h)}:${pad(min)}`,
        servicios, otros: servicios.includes('otros') ? pick(otrosTxt) : '',
        notas: pick(notas), tid: pick(tids), estado: 'atendido',
        ingreso: +ingreso, inicio: +ingreso + espera * 60000,
        fin: +ingreso + (espera + dur) * 60000, durMin: dur, esperaMin: espera
      });
    }
  });

  const hoyAtendidos = [['p1', '08:30', ['fisio', 'compresas'], 42, 't1'], ['p5', '09:15', ['fisio', 'ultra'], 55, 't4'],
                        ['p3', '10:00', ['suelo'], 38, 't2'], ['p2', '11:00', ['ondas', 'ultra'], 30, 't3']];
  hoyAtendidos.forEach(([pid, hora, servicios, dur, tid]) => {
    const [h, m] = hora.split(':').map(Number);
    const ing = new Date(hoyD); ing.setHours(h, m, 0, 0);
    sesiones.push({
      id: uid('s'), pid, fecha: HOY, hora, servicios, otros: '', notas: pick(notas), tid,
      estado: 'atendido', ingreso: +ing, inicio: +ing + 5 * 60000,
      fin: +ing + (5 + dur) * 60000, durMin: dur, esperaMin: 5
    });
  });

  const ahora = Date.now();
  const pendientes = [
    ['p2', ['ondas', 'fisio'], '', 26, 11, 't1', 'Refiere dolor nocturno; valorar carga excéntrica.'],
    ['p4', ['pediatrica'], '', 14, null, 't3', 'Acude con madre. Trabajar gateo y equilibrio.'],
    ['p3', ['suelo'], '', 7, null, 't2', 'Segunda valoración de fuerza perineal.'],
    ['p5', ['fisio', 'compresas', 'otros'], 'Vendaje neuromuscular', 3, null, 't4', 'Control de edema en rodilla.']
  ];
  pendientes.forEach(([pid, servicios, otros, haceMin, atendiendo, tid, nota]) => {
    const ing = ahora - haceMin * 60000;
    const d = new Date(ing);
    sesiones.push({
      id: uid('s'), pid, fecha: HOY, hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      servicios, otros, notas: nota, tid, estado: 'pendiente',
      ingreso: ing, inicio: atendiendo ? ahora - atendiendo * 60000 : null,
      fin: null, durMin: null, esperaMin: atendiendo ? haceMin - atendiendo : null
    });
  });

  sesiones.sort((a, b) => a.ingreso - b.ingreso);
  return {
    pacientes, sesiones,
    servicios: SERVICIOS_BASE.map(s => ({ ...s })),
    terapeutas: TERAPEUTAS_BASE.map(t => ({ ...t })),
    perfil: { ...PERFIL_BASE }
  };
}

/* ---------- Estado, carga y migración ---------- */
let DB = cargar();
const ui = { vista: 'panel', tab: 'pacientes', dias: 30, q: '', admQ: '', pac: null,
  editSes: null, editPac: null, editSvc: null, editTer: null, palIdx: 0, palRes: [] };

function migrar(d) {
  d.perfil = { ...PERFIL_BASE, ...(d.perfil || {}) };
  if (!Array.isArray(d.servicios) || !d.servicios.length) d.servicios = SERVICIOS_BASE.map(s => ({ ...s }));
  if (!Array.isArray(d.terapeutas) || !d.terapeutas.length) {
    const nombres = [...new Set(d.sesiones.map(s => s.terapeuta).filter(Boolean))];
    d.terapeutas = nombres.length
      ? nombres.map((n, i) => ({ id: 't' + (i + 1), nombre: n, esp: '', cedula: '', activo: true }))
      : TERAPEUTAS_BASE.map(t => ({ ...t }));
  }
  d.pacientes.forEach(p => { if (p.activo === undefined) p.activo = true; });
  d.sesiones.forEach(s => {
    if (!s.tid) {
      const t = d.terapeutas.find(x => x.nombre === s.terapeuta) || d.terapeutas[0];
      s.tid = t ? t.id : null;
    }
    delete s.terapeuta;
    if (!Array.isArray(s.servicios)) s.servicios = [];
  });
  return d;
}
function cargar() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.pacientes) && Array.isArray(d.sesiones)) return migrar(d);
    }
  } catch (e) { /* datos corruptos: se re-siembra */ }
  const d = semilla();
  guardar(d);
  return d;
}
function guardar(d = DB) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* modo privado o sin espacio */ }
}

/* ---------- Accesos a catálogos ---------- */
const pacDe = id => DB.pacientes.find(p => p.id === id);
const svc = id => DB.servicios.find(s => s.id === id);
const svcActivos = () => DB.servicios.filter(s => s.activo !== false);
const tera = id => DB.terapeutas.find(t => t.id === id);
const teraActivos = () => DB.terapeutas.filter(t => t.activo !== false);
const pacActivos = () => DB.pacientes.filter(p => p.activo !== false);
const nombreSvc = id => (svc(id) || {}).nombre || 'Servicio retirado';
const colorSvc = id => (svc(id) || {}).color || 'var(--ink-3)';
const nombreTera = id => (tera(id) || {}).nombre || 'Sin asignar';

/* ---------- Selecciones y métricas ---------- */
function enPeriodo() {
  if (!ui.dias) return DB.sesiones;
  const lim = new Date(); lim.setDate(lim.getDate() - ui.dias + 1); lim.setHours(0, 0, 0, 0);
  return DB.sesiones.filter(s => +dParse(s.fecha) >= +lim);
}
function periodoAnterior() {
  if (!ui.dias) return [];
  const fin = new Date(); fin.setDate(fin.getDate() - ui.dias); fin.setHours(23, 59, 59, 0);
  const ini = new Date(); ini.setDate(ini.getDate() - ui.dias * 2 + 1); ini.setHours(0, 0, 0, 0);
  return DB.sesiones.filter(s => { const f = +dParse(s.fecha); return f >= +ini && f <= +fin; });
}
const atendidas = arr => arr.filter(s => s.estado === 'atendido');
const pendientesHoy = () => DB.sesiones.filter(s => s.estado === 'pendiente');
const sesionesDe = pid => DB.sesiones.filter(s => s.pid === pid).sort((a, b) => b.ingreso - a.ingreso);
const usosSvc = id => DB.sesiones.filter(s => s.servicios.includes(id)).length;
const sesionesTera = id => DB.sesiones.filter(s => s.tid === id);

function conteoServicios(arr) {
  const c = Object.fromEntries(DB.servicios.map(s => [s.id, 0]));
  arr.forEach(s => s.servicios.forEach(id => { if (c[id] != null) c[id]++; }));
  return c;
}
function conteoOtros(arr) {
  const m = new Map();
  arr.filter(s => s.otros && s.otros.trim()).forEach(s => {
    const k = norm(s.otros);
    const e = m.get(k) || { txt: s.otros.trim(), n: 0, min: 0 };
    e.n++; e.min += s.durMin || 0;
    m.set(k, e);
  });
  return [...m.values()].sort((a, b) => b.n - a.n);
}
function serieDiaria(dias) {
  const out = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const f = iso(d);
    const ss = DB.sesiones.filter(s => s.fecha === f);
    out.push({ f, dia: d, total: ss.length, atend: ss.filter(s => s.estado === 'atendido').length,
      min: ss.reduce((a, s) => a + (s.durMin || 0), 0) });
  }
  return out;
}
function statsPaciente(pid) {
  const ss = sesionesDe(pid);
  const at = atendidas(ss);
  const min = at.reduce((a, s) => a + (s.durMin || 0), 0);
  return { ss, visitas: at.length, pend: ss.length - at.length, min,
    prom: at.length ? min / at.length : 0,
    ultima: ss[0] ? ss[0].fecha : null, servicios: conteoServicios(ss) };
}

/* ---------- Animación de cifras ---------- */
function setNum(el, val, fmt = v => Math.round(v).toLocaleString('es-MX')) {
  const de = el._v ?? 0;
  if (de === val) { el.textContent = fmt(val); el._v = val; return; }
  el._v = val;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(val); return; }
  const t0 = performance.now(), dur = 900;
  (function paso(t) {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = fmt(de + (val - de) * (1 - Math.pow(1 - k, 4)));
    if (k < 1) requestAnimationFrame(paso);
    else el.textContent = fmt(val);
  })(t0);
}
function flash(el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
function sparkPath(vals, w = 220, h = 36) {
  const max = Math.max(1, ...vals), n = vals.length;
  const pts = vals.map((v, i) => [i * (w / (n - 1 || 1)), h - 4 - (v / max) * (h - 10)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return { linea: d, area: `${d} L ${w} ${h} L 0 ${h} Z` };
}
function toast(html) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span class="ic"><svg><use href="#i-check"/></svg></span><span>${html}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 3200);
}
const etiquetaSvc = (id, otros) =>
  `<span class="tag" style="--c:${colorSvc(id)}"><span class="dot"></span>${
    (svc(id) || {}).abierto && otros ? esc(otros) : esc(nombreSvc(id))}</span>`;

/* =============================================================
   VISTA: PANEL
   ============================================================= */
function renderPanel() {
  const per = enPeriodo(), at = atendidas(per), ant = atendidas(periodoAnterior());
  const pend = pendientesHoy();
  const minTot = at.reduce((a, s) => a + (s.durMin || 0), 0);
  const prom = at.length ? minTot / at.length : 0;
  const promAnt = ant.length ? ant.reduce((a, s) => a + (s.durMin || 0), 0) / ant.length : 0;
  const activos = new Set(per.map(s => s.pid)).size;
  const espera = pend.filter(s => !s.inicio);
  const esperaProm = espera.length
    ? espera.reduce((a, s) => a + (Date.now() - s.ingreso) / 60000, 0) / espera.length : 0;
  const serie = serieDiaria(Math.min(ui.dias || 14, 30));
  const archivados = DB.pacientes.length - pacActivos().length;

  const delta = (a, b) => {
    if (!ui.dias || !b) return '';
    const p = Math.round(((a - b) / b) * 100);
    return `<span class="chip ${p >= 0 ? 'up' : 'dn'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
  };

  const tarjetas = [
    { k: 'pac', ic: 'i-users', lb: 'Pacientes en expediente', v: pacActivos().length, u: '',
      sub: `<span class="chip">${activos} activos en el periodo</span>${
        archivados ? `<span class="chip">${archivados} archivados</span>` : ''}`, serie: serie.map(d => d.total) },
    { k: 'vis', ic: 'i-pulse', lb: 'Visitas atendidas', v: at.length, u: '',
      sub: `${delta(at.length, ant.length)}<span>vs. periodo anterior</span>`, serie: serie.map(d => d.atend) },
    { k: 'pen', ic: 'i-hourglass', lb: 'Pendientes en atender', v: pend.length, u: '',
      sub: `<span class="chip ${espera.length ? 'dn' : ''}">Espera prom. ${Math.round(esperaProm)} min</span>`,
      serie: serie.map(d => d.total - d.atend) },
    { k: 'tie', ic: 'i-clock', lb: 'Tiempo promedio de atención', v: prom, u: 'min',
      sub: `${delta(prom, promAnt)}<span>${fDur(minTot)} acumulados</span>`, serie: serie.map(d => d.min) }
  ];

  const cont = $('#kpis');
  if (!cont.children.length) {
    cont.innerHTML = tarjetas.map(t => `
      <article class="kpi" data-k="${t.k}">
        <div class="k-top"><span class="k-ic"><svg><use href="#${t.ic}"/></svg></span><span class="k-lb">${t.lb}</span></div>
        <div class="k-v"><span class="k-n num" data-n>0</span><span class="k-u">${t.u}</span></div>
        <div class="k-sub" data-sub></div>
        <div class="spark" data-spark></div>
      </article>`).join('');
  }
  tarjetas.forEach(t => {
    const card = cont.querySelector(`[data-k="${t.k}"]`);
    const n = card.querySelector('[data-n]'), prev = n._v;
    setNum(n, t.v, v => t.k === 'tie' ? v.toFixed(0) : Math.round(v).toLocaleString('es-MX'));
    if (prev !== undefined && prev !== t.v) flash(n);
    card.querySelector('[data-sub]').innerHTML = t.sub;
    const p = sparkPath(t.serie);
    card.querySelector('[data-spark]').innerHTML =
      `<svg viewBox="0 0 220 36" preserveAspectRatio="none"><path class="ar" d="${p.area}"/><path class="ln" d="${p.linea}"/></svg>`;
  });

  // --- KPIs por servicio (se reconstruye si cambió el catálogo) ---
  const cs = conteoServicios(per);
  const totalAplic = Object.values(cs).reduce((a, b) => a + b, 0) || 1;
  const maxAplic = Math.max(1, ...Object.values(cs));
  const grid = $('#svc-grid');
  const firma = DB.servicios.map(s => s.id + s.color).join('|');
  if (grid.dataset.firma !== firma) {
    grid.dataset.firma = firma;
    grid.innerHTML = DB.servicios.map(s => `
      <article class="svc" data-s="${s.id}" style="--c:${s.color}">
        <div class="s-h"><span class="dot"></span><span class="s-n">${esc(s.nombre)}</span></div>
        <div class="s-v"><span class="s-num num" data-n>0</span><span class="s-pct" data-pct></span></div>
        <div class="bar"><i data-bar></i></div>
        <div class="s-meta" data-meta></div>
      </article>`).join('');
  }
  DB.servicios.forEach(s => {
    const card = grid.querySelector(`[data-s="${s.id}"]`);
    if (!card) return;
    const n = card.querySelector('[data-n]'), prev = n._v;
    setNum(n, cs[s.id]);
    if (prev !== undefined && prev !== cs[s.id]) flash(n);
    card.querySelector('[data-pct]').textContent = `${Math.round((cs[s.id] / totalAplic) * 100)}%`;
    card.querySelector('[data-bar]').style.width = `${(cs[s.id] / maxAplic) * 100}%`;
    const pacs = new Set(per.filter(x => x.servicios.includes(s.id)).map(x => x.pid)).size;
    card.querySelector('[data-meta]').textContent = s.abierto
      ? `${conteoOtros(per).length} detalles distintos`
      : `${pacs} paciente${pacs === 1 ? '' : 's'}${s.activo === false ? ' · desactivado' : ''}`;
  });
  $('#svc-hint').textContent = `${totalAplic} aplicaciones · ${ui.dias ? 'últimos ' + ui.dias + ' días' : 'histórico completo'}`;

  // --- Barras por día ---
  const b = serie.slice(-14);
  const maxB = Math.max(1, ...b.map(d => d.total));
  $('#bars-sub').textContent = `Sesiones de los últimos ${b.length} días`;
  $('#bars').innerHTML = b.map(d => `
    <div class="b ${d.f === HOY ? 'today' : ''}" title="${fCorta(d.f)}: ${d.total} sesiones">
      <em>${d.total || ''}</em>
      <i style="height:0" data-h="${(d.total / maxB) * 100}"></i>
      <span>${d.dia.getDate()}</span>
    </div>`).join('');
  requestAnimationFrame(() => $$('#bars i').forEach(i => i.style.height = i.dataset.h + '%'));

  // --- Otros ---
  const otros = conteoOtros(per);
  const maxO = Math.max(1, ...otros.map(o => o.n));
  const filasOtros = otros.length ? otros.map(o => `
    <div class="row-i">
      <div class="av" style="background:color-mix(in srgb,var(--s7) 16%,transparent);color:var(--s7)">${o.n}</div>
      <div class="t"><b>${esc(o.txt)}</b><span>${fDur(o.min)} de atención asociada</span></div>
      <div class="r"><div class="meter"><div class="track"><i style="width:${(o.n / maxO) * 100}%"></i></div></div></div>
    </div>`).join('') : '<div class="empty">Aún no se registran servicios en el campo abierto.</div>';
  $('#otros-list').innerHTML = filasOtros;
  $('#otros-list-2').innerHTML = filasOtros;

  // --- Actividad ---
  const act = [...DB.sesiones].sort((a, b2) => (b2.fin || b2.inicio || b2.ingreso) - (a.fin || a.inicio || a.ingreso)).slice(0, 7);
  $('#activity').innerHTML = act.map(s => {
    const p = pacDe(s.pid); if (!p) return '';
    const servs = s.servicios.map(nombreSvc).join(' · ');
    return `<div class="row-i" data-pid="${p.id}" style="cursor:pointer">
      <div class="av">${inic(p.nombre)}</div>
      <div class="t"><b>${esc(p.nombre)}</b><span>${esc(servs)}${s.otros ? ' · ' + esc(s.otros) : ''} · ${esc(nombreTera(s.tid))}</span></div>
      <div class="r">${s.estado === 'atendido'
        ? `<span class="chip up">${fDur(s.durMin)}</span>`
        : '<span class="chip dn">Pendiente</span>'}<br>${tiempoRel(s.fin || s.inicio || s.ingreso)}</div>
    </div>`;
  }).join('');
}

/* =============================================================
   VISTA: KANBAN
   ============================================================= */
function cardHTML(s) {
  const p = pacDe(s.pid); if (!p) return '';
  const tags = s.servicios.map(id => etiquetaSvc(id, s.otros)).join('');
  let timer, acciones;
  if (s.estado === 'pendiente') {
    if (s.inicio) {
      timer = `<span class="timer live" data-live="atencion" data-t="${s.inicio}"><span class="pulse"></span>En atención ${cron(Date.now() - s.inicio)}</span>`;
      acciones = `<button class="ibtn go" data-act="fin" data-id="${s.id}" title="Marcar como atendido"><svg><use href="#i-arrow"/></svg></button>`;
    } else {
      timer = `<span class="timer" data-live="espera" data-t="${s.ingreso}">En espera ${fDur((Date.now() - s.ingreso) / 60000)}</span>`;
      acciones = `<button class="ibtn go" data-act="iniciar" data-id="${s.id}" title="Iniciar atención"><svg><use href="#i-play"/></svg></button>
                  <button class="ibtn go" data-act="fin" data-id="${s.id}" title="Marcar como atendido"><svg><use href="#i-arrow"/></svg></button>`;
    }
  } else {
    timer = `<span class="timer ok"><svg style="width:12px;height:12px"><use href="#i-check"/></svg>${fDur(s.durMin)} de atención</span>`;
    acciones = `<button class="ibtn go" data-act="ses-mail" data-id="${s.id}" title="Enviar ficha al paciente"><svg><use href="#i-mail"/></svg></button>
                <button class="ibtn" data-act="volver" data-id="${s.id}" title="Regresar a pendiente"><svg><use href="#i-back"/></svg></button>`;
  }
  acciones += `<button class="ibtn" data-act="editar" data-id="${s.id}" title="Editar sesión"><svg><use href="#i-edit"/></svg></button>`;
  return `<article class="kcard" data-id="${s.id}" data-pid="${p.id}">
    <div class="kc-h">
      <div class="av">${inic(p.nombre)}</div>
      <div class="kc-n"><b>${esc(p.nombre)}</b><span>${s.hora} · ${esc(nombreTera(s.tid))}</span></div>
      <span class="grip"><svg><use href="#i-grip"/></svg></span>
    </div>
    <div class="tags">${tags}</div>
    <div class="kc-f">${timer}<span class="kc-act">${acciones}</span></div>
  </article>`;
}

function renderKanban() {
  const hoySes = DB.sesiones.filter(s => s.fecha === HOY || s.estado === 'pendiente');
  const pend = hoySes.filter(s => s.estado === 'pendiente').sort((a, b) => a.ingreso - b.ingreso);
  const done = hoySes.filter(s => s.estado === 'atendido').sort((a, b) => (b.fin || 0) - (a.fin || 0));

  $('#stack-pendiente').innerHTML = pend.map(cardHTML).join('') ||
    '<div class="empty">Sin pacientes en espera. Registra una sesión para comenzar.</div>';
  $('#stack-atendido').innerHTML = done.map(cardHTML).join('') ||
    '<div class="empty">Arrastra una tarjeta hasta aquí para cerrar la atención.</div>';
  $('#n-pendiente').textContent = pend.length;
  $('#n-atendido').textContent = done.length;

  const minHoy = done.reduce((a, s) => a + (s.durMin || 0), 0);
  const promHoy = done.length ? minHoy / done.length : 0;
  const esperas = DB.sesiones.filter(s => s.esperaMin != null && s.fecha === HOY);
  const esperaProm = esperas.length ? esperas.reduce((a, s) => a + s.esperaMin, 0) / esperas.length : 0;
  $('#agg-pendiente').textContent = pend.length ? `${pend.filter(s => s.inicio).length} en curso` : '';
  $('#agg-atendido').textContent = done.length ? fDur(minHoy) : '';

  const minis = [
    ['Atendidos hoy', done.length, ''],
    ['Tiempo brindado hoy', minHoy, 'min'],
    ['Promedio por sesión', Math.round(promHoy), 'min'],
    ['Espera promedio', Math.round(esperaProm), 'min']
  ];
  const strip = $('#kb-strip');
  if (!strip.children.length) {
    strip.innerHTML = minis.map(m => `<div class="kb-mini"><div class="l">${m[0]}</div>
      <div class="v"><span class="num" data-n>0</span> <small>${m[2]}</small></div></div>`).join('');
  }
  $$('#kb-strip [data-n]').forEach((el, i) => {
    const prev = el._v;
    setNum(el, minis[i][1]);
    if (prev !== undefined && prev !== minis[i][1]) flash(el);
  });

  $('#nav-pend').textContent = pendientesHoy().length;
  actualizarTimers();
}

function actualizarTimers() {
  $$('[data-live]').forEach(el => {
    const t = +el.dataset.t;
    if (el.dataset.live === 'atencion') el.innerHTML = `<span class="pulse"></span>En atención ${cron(Date.now() - t)}`;
    else el.textContent = `En espera ${fDur((Date.now() - t) / 60000)}`;
  });
}
setInterval(() => { if (ui.vista === 'kanban') actualizarTimers(); }, 1000);

/* ---------- Cambios de estado ---------- */
function mover(id, estado, silencio) {
  const s = DB.sesiones.find(x => x.id === id); if (!s || s.estado === estado) return;
  if (estado === 'atendido') {
    // Si nunca se pulsó "Iniciar", el tiempo brindado se cuenta desde que entró al tablero.
    if (!s.inicio) { s.inicio = s.ingreso; s.esperaMin = 0; }
    s.fin = Date.now();
    s.durMin = Math.max(1, Math.round((s.fin - s.inicio) / 60000));
    s.estado = 'atendido';
    if (!silencio) toast(`<b>${esc(pacDe(s.pid).nombre)}</b> atendido · <b>${fDur(s.durMin)}</b> de atención registrados`);
  } else {
    s.estado = 'pendiente'; s.fin = null; s.durMin = null; s.inicio = null; s.esperaMin = null;
    if (!silencio) toast('Sesión devuelta a <b>pendiente en atender</b>');
  }
  guardar(); pintar(id);
  sincronizar(() => nube.guardarSesion(s), 'el cambio de estado');
}
function iniciar(id) {
  const s = DB.sesiones.find(x => x.id === id); if (!s || s.inicio) return;
  s.inicio = Date.now();
  s.esperaMin = Math.max(0, Math.round((s.inicio - s.ingreso) / 60000));
  guardar();
  toast(`Cronómetro iniciado para <b>${esc(pacDe(s.pid).nombre)}</b> · esperó ${fDur(s.esperaMin)}`);
  pintar(id);
  sincronizar(() => nube.guardarSesion(s), 'el inicio de atención');
}

/* ---------- FLIP: reordena con animación ---------- */
function pintar(destacar) {
  const antes = new Map($$('.kcard').map(c => [c.dataset.id, c.getBoundingClientRect()]));
  renderTodo();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $$('.kcard').forEach(c => {
      const a = antes.get(c.dataset.id); if (!a) return;
      const b = c.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      c.style.transition = 'none';
      c.style.transform = `translate(${dx}px,${dy}px)`;
      requestAnimationFrame(() => {
        c.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1)';
        c.style.transform = '';
      });
    });
  }
  if (destacar) {
    const el = $(`.kcard[data-id="${destacar}"]`);
    if (el) { el.classList.add('landed'); setTimeout(() => el.classList.remove('landed'), 800); }
  }
}

/* ---------- Arrastre con puntero ---------- */
let drag = null;
function dragStart(e) {
  if (e.button !== undefined && e.button !== 0) return;
  const card = e.target.closest('.kcard');
  if (!card || e.target.closest('button')) return;
  const r = card.getBoundingClientRect();
  drag = { card, id: card.dataset.id, pid: card.dataset.pid, x0: e.clientX, y0: e.clientY,
    ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, h: r.height, activo: false, ph: null };
  window.addEventListener('pointermove', dragMove);
  window.addEventListener('pointerup', dragEnd, { once: true });
}
function dragMove(e) {
  if (!drag) return;
  if (!drag.activo) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
    drag.activo = true;
    const ph = document.createElement('div');
    ph.className = 'ph';
    ph.style.height = drag.h + 'px';
    drag.card.parentNode.insertBefore(ph, drag.card);
    drag.ph = ph;
    drag.card.style.setProperty('--w', drag.w + 'px');
    drag.card.classList.add('drag');
    document.body.style.userSelect = 'none';
  }
  drag.card.style.left = (e.clientX - drag.ox) + 'px';
  drag.card.style.top = (e.clientY - drag.oy) + 'px';

  const bajo = document.elementFromPoint(e.clientX, e.clientY);
  const col = bajo && bajo.closest ? bajo.closest('.col') : null;
  $$('.col').forEach(c => c.classList.toggle('over', c === col));
  if (col) {
    const stack = col.querySelector('.stack');
    const vacio = stack.querySelector('.empty');
    if (vacio) vacio.remove();
    const hermanos = [...stack.children].filter(n => n !== drag.ph && n !== drag.card);
    let ref = null;
    for (const n of hermanos) {
      const r = n.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) { ref = n; break; }
    }
    if (drag.ph.parentNode !== stack || drag.ph.nextSibling !== ref) stack.insertBefore(drag.ph, ref);
  }
}
function dragEnd() {
  window.removeEventListener('pointermove', dragMove);
  if (!drag) return;
  const d = drag; drag = null;
  document.body.style.userSelect = '';
  if (!d.activo) { abrirPaciente(d.pid); return; }        // fue un clic: abre expediente
  const destino = d.ph.closest('.col');
  d.card.classList.remove('drag');
  d.card.style.left = d.card.style.top = '';
  $$('.col').forEach(c => c.classList.remove('over'));
  const estado = destino ? destino.dataset.col : null;
  const s = DB.sesiones.find(x => x.id === d.id);
  d.ph.remove();
  if (estado && s && estado !== s.estado) mover(d.id, estado);
  else pintar(d.id);
}

/* =============================================================
   VISTA: PACIENTES
   ============================================================= */
function coincide(p, q) {
  if (!q) return true;
  const n = norm(q);
  if (norm(p.nombre).includes(n) || norm(p.dx).includes(n) || String(p.tel).includes(q) || norm(p.ref || '').includes(n)) return true;
  return DB.sesiones.some(s => s.pid === p.id && (
    norm(s.notas || '').includes(n) || norm(s.otros || '').includes(n) ||
    s.servicios.some(id => norm(nombreSvc(id)).includes(n))));
}
function renderPacientes() {
  const q = ui.q.trim();
  const lista = pacActivos().filter(p => coincide(p, q))
    .map(p => ({ p, st: statsPaciente(p.id) }))
    .sort((a, b) => (b.st.ultima || '').localeCompare(a.st.ultima || ''));
  const maxMin = Math.max(1, ...lista.map(x => x.st.min));

  $('#tbody').innerHTML = lista.length ? lista.map(({ p, st }) => {
    const top = Object.entries(st.servicios).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<tr data-pid="${p.id}">
      <td><div class="pname"><div class="av">${inic(p.nombre)}</div>
        <div><b>${hl(p.nombre, q)}</b><span>${p.edad} años · ${p.sexo} · ${esc(p.tel)}</span></div></div></td>
      <td>${hl(p.dx, q)}</td>
      <td><div class="tags">${top.map(([id, n]) =>
        `<span class="tag" style="--c:${colorSvc(id)}"><span class="dot"></span>${esc(nombreSvc(id))} ${n}</span>`).join('')
        || '<span style="color:var(--ink-4)">—</span>'}</div></td>
      <td class="r"><b>${st.visitas}</b>${st.pend ? ` <span class="chip dn">${st.pend} pend.</span>` : ''}</td>
      <td class="r"><div class="meter"><span>${fDur(st.min)}</span><div class="track"><i style="width:${(st.min / maxMin) * 100}%"></i></div></div></td>
      <td class="r">${st.ultima ? fCorta(st.ultima) : '—'}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="6"><div class="empty">Sin resultados para “${esc(q)}”.</div></td></tr>`;

  $('#pac-hint').textContent = q
    ? `${lista.length} de ${pacActivos().length} expedientes coinciden con “${q}”`
    : `${pacActivos().length} expedientes activos · ${DB.sesiones.length} sesiones registradas`;
  $('#nav-pac').textContent = pacActivos().length;
}

/* =============================================================
   VISTA: SERVICIOS (indicadores)
   ============================================================= */
function renderServicios() {
  const per = enPeriodo();
  const cs = conteoServicios(per);
  const total = Object.values(cs).reduce((a, b) => a + b, 0) || 1;
  $('#tbody-svc').innerHTML = DB.servicios.map(s => {
    const ss = per.filter(x => x.servicios.includes(s.id));
    const at = atendidas(ss);
    const min = at.reduce((a, x) => a + (x.durMin || 0), 0);
    const pacs = new Set(ss.map(x => x.pid)).size;
    return `<tr style="cursor:default">
      <td><div class="pname"><div class="av" style="background:color-mix(in srgb,${s.color} 16%,transparent);color:${s.color}">
        <svg style="width:15px;height:15px"><use href="#i-pulse"/></svg></div>
        <div><b>${esc(s.nombre)}</b><span>${s.abierto ? 'campo abierto' : 'servicio del catálogo'}${
          s.activo === false ? ' · desactivado' : ''}</span></div></div></td>
      <td class="r"><b>${cs[s.id]}</b></td>
      <td class="r"><div class="meter"><span>${Math.round((cs[s.id] / total) * 100)}%</span>
        <div class="track"><i style="width:${(cs[s.id] / total) * 100}%;background:${s.color}"></i></div></div></td>
      <td class="r">${pacs}</td>
      <td class="r">${fDur(min)}</td>
      <td class="r">${at.length ? fDur(min / at.length) : '—'}</td>
    </tr>`;
  }).join('');
  $('#svc2-hint').textContent = `${total} aplicaciones en ${ui.dias ? 'los últimos ' + ui.dias + ' días' : 'el histórico'}`;
}

/* =============================================================
   VISTA: ADMINISTRACIÓN
   ============================================================= */
function renderAdmin() {
  renderAdmPacientes();
  renderAdmServicios();
  renderAdmTerapeutas();
  renderPerfil();
  renderAdmDatos();
}

/* ---------- Perfil del consultorio (identidad y logo) ---------- */
function renderPerfil() {
  const pf = DB.perfil;
  $('#pf-nombre').value = pf.nombre || '';
  $('#pf-lema').value = pf.lema || '';
  $('#pf-tel').value = pf.tel || '';
  $('#pf-mail').value = pf.mail || '';
  $('#pf-dir').value = pf.dir || '';
  $('#pf-turno').innerHTML = teraActivos().map(t =>
    `<option value="${t.id}">${esc(t.nombre)}${t.esp ? ' — ' + esc(t.esp) : ''}</option>`).join('')
    || '<option value="">Sin fisioterapeutas activos</option>';
  if (pf.turno) $('#pf-turno').value = pf.turno;
  $('#pf-prev').innerHTML = pf.logo
    ? `<img src="${pf.logo}" alt="Logo del consultorio">`
    : '<svg><use href="#i-pulse"/></svg>';
  $('#pf-estado').textContent = pf.logo ? 'Logo cargado' : 'Sin logo cargado';
  $('#pf-quitar').hidden = !pf.logo;
  renderMarca();
}
function renderMarca() {
  const pf = DB.perfil;
  const marca = $('.mark');
  marca.classList.toggle('limpio', !!pf.logo);
  marca.innerHTML = pf.logo
    ? `<img src="${pf.logo}" alt="">`
    : '<svg><use href="#i-pulse"/></svg>';
  $('.brand b').textContent = pf.nombre || 'Consultorio Fisio';
  $('.brand span').textContent = pf.lema || 'Expedientes clínicos';
  const t = tera(pf.turno) || teraActivos()[0];
  $('.who .av').textContent = t ? inic(t.nombre) : '—';
  $('.who b').textContent = t ? t.nombre : 'Sin asignar';
  $('.who span').textContent = t ? (t.esp || 'Fisioterapeuta') : 'Configura tu equipo';
  document.title = `${pf.nombre || 'Consultorio Fisio'} · Panel de expedientes`;
}
function guardarPerfil() {
  Object.assign(DB.perfil, {
    nombre: $('#pf-nombre').value.trim() || 'Consultorio Fisio',
    lema: $('#pf-lema').value.trim(),
    tel: $('#pf-tel').value.trim(),
    mail: $('#pf-mail').value.trim(),
    dir: $('#pf-dir').value.trim(),
    turno: $('#pf-turno').value || null
  });
  guardar();
  renderPerfil();
  sincronizar(() => nube.guardarPerfil(DB.perfil), 'el perfil');
  toast('Perfil del consultorio actualizado');
}
function cargarLogo(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) { toast('Elige un archivo de imagen'); return; }
  if (file.size > 500 * 1024) { toast('La imagen pesa más de 500 KB: usa una más ligera'); return; }
  const fr = new FileReader();
  fr.onload = () => {
    DB.perfil.logo = fr.result;
    try {
      guardar();
      renderPerfil();
      sincronizar(() => nube.guardarPerfil(DB.perfil), 'el logo');
      toast('Logo actualizado');
    } catch (e) {
      DB.perfil.logo = null;
      toast('No hubo espacio para guardar el logo');
    }
  };
  fr.onerror = () => toast('No se pudo leer la imagen');
  fr.readAsDataURL(file);
}

function renderAdmPacientes() {
  const q = ui.admQ.trim(), n = norm(q);
  const lista = DB.pacientes
    .filter(p => !q || norm(p.nombre).includes(n) || norm(p.dx).includes(n))
    .map(p => ({ p, st: statsPaciente(p.id) }));

  $('#adm-pac-tbody').innerHTML = lista.length ? lista.map(({ p, st }) => `
    <tr>
      <td><div class="pname"><div class="av">${inic(p.nombre)}</div>
        <div><b>${hl(p.nombre, q)}</b><span>${p.edad} años · ${p.sexo} · ${esc(p.tel)}</span></div></div></td>
      <td>${hl(p.dx, q)}</td>
      <td class="r">${st.ss.length}</td>
      <td class="r">${fDur(st.min)}</td>
      <td><span class="badge ${p.activo === false ? 'off' : ''}">${p.activo === false ? 'Archivado' : 'Activo'}</span></td>
      <td>
        <div class="acciones">
          <button class="ibtn" data-act="pac-ver" data-id="${p.id}" title="Ver expediente"><svg><use href="#i-doc"/></svg></button>
          <button class="ibtn" data-act="pac-edit" data-id="${p.id}" title="Editar datos"><svg><use href="#i-edit"/></svg></button>
          <button class="ibtn" data-act="pac-mail" data-id="${p.id}" title="Enviar ficha por correo"><svg><use href="#i-mail"/></svg></button>
          <button class="ibtn" data-act="pac-exp" data-id="${p.id}" title="Exportar expediente"><svg><use href="#i-down"/></svg></button>
          <button class="ibtn" data-act="pac-print" data-id="${p.id}" title="Imprimir expediente"><svg><use href="#i-print"/></svg></button>
          <button class="ibtn" data-act="pac-arch" data-id="${p.id}" title="${p.activo === false ? 'Reactivar' : 'Archivar'}"><svg><use href="#i-box"/></svg></button>
          <button class="ibtn danger" data-act="pac-del" data-id="${p.id}" title="Eliminar expediente"><svg><use href="#i-trash"/></svg></button>
        </div>
      </td>
    </tr>`).join('') : `<tr><td colspan="6"><div class="empty">Sin coincidencias.</div></td></tr>`;

  $('#adm-pac-hint').textContent =
    `${DB.pacientes.length} expedientes · ${pacActivos().length} activos`;
}

function renderAdmServicios() {
  $('#adm-svc-list').innerHTML = DB.servicios.map(s => {
    const usos = usosSvc(s.id);
    return `<div class="adm-row ${s.activo === false ? 'off' : ''}" style="--c:${s.color}">
      <div class="swatch"><svg><use href="#i-pulse"/></svg></div>
      <div class="info">
        <b>${esc(s.nombre)}</b>
        <span>${s.abierto ? 'Campo abierto: pide un detalle escrito' : 'Servicio del catálogo'}</span>
      </div>
      <div class="stat"><b>${usos}</b>aplicaciones</div>
      <span class="badge ${s.activo === false ? 'off' : ''}">${s.activo === false ? 'Desactivado' : 'Disponible'}</span>
      <div class="acciones">
        <button class="ibtn" data-act="svc-edit" data-id="${s.id}" title="Editar"><svg><use href="#i-edit"/></svg></button>
        <button class="ibtn" data-act="svc-toggle" data-id="${s.id}" title="${s.activo === false ? 'Activar' : 'Desactivar'}"><svg><use href="#i-box"/></svg></button>
        <button class="ibtn danger" data-act="svc-del" data-id="${s.id}" title="Eliminar"><svg><use href="#i-trash"/></svg></button>
      </div>
    </div>`;
  }).join('');
}

function renderAdmTerapeutas() {
  $('#adm-ter-list').innerHTML = DB.terapeutas.map(t => {
    const ss = sesionesTera(t.id);
    const min = atendidas(ss).reduce((a, s) => a + (s.durMin || 0), 0);
    return `<div class="adm-row ${t.activo === false ? 'off' : ''}">
      <div class="swatch">${inic(t.nombre)}</div>
      <div class="info">
        <b>${esc(t.nombre)}</b>
        <span>${esc(t.esp || 'Sin especialidad registrada')}${t.cedula ? ' · ' + esc(t.cedula) : ''}</span>
      </div>
      <div class="stat"><b>${atendidas(ss).length}</b>sesiones</div>
      <div class="stat"><b>${fDur(min)}</b>atención</div>
      <span class="badge ${t.activo === false ? 'off' : ''}">${t.activo === false ? 'Inactivo' : 'Activo'}</span>
      <div class="acciones">
        <button class="ibtn" data-act="ter-edit" data-id="${t.id}" title="Editar"><svg><use href="#i-edit"/></svg></button>
        <button class="ibtn" data-act="ter-toggle" data-id="${t.id}" title="${t.activo === false ? 'Activar' : 'Desactivar'}"><svg><use href="#i-box"/></svg></button>
        <button class="ibtn danger" data-act="ter-del" data-id="${t.id}" title="Eliminar"><svg><use href="#i-trash"/></svg></button>
      </div>
    </div>`;
  }).join('');
}

function renderAdmDatos() {
  const peso = Math.max(1, Math.round(JSON.stringify(DB).length / 1024));
  const minis = [
    ['Pacientes', DB.pacientes.length, ''],
    ['Sesiones', DB.sesiones.length, ''],
    ['Servicios', DB.servicios.length, ''],
    ['Tamaño del respaldo', peso, 'KB']
  ];
  $('#adm-stats').innerHTML = minis.map(m => `<div class="kb-mini"><div class="l">${m[0]}</div>
    <div class="v"><span class="num">${m[1].toLocaleString('es-MX')}</span> <small>${m[2]}</small></div></div>`).join('');
}

/* =============================================================
   DRAWER: expediente
   ============================================================= */
function abrirPaciente(pid, resaltar) {
  const p = pacDe(pid); if (!p) return;
  ui.pac = pid;
  const st = statsPaciente(pid);
  $('#dr-av').textContent = inic(p.nombre);
  $('#dr-name').textContent = p.nombre;
  $('#dr-meta').innerHTML = `${p.edad} años · ${p.sexo} · ${esc(p.tel)} &nbsp;·&nbsp; expediente desde ${
    fFecha(iso(new Date(p.creado)))}${p.activo === false ? ' &nbsp;·&nbsp; <b>archivado</b>' : ''}`;

  const top = Object.entries(st.servicios).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const maxS = Math.max(1, ...top.map(t => t[1]));

  $('#dr-body').innerHTML = `
    <div class="adm-acts" style="margin-bottom:18px">
      <button class="btn pri sm" data-nueva="${p.id}"><svg><use href="#i-plus"/></svg> Nueva sesión</button>
      <button class="btn ghost sm" data-act="pac-edit" data-id="${p.id}"><svg><use href="#i-edit"/></svg> Editar datos</button>
      <button class="btn ghost sm" data-act="pac-mail" data-id="${p.id}"><svg><use href="#i-mail"/></svg> Enviar ficha</button>
      <button class="btn ghost sm" data-act="pac-wapp" data-id="${p.id}"><svg><use href="#i-wapp"/></svg> WhatsApp</button>
      <button class="btn ghost sm" data-act="pac-exp" data-id="${p.id}"><svg><use href="#i-down"/></svg> Exportar</button>
      <button class="btn ghost sm" data-act="pac-print" data-id="${p.id}"><svg><use href="#i-print"/></svg> Imprimir</button>
    </div>

    <div class="dr-kpis">
      <div><div class="l">Visitas</div><div class="v">${st.visitas}</div></div>
      <div><div class="l">Tiempo total</div><div class="v">${Math.round(st.min)} <small>min</small></div></div>
      <div><div class="l">Promedio</div><div class="v">${Math.round(st.prom)} <small>min</small></div></div>
    </div>

    <div class="fields">
      <div class="fld wide"><div class="l">Diagnóstico / motivo</div><div class="v">${esc(p.dx)}</div></div>
      <div class="fld"><div class="l">Referido por</div><div class="v">${esc(p.ref || '—')}</div></div>
      <div class="fld"><div class="l">Última visita</div><div class="v">${st.ultima ? fFecha(st.ultima) : '—'}</div></div>
      <div class="fld wide"><div class="l">Correo para envío de ficha</div><div class="v">${
        p.correo ? esc(p.correo) : '<span style="color:var(--ink-4)">Sin correo registrado</span>'}
        ${p.autorizaCorreo ? '<span class="badge" style="margin-left:8px">Autorizado</span>'
          : '<span class="badge off" style="margin-left:8px">Sin autorización</span>'}</div></div>
      <div class="fld wide"><div class="l">Antecedentes</div><div class="v">${esc(p.notas || '—')}</div></div>
    </div>

    <div class="dr-sec">Servicios recibidos</div>
    <div class="rows">
      ${top.length ? top.map(([id, n]) => `
        <div class="row-i">
          <div class="av" style="background:color-mix(in srgb,${colorSvc(id)} 16%,transparent);color:${colorSvc(id)}">${n}</div>
          <div class="t"><b>${esc(nombreSvc(id))}</b><span>${Math.round((n / st.ss.length) * 100)}% de sus sesiones</span></div>
          <div class="r"><div class="meter"><div class="track"><i style="width:${(n / maxS) * 100}%;background:${colorSvc(id)}"></i></div></div></div>
        </div>`).join('') : '<div class="empty">Sin servicios registrados.</div>'}
    </div>

    <div class="dr-sec">Historial clínico · ${st.ss.length} sesiones</div>
    <div class="tl">
      ${st.ss.length ? st.ss.map(s => `
        <div class="tl-i ${s.estado === 'pendiente' ? 'pend' : ''}" data-sid="${s.id}">
          <div class="h"><b>${fFecha(s.fecha)}</b>
            <span>${s.hora} · ${s.estado === 'atendido' ? fDur(s.durMin) : 'pendiente'}</span></div>
          <div class="tags">${s.servicios.map(id => etiquetaSvc(id, s.otros)).join('')}</div>
          ${s.notas ? `<div class="note">${esc(s.notas)}</div>` : ''}
          <div class="acts-ses">
            <button class="ibtn" data-act="ses-edit" data-id="${s.id}" title="Editar sesión"><svg><use href="#i-edit"/></svg></button>
            <button class="ibtn danger" data-act="ses-del" data-id="${s.id}" title="Eliminar sesión"><svg><use href="#i-trash"/></svg></button>
            <span class="stat" style="align-self:center;color:var(--ink-4);font-size:11px">${esc(nombreTera(s.tid))}</span>
          </div>
        </div>`).join('') : '<div class="empty">Sin sesiones en el historial.</div>'}
    </div>`;

  $('#drawer').classList.add('on');
  $('#drawer').setAttribute('aria-hidden', 'false');
  $('#scrim').classList.add('on');
  if (resaltar) {
    const el = $(`.tl-i[data-sid="${resaltar}"]`);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 320);
  }
}
function cerrarDrawer() {
  $('#drawer').classList.remove('on');
  $('#drawer').setAttribute('aria-hidden', 'true');
  $('#scrim').classList.remove('on');
}
function refrescarDrawer() { if (ui.pac && $('#drawer').classList.contains('on')) abrirPaciente(ui.pac); }

/* =============================================================
   MODAL: sesión (crear y editar)
   ============================================================= */
let picks = new Set();

function abrirModalSesion(pid, sesId) {
  const s = sesId ? DB.sesiones.find(x => x.id === sesId) : null;
  ui.editSes = s ? s.id : null;

  const visibles = DB.pacientes.filter(p => p.activo !== false || (s && p.id === s.pid));
  $('#s-pac').innerHTML = visibles.map(p =>
    `<option value="${p.id}">${esc(p.nombre)} — ${esc(p.dx)}</option>`).join('');
  const ts = DB.terapeutas.filter(t => t.activo !== false || (s && t.id === s.tid));
  $('#s-tera').innerHTML = ts.map(t => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('')
    || '<option value="">Sin fisioterapeutas registrados</option>';

  $('#s-title').textContent = s ? 'Editar sesión' : 'Registrar sesión';
  $('#s-sub').innerHTML = s
    ? 'Puedes corregir servicios, notas, estado y los minutos de atención registrados.'
    : 'Se agrega a la columna <b>Pendiente en atender</b> y el cronómetro inicia al atender.';
  $('#s-del').hidden = !s;
  $('#s-save').innerHTML = `<svg><use href="#i-check"/></svg> ${s ? 'Guardar cambios' : 'Guardar sesión'}`;

  const d = new Date();
  $('#s-pac').value = s ? s.pid : (pid || (visibles[0] && visibles[0].id) || '');
  $('#s-fecha').value = s ? s.fecha : HOY;
  $('#s-hora').value = s ? s.hora : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('#s-tera').value = s ? (s.tid || '') : (ts[0] ? ts[0].id : '');
  $('#s-estado').value = s ? s.estado : 'pendiente';
  $('#s-min').value = s && s.durMin ? s.durMin : '';
  $('#s-notas').value = s ? (s.notas || '') : '';
  $('#s-otros').value = s ? (s.otros || '') : '';
  picks = new Set(s ? s.servicios : [svcActivos()[0] ? svcActivos()[0].id : 'fisio']);
  pintarPicks();
  sincEstadoSesion();
  $('#m-sesion').classList.add('on');
  setTimeout(() => $('#s-pac').focus(), 60);
}
function pintarPicks() {
  const lista = DB.servicios.filter(s => s.activo !== false || picks.has(s.id));
  $('#s-picks').innerHTML = lista.map(s =>
    `<button class="pick ${picks.has(s.id) ? 'on' : ''}" data-p="${s.id}" style="--c:${s.color}">
      <span class="dot"></span>${esc(s.nombre)}</button>`).join('')
    || '<div class="empty">No hay servicios activos. Crea uno en Administración → Servicios.</div>';
  const abierto = [...picks].some(id => (svc(id) || {}).abierto);
  const w = $('#s-otros-wrap');
  if (abierto) {
    if (w.hidden) { w.hidden = false; w.classList.add('slide-in'); setTimeout(() => $('#s-otros').focus(), 120); }
  } else { w.hidden = true; w.classList.remove('slide-in'); }
}
function sincEstadoSesion() {
  $('#s-min-wrap').hidden = $('#s-estado').value !== 'atendido';
}
function guardarSesion() {
  if (!picks.size) { toast('Selecciona al menos un servicio'); return; }
  const pid = $('#s-pac').value;
  if (!pid) { toast('Primero registra un paciente'); return; }
  const fecha = $('#s-fecha').value || HOY;
  const hora = $('#s-hora').value || '08:00';
  const [h, m] = hora.split(':').map(Number);
  const d = dParse(fecha); d.setHours(h, m, 0, 0);
  const estado = $('#s-estado').value;
  const abierto = [...picks].some(id => (svc(id) || {}).abierto);
  const previa = ui.editSes ? DB.sesiones.find(x => x.id === ui.editSes) : null;

  const s = previa || { id: uid('s'), ingreso: fecha === HOY ? Date.now() : +d, inicio: null, fin: null, durMin: null, esperaMin: null };
  s.pid = pid; s.fecha = fecha; s.hora = hora;
  s.servicios = DB.servicios.filter(x => picks.has(x.id)).map(x => x.id);
  s.otros = abierto ? $('#s-otros').value.trim() : '';
  s.notas = $('#s-notas').value.trim();
  s.tid = $('#s-tera').value || null;
  s.estado = estado;

  if (estado === 'atendido') {
    const min = Math.max(1, +$('#s-min').value || previa && previa.durMin || 45);
    if (!s.inicio) s.inicio = s.ingreso;
    s.durMin = min;
    s.fin = s.inicio + min * 60000;
    if (s.esperaMin == null) s.esperaMin = 0;
  } else {
    s.fin = null; s.durMin = null;
    if (!previa) s.inicio = null;
  }

  if (!previa) DB.sesiones.push(s);
  guardar();
  sincronizar(() => nube.guardarSesion(s), 'la sesión');
  $('#m-sesion').classList.remove('on');
  const nombre = esc(pacDe(pid).nombre);
  if (previa) {
    renderTodo(); refrescarDrawer();
    toast(`Sesión de <b>${nombre}</b> actualizada`);
  } else {
    ui.editSes = null;
    if (estado === 'pendiente' && fecha === HOY) cambiarVista('kanban');
    pintar(s.id);
    refrescarDrawer();
    toast(`Sesión de <b>${nombre}</b> registrada`);
  }
}
function eliminarSesion(id) {
  const s = DB.sesiones.find(x => x.id === id); if (!s) return;
  if (!confirm(`¿Eliminar la sesión del ${fFecha(s.fecha)} de ${pacDe(s.pid).nombre}? No se puede deshacer.`)) return;
  DB.sesiones = DB.sesiones.filter(x => x.id !== id);
  guardar();
  sincronizar(() => nube.borrarSesion(id), 'la eliminación');
  $('#m-sesion').classList.remove('on');
  renderTodo(); refrescarDrawer();
  toast('Sesión eliminada');
}

/* =============================================================
   MODAL: paciente (crear y editar)
   ============================================================= */
function abrirModalPaciente(pid) {
  const p = pid ? pacDe(pid) : null;
  ui.editPac = p ? p.id : null;
  $('#p-title').textContent = p ? 'Editar expediente' : 'Nuevo expediente';
  $('#p-save').innerHTML = `<svg><use href="#i-check"/></svg> ${p ? 'Guardar cambios' : 'Crear expediente'}`;
  $('#p-nombre').value = p ? p.nombre : '';
  $('#p-edad').value = p ? p.edad : '';
  $('#p-sexo').value = p ? p.sexo : 'Femenino';
  $('#p-tel').value = p && p.tel !== '—' ? p.tel : '';
  $('#p-mail').value = p ? (p.correo || '') : '';
  $('#p-autoriza').checked = p ? p.autorizaCorreo === true : false;
  $('#p-ref').value = p ? (p.ref || '') : '';
  $('#p-dx').value = p ? p.dx : '';
  $('#p-notas').value = p ? (p.notas || '') : '';
  $('#m-paciente').classList.add('on');
  setTimeout(() => $('#p-nombre').focus(), 60);
}
function guardarPaciente() {
  const nombre = $('#p-nombre').value.trim();
  if (!nombre) { toast('El nombre es obligatorio'); $('#p-nombre').focus(); return; }
  const correo = $('#p-mail').value.trim();
  if (correo && !correoValido(correo)) { toast('Revisa el correo: no parece una dirección válida'); $('#p-mail').focus(); return; }
  const datos = {
    nombre, edad: +$('#p-edad').value || 0, sexo: $('#p-sexo').value,
    tel: $('#p-tel').value.trim() || '—', dx: $('#p-dx').value.trim() || 'Por valorar',
    ref: $('#p-ref').value.trim(), notas: $('#p-notas').value.trim(),
    correo, autorizaCorreo: $('#p-autoriza').checked
  };
  const editando = ui.editPac ? pacDe(ui.editPac) : null;
  let p;
  if (editando) {
    Object.assign(editando, datos);
    p = editando;
  } else {
    p = { id: uid('p'), ...datos, favs: [svcActivos()[0] ? svcActivos()[0].id : 'fisio'], activo: true, creado: Date.now() };
    DB.pacientes.unshift(p);
  }
  guardar();
  sincronizar(() => nube.guardarPaciente(p), 'el expediente');
  $('#m-paciente').classList.remove('on');
  ui.editPac = null;
  renderTodo();
  toast(`Expediente de <b>${esc(nombre)}</b> ${editando ? 'actualizado' : 'creado'}`);
  abrirPaciente(p.id);
}
function archivarPaciente(pid) {
  const p = pacDe(pid); if (!p) return;
  p.activo = p.activo === false;
  guardar(); renderTodo();
  sincronizar(() => nube.guardarPaciente(p), 'el archivado');
  toast(`<b>${esc(p.nombre)}</b> ${p.activo === false ? 'archivado' : 'reactivado'}`);
}
function eliminarPaciente(pid) {
  const p = pacDe(pid); if (!p) return;
  const n = sesionesDe(pid).length;
  if (!confirm(`¿Eliminar el expediente de ${p.nombre} y sus ${n} sesiones? No se puede deshacer.\n\nSi solo quieres sacarlo de las listas, usa Archivar.`)) return;
  DB.pacientes = DB.pacientes.filter(x => x.id !== pid);
  DB.sesiones = DB.sesiones.filter(s => s.pid !== pid);
  guardar(); cerrarDrawer(); renderTodo();
  sincronizar(() => nube.borrarPaciente(pid), 'la eliminación del expediente');
  toast(`Expediente de <b>${esc(p.nombre)}</b> eliminado`);
}

/* =============================================================
   MODAL: servicio
   ============================================================= */
function abrirModalServicio(id) {
  const s = id ? svc(id) : null;
  ui.editSvc = s ? s.id : null;
  $('#sv-title').textContent = s ? 'Editar servicio' : 'Nuevo servicio';
  $('#sv-nombre').value = s ? s.nombre : '';
  $('#sv-activo').checked = s ? s.activo !== false : true;
  $('#sv-del').hidden = !s;
  const color = s ? s.color : PALETA[7];
  $('#sv-colores').innerHTML = PALETA.map(c =>
    `<button data-c="${c}" class="${c === color ? 'on' : ''}" style="--c:${c}" title="Color"></button>`).join('');
  $('#m-servicio').classList.add('on');
  setTimeout(() => $('#sv-nombre').focus(), 60);
}
function guardarServicio() {
  const nombre = $('#sv-nombre').value.trim();
  if (!nombre) { toast('Escribe el nombre del servicio'); $('#sv-nombre').focus(); return; }
  const sel = $('#sv-colores .on');
  const color = sel ? sel.dataset.c : PALETA[7];
  const activo = $('#sv-activo').checked;
  const edit = ui.editSvc ? svc(ui.editSvc) : null;
  if (edit) Object.assign(edit, { nombre, color, activo });
  else DB.servicios.push({ id: uid(), nombre, color, activo });
  guardar();
  const guardado = edit || DB.servicios[DB.servicios.length - 1];
  sincronizar(() => nube.guardarServicio(guardado, DB.servicios.indexOf(guardado)), 'el servicio');
  $('#m-servicio').classList.remove('on');
  ui.editSvc = null;
  renderTodo();
  toast(`Servicio <b>${esc(nombre)}</b> ${edit ? 'actualizado' : 'agregado'}`);
}
function alternarServicio(id) {
  const s = svc(id); if (!s) return;
  s.activo = s.activo === false;
  guardar(); renderTodo();
  sincronizar(() => nube.guardarServicio(s, DB.servicios.indexOf(s)), 'el servicio');
  toast(`<b>${esc(s.nombre)}</b> ${s.activo === false ? 'desactivado' : 'disponible'}`);
}
function eliminarServicio(id) {
  const s = svc(id); if (!s) return;
  const usos = usosSvc(id);
  if (usos) {
    alert(`No se puede eliminar “${s.nombre}”: está registrado en ${usos} sesión(es) y borrarlo alteraría el historial.\n\nDesactívalo para dejar de ofrecerlo sin perder los indicadores.`);
    return;
  }
  if (!confirm(`¿Eliminar el servicio “${s.nombre}”?`)) return;
  DB.servicios = DB.servicios.filter(x => x.id !== id);
  guardar();
  sincronizar(() => nube.borrarServicio(id), 'la eliminación del servicio');
  $('#m-servicio').classList.remove('on');
  renderTodo();
  toast('Servicio eliminado');
}

/* =============================================================
   MODAL: fisioterapeuta
   ============================================================= */
function abrirModalTerapeuta(id) {
  const t = id ? tera(id) : null;
  ui.editTer = t ? t.id : null;
  $('#te-title').textContent = t ? 'Editar fisioterapeuta' : 'Nuevo fisioterapeuta';
  $('#te-nombre').value = t ? t.nombre : '';
  $('#te-esp').value = t ? (t.esp || '') : '';
  $('#te-cedula').value = t ? (t.cedula || '') : '';
  $('#te-activo').checked = t ? t.activo !== false : true;
  $('#te-del').hidden = !t;
  $('#m-terapeuta').classList.add('on');
  setTimeout(() => $('#te-nombre').focus(), 60);
}
function guardarTerapeuta() {
  const nombre = $('#te-nombre').value.trim();
  if (!nombre) { toast('Escribe el nombre'); $('#te-nombre').focus(); return; }
  const datos = { nombre, esp: $('#te-esp').value.trim(), cedula: $('#te-cedula').value.trim(), activo: $('#te-activo').checked };
  const edit = ui.editTer ? tera(ui.editTer) : null;
  if (edit) Object.assign(edit, datos);
  else DB.terapeutas.push({ id: uid(), ...datos });
  guardar();
  const guardado = edit || DB.terapeutas[DB.terapeutas.length - 1];
  sincronizar(() => nube.guardarTerapeuta(guardado), 'el fisioterapeuta');
  $('#m-terapeuta').classList.remove('on');
  ui.editTer = null;
  renderTodo();
  toast(`<b>${esc(nombre)}</b> ${edit ? 'actualizado' : 'agregado al equipo'}`);
}
function alternarTerapeuta(id) {
  const t = tera(id); if (!t) return;
  t.activo = t.activo === false;
  guardar(); renderTodo();
  sincronizar(() => nube.guardarTerapeuta(t), 'el fisioterapeuta');
  toast(`<b>${esc(t.nombre)}</b> ${t.activo === false ? 'marcado como inactivo' : 'activo'}`);
}
function eliminarTerapeuta(id) {
  const t = tera(id); if (!t) return;
  const n = sesionesTera(id).length;
  if (n) {
    alert(`No se puede eliminar a ${t.nombre}: tiene ${n} sesión(es) asignadas.\n\nMárcalo como inactivo para que ya no aparezca en nuevas sesiones.`);
    return;
  }
  if (!confirm(`¿Eliminar a ${t.nombre} del equipo?`)) return;
  DB.terapeutas = DB.terapeutas.filter(x => x.id !== id);
  guardar();
  sincronizar(() => nube.borrarTerapeuta(id), 'la eliminación del fisioterapeuta');
  $('#m-terapeuta').classList.remove('on');
  renderTodo();
  toast('Fisioterapeuta eliminado');
}

/* =============================================================
   ENVÍO DE LA FICHA AL PACIENTE (correo y WhatsApp)
   Envío manual: abre el cliente del usuario con el texto listo.
   Cuando exista Supabase, el mismo texto se manda automático.
   ============================================================= */
const correoValido = c => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(c || '').trim());

function ultimaAtendida(pid) {
  return sesionesDe(pid).find(s => s.estado === 'atendido');
}
function textoFicha(p, s) {
  const pf = DB.perfil;
  const consultorio = pf.nombre || 'Consultorio Fisio';
  const contacto = [pf.tel, pf.mail, pf.dir].filter(Boolean).join(' · ');
  const servs = s.servicios.map(id => (svc(id) || {}).abierto && s.otros ? s.otros : nombreSvc(id)).join(', ');
  return [
    `Hola ${p.nombre.split(' ')[0]}:`,
    '',
    `Este es el resumen de tu sesión en ${consultorio}.`,
    '',
    `Fecha: ${fFecha(s.fecha)}, ${s.hora} h`,
    `Fisioterapeuta: ${nombreTera(s.tid)}`,
    `Motivo de atención: ${p.dx}`,
    `Servicios aplicados: ${servs || '—'}`,
    `Duración de la sesión: ${fDur(s.durMin)}`,
    s.notas ? `\nObservaciones del fisioterapeuta:\n${s.notas}` : '',
    '',
    'Recuerda continuar con los ejercicios indicados en casa y avisarnos si presentas molestias.',
    '',
    `— ${consultorio}`,
    contacto
  ].filter(l => l !== '').join('\n');
}
function verificarEnvio(p) {
  if (p.autorizaCorreo === false || p.autorizaCorreo === undefined) {
    return confirm(`${p.nombre} no tiene marcada la autorización para recibir su ficha.\n\nMárcala en su expediente antes de enviar información clínica. ¿Continuar de todos modos?`);
  }
  return true;
}
function enviarCorreo(pid, sid) {
  const p = pacDe(pid); if (!p) return;
  const s = sid ? DB.sesiones.find(x => x.id === sid) : ultimaAtendida(pid);
  if (!s) { toast('Este paciente aún no tiene sesiones atendidas'); return; }
  if (!correoValido(p.correo)) {
    toast('Agrega el correo del paciente en su expediente');
    abrirModalPaciente(pid);
    setTimeout(() => $('#p-mail').focus(), 200);
    return;
  }
  if (!verificarEnvio(p)) return;
  const asunto = `Tu ficha de sesión · ${DB.perfil.nombre || 'Consultorio Fisio'}`;
  location.href = `mailto:${encodeURIComponent(p.correo)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(textoFicha(p, s))}`;
  sincronizar(() => nube.registrarEnvio(s, p, 'correo', p.correo), 'la bitácora de envío');
  toast(`Correo preparado para <b>${esc(p.nombre)}</b>: revísalo y envíalo`);
}
function enviarWhatsApp(pid, sid) {
  const p = pacDe(pid); if (!p) return;
  const s = sid ? DB.sesiones.find(x => x.id === sid) : ultimaAtendida(pid);
  if (!s) { toast('Este paciente aún no tiene sesiones atendidas'); return; }
  let dig = String(p.tel || '').replace(/\D/g, '');
  if (!dig || dig.length < 10) { toast('Agrega el teléfono del paciente en su expediente'); abrirModalPaciente(pid); return; }
  if (dig.length === 10) dig = '52' + dig;                 // sin lada de país: se asume México
  if (!verificarEnvio(p)) return;
  window.open(`https://wa.me/${dig}?text=${encodeURIComponent(textoFicha(p, s))}`, '_blank', 'noopener');
  sincronizar(() => nube.registrarEnvio(s, p, 'whatsapp', dig), 'la bitácora de envío');
  toast(`WhatsApp abierto para <b>${esc(p.nombre)}</b>`);
}

/* =============================================================
   ARCHIVOS: exportar, importar, imprimir
   ============================================================= */
function bajar(nombre, texto, tipo = 'application/json') {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: tipo + ';charset=utf-8' }));
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  } catch (e) { toast('Este navegador bloqueó la descarga'); }
}
const sello = () => iso(hoy());
const csvCampo = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;

function exportarRespaldo() {
  bajar(`respaldo-consultorio-${sello()}.json`,
    JSON.stringify({ generado: new Date().toISOString(), version: 1, ...DB }, null, 2));
  toast('Respaldo descargado');
}
function exportarSesionesCSV() {
  const enc = ['Fecha', 'Hora', 'Paciente', 'Edad', 'Diagnóstico', 'Servicios', 'Detalle otros',
    'Fisioterapeuta', 'Estado', 'Espera (min)', 'Atención (min)', 'Notas'];
  const filas = [...DB.sesiones].sort((a, b) => a.ingreso - b.ingreso).map(s => {
    const p = pacDe(s.pid) || {};
    return [s.fecha, s.hora, p.nombre, p.edad, p.dx, s.servicios.map(nombreSvc).join(' + '),
      s.otros, nombreTera(s.tid), s.estado, s.esperaMin, s.durMin, s.notas].map(csvCampo).join(';');
  });
  bajar(`sesiones-${sello()}.csv`, '﻿' + [enc.map(csvCampo).join(';'), ...filas].join('\r\n'), 'text/csv');
  toast(`${filas.length} sesiones exportadas`);
}
function exportarPacientesCSV() {
  const enc = ['Nombre', 'Edad', 'Sexo', 'Teléfono', 'Correo', 'Autoriza envío', 'Diagnóstico',
    'Referido por', 'Antecedentes', 'Estado', 'Visitas', 'Minutos totales', 'Última visita'];
  const filas = DB.pacientes.map(p => {
    const st = statsPaciente(p.id);
    return [p.nombre, p.edad, p.sexo, p.tel, p.correo || '', p.autorizaCorreo ? 'Sí' : 'No',
      p.dx, p.ref, p.notas, p.activo === false ? 'Archivado' : 'Activo', st.visitas, Math.round(st.min),
      st.ultima || ''].map(csvCampo).join(';');
  });
  bajar(`pacientes-${sello()}.csv`, '﻿' + [enc.map(csvCampo).join(';'), ...filas].join('\r\n'), 'text/csv');
  toast(`${filas.length} expedientes exportados`);
}
function exportarExpediente(pid) {
  const p = pacDe(pid); if (!p) return;
  const st = statsPaciente(pid);
  const datos = {
    generado: new Date().toISOString(),
    paciente: p,
    resumen: { visitas: st.visitas, minutosTotales: Math.round(st.min), promedioMin: Math.round(st.prom), ultimaVisita: st.ultima },
    sesiones: st.ss.map(s => ({
      fecha: s.fecha, hora: s.hora, estado: s.estado, minutos: s.durMin, esperaMin: s.esperaMin,
      servicios: s.servicios.map(nombreSvc), detalleOtros: s.otros,
      fisioterapeuta: nombreTera(s.tid), notas: s.notas
    }))
  };
  bajar(`expediente-${norm(p.nombre).replace(/\s+/g, '-')}-${sello()}.json`, JSON.stringify(datos, null, 2));
  toast(`Expediente de <b>${esc(p.nombre)}</b> descargado`);
}
function imprimirExpediente(pid) {
  const p = pacDe(pid); if (!p) return;
  const st = statsPaciente(pid);
  const pf = DB.perfil;
  const contacto = [pf.dir, pf.tel, pf.mail].filter(Boolean).join(' · ');
  $('#print-area').innerHTML = `
    <div class="marca">
      ${pf.logo ? `<img src="${pf.logo}" alt="">` : ''}
      <div class="t"><b>${esc(pf.nombre || 'Consultorio Fisio')}</b>
        <span>${esc(pf.lema || '')}${contacto ? '<br>' + esc(contacto) : ''}</span></div>
    </div>
    <h1>${esc(p.nombre)}</h1>
    <div class="meta">${p.edad} años · ${p.sexo} · Tel. ${esc(p.tel)} · Expediente desde ${fFecha(iso(new Date(p.creado)))}<br>
      Diagnóstico: ${esc(p.dx)} · Referido por: ${esc(p.ref || '—')}<br>
      Antecedentes: ${esc(p.notas || '—')}</div>
    <h2>Resumen</h2>
    <table><tr><th>Visitas atendidas</th><th>Tiempo total</th><th>Promedio por sesión</th><th>Última visita</th></tr>
      <tr><td>${st.visitas}</td><td>${fDur(st.min)}</td><td>${fDur(st.prom)}</td><td>${st.ultima ? fFecha(st.ultima) : '—'}</td></tr></table>
    <h2>Historial de sesiones</h2>
    <table>
      <tr><th>Fecha</th><th>Hora</th><th>Servicios</th><th>Fisioterapeuta</th><th>Atención</th><th>Notas de evolución</th></tr>
      ${st.ss.map(s => `<tr>
        <td>${fFecha(s.fecha)}</td><td>${s.hora}</td>
        <td>${esc(s.servicios.map(nombreSvc).join(', '))}${s.otros ? ' (' + esc(s.otros) + ')' : ''}</td>
        <td>${esc(nombreTera(s.tid))}</td>
        <td>${s.estado === 'atendido' ? fDur(s.durMin) : 'pendiente'}</td>
        <td>${esc(s.notas || '')}</td></tr>`).join('')}
    </table>
    <div class="firma"><div>Firma del fisioterapeuta</div><div>Fecha de impresión: ${fFecha(HOY)}</div></div>`;
  document.body.classList.add('imprimiendo');
  const fin = () => { document.body.classList.remove('imprimiendo'); window.removeEventListener('afterprint', fin); };
  window.addEventListener('afterprint', fin);
  setTimeout(() => window.print(), 60);
  setTimeout(fin, 60000);
}
function importarRespaldo(file, modo) {
  const fr = new FileReader();
  fr.onload = () => {
    let d;
    try { d = JSON.parse(fr.result); } catch (e) { toast('El archivo no es un JSON válido'); return; }
    if (!d || !Array.isArray(d.pacientes) || !Array.isArray(d.sesiones)) {
      toast('El archivo no es un respaldo de esta app'); return;
    }
    if (modo === 'reemplazar') {
      if (!confirm(`Se reemplazarán tus datos actuales (${DB.pacientes.length} pacientes, ${DB.sesiones.length} sesiones) por los del archivo (${d.pacientes.length} pacientes, ${d.sesiones.length} sesiones). ¿Continuar?`)) return;
      DB = migrar({ pacientes: d.pacientes, sesiones: d.sesiones, servicios: d.servicios, terapeutas: d.terapeutas });
      toast(`Respaldo restaurado: ${DB.pacientes.length} pacientes`);
    } else {
      const antes = { p: DB.pacientes.length, s: DB.sesiones.length };
      (d.servicios || []).forEach(s => { if (!DB.servicios.some(x => x.id === s.id || norm(x.nombre) === norm(s.nombre))) DB.servicios.push(s); });
      (d.terapeutas || []).forEach(t => { if (!DB.terapeutas.some(x => x.id === t.id || norm(x.nombre) === norm(t.nombre))) DB.terapeutas.push(t); });
      d.pacientes.forEach(p => { if (!DB.pacientes.some(x => x.id === p.id)) DB.pacientes.push({ activo: true, ...p }); });
      d.sesiones.forEach(s => { if (!DB.sesiones.some(x => x.id === s.id)) DB.sesiones.push(s); });
      DB = migrar(DB);
      toast(`Agregados ${DB.pacientes.length - antes.p} pacientes y ${DB.sesiones.length - antes.s} sesiones`);
    }
    guardar();
    renderTodo();
    sincronizar(() => nube.subirTodo(DB, { limpiar: modo === 'reemplazar' }), 'el respaldo importado');
  };
  fr.onerror = () => toast('No se pudo leer el archivo');
  fr.readAsText(file);
}

/* =============================================================
   BÚSQUEDA INSTANTÁNEA (paleta)
   ============================================================= */
function buscar(q) {
  const n = norm(q);
  if (!n) return pacActivos().slice(0, 6).map(p => ({ tipo: 'pac', p, txt: p.dx }));
  const res = [];
  DB.pacientes.forEach(p => {
    let score = 0;
    if (norm(p.nombre).startsWith(n)) score = 100;
    else if (norm(p.nombre).includes(n)) score = 80;
    else if (norm(p.dx).includes(n)) score = 60;
    else if (String(p.tel).includes(q)) score = 55;
    else if (norm(p.ref || '').includes(n)) score = 40;
    if (score) res.push({ tipo: 'pac', p, score: p.activo === false ? score - 25 : score,
      txt: p.dx + (p.activo === false ? ' · archivado' : '') });
  });
  DB.sesiones.forEach(s => {
    const p = pacDe(s.pid); if (!p) return;
    const servs = s.servicios.map(nombreSvc).join(' ');
    if (norm(`${s.notas} ${s.otros} ${servs} ${nombreTera(s.tid)}`).includes(n)) {
      res.push({ tipo: 'ses', p, s, score: 30,
        txt: `${fFecha(s.fecha)} · ${s.otros || servs} — ${s.notas || 'sin notas'}` });
    }
  });
  return res.sort((a, b) => b.score - a.score).slice(0, 24);
}
function pintarPaleta() {
  const q = $('#pal-q').value.trim();
  ui.palRes = buscar(q);
  if (ui.palIdx >= ui.palRes.length) ui.palIdx = 0;
  const fila = (r, i) => `<div class="it ${i === ui.palIdx ? 'cur' : ''}" data-i="${i}">
      <div class="av">${inic(r.p.nombre)}</div>
      <div class="t"><b>${hl(r.p.nombre, q)}</b><span>${hl(r.txt, q)}</span></div>
      <div class="r">${r.tipo === 'pac' ? statsPaciente(r.p.id).visitas + ' visitas'
        : (r.s.estado === 'atendido' ? fDur(r.s.durMin) : 'pendiente')}</div>
    </div>`;
  const pacs = ui.palRes.filter(r => r.tipo === 'pac');
  const sess = ui.palRes.filter(r => r.tipo === 'ses');
  let html = '';
  if (pacs.length) html += '<div class="grp">Pacientes</div>' + pacs.map(r => fila(r, ui.palRes.indexOf(r))).join('');
  if (sess.length) html += '<div class="grp">Sesiones e historial</div>' + sess.map(r => fila(r, ui.palRes.indexOf(r))).join('');
  $('#pal-res').innerHTML = html || `<div class="empty">Sin resultados para “${esc(q)}”.</div>`;
}
function abrirPaleta(txt) {
  $('#pal').classList.add('on');
  $('#pal-q').value = txt || '';
  ui.palIdx = 0;
  pintarPaleta();
  setTimeout(() => $('#pal-q').focus(), 40);
}
function elegirPaleta() {
  const r = ui.palRes[ui.palIdx]; if (!r) return;
  $('#pal').classList.remove('on');
  abrirPaciente(r.p.id, r.tipo === 'ses' ? r.s.id : null);
}

/* =============================================================
   NAVEGACIÓN Y RENDER GLOBAL
   ============================================================= */
const TITULOS = {
  panel: ['Panel general', 'Resumen clínico del consultorio'],
  kanban: ['Sala de atención', 'Arrastra la tarjeta para registrar el tiempo brindado'],
  pacientes: ['Pacientes', 'Expedientes, historial y búsqueda instantánea'],
  servicios: ['Servicios', 'Indicadores por tipo de tratamiento'],
  admin: ['Administración', 'Catálogos, edición de expedientes y respaldos']
};
function cambiarVista(v) {
  ui.vista = v;
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $$('.view').forEach(s => s.classList.remove('on'));
  $('#view-' + v).classList.add('on');
  $('#v-title').textContent = TITULOS[v][0];
  $('#v-sub').textContent = TITULOS[v][1];
  renderTodo();
}
function cambiarTab(t) {
  ui.tab = t;
  $$('#admin-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('#view-admin .pane').forEach(p => p.classList.remove('on'));
  $('#pane-' + t).classList.add('on');
}
function renderTodo() {
  renderPanel();
  renderKanban();
  renderPacientes();
  renderServicios();
  renderAdmin();
}

/* =============================================================
   EVENTOS
   ============================================================= */
$$('.nav').forEach(nav => nav.addEventListener('click', e => {
  const b = e.target.closest('button[data-view]');
  if (b) cambiarVista(b.dataset.view);
}));
$('#admin-tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (b) cambiarTab(b.dataset.tab);
});
$('#go-datos').addEventListener('click', () => { cambiarVista('admin'); cambiarTab('datos'); });
$('#period').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#period button').forEach(x => x.classList.toggle('on', x === b));
  ui.dias = +b.dataset.d;
  renderPanel(); renderServicios();
});
$('#q').addEventListener('input', e => {
  ui.q = e.target.value;
  if (ui.q && ui.vista !== 'pacientes') cambiarVista('pacientes');
  else renderPacientes();
});
$('#q').addEventListener('keydown', e => {
  if (e.key === 'Enter' && ui.q.trim()) abrirPaleta(ui.q.trim());
});
$('#adm-q').addEventListener('input', e => { ui.admQ = e.target.value; renderAdmPacientes(); });

/* Botones de creación */
$('#new-sesion').addEventListener('click', () => abrirModalSesion());
$('#new-paciente').addEventListener('click', () => abrirModalPaciente());
$('#adm-new-pac').addEventListener('click', () => abrirModalPaciente());
$('#adm-new-svc').addEventListener('click', () => abrirModalServicio());
$('#adm-new-ter').addEventListener('click', () => abrirModalTerapeuta());

/* Formularios */
$('#s-save').addEventListener('click', guardarSesion);
$('#s-del').addEventListener('click', () => ui.editSes && eliminarSesion(ui.editSes));
$('#s-estado').addEventListener('change', sincEstadoSesion);
$('#p-save').addEventListener('click', guardarPaciente);
$('#sv-save').addEventListener('click', guardarServicio);
$('#sv-del').addEventListener('click', () => ui.editSvc && eliminarServicio(ui.editSvc));
$('#sv-colores').addEventListener('click', e => {
  const b = e.target.closest('button[data-c]'); if (!b) return;
  $$('#sv-colores button').forEach(x => x.classList.toggle('on', x === b));
});
$('#te-save').addEventListener('click', guardarTerapeuta);
$('#te-del').addEventListener('click', () => ui.editTer && eliminarTerapeuta(ui.editTer));
$('#s-picks').addEventListener('click', e => {
  const b = e.target.closest('.pick'); if (!b) return;
  const id = b.dataset.p;
  picks.has(id) ? picks.delete(id) : picks.add(id);
  pintarPicks();
});
$$('.modal').forEach(m => m.addEventListener('click', e => {
  if (e.target === m || e.target.closest('[data-close]')) m.classList.remove('on');
}));

/* Archivos */
/* Perfil */
$('#pf-save').addEventListener('click', guardarPerfil);
$('#pf-elegir').addEventListener('click', () => $('#pf-file').click());
$('#pf-zona').addEventListener('click', () => $('#pf-file').click());
$('#pf-file').addEventListener('change', e => { cargarLogo(e.target.files[0]); e.target.value = ''; });
$('#pf-quitar').addEventListener('click', e => {
  e.stopPropagation();
  DB.perfil.logo = null; guardar(); renderPerfil();
  sincronizar(() => nube.guardarPerfil(DB.perfil), 'el perfil');
  toast('Logo retirado');
});
['dragover', 'dragleave', 'drop'].forEach(ev => $('#pf-zona').addEventListener(ev, e => {
  e.preventDefault();
  $('#pf-zona').classList.toggle('over', ev === 'dragover');
  if (ev === 'drop' && e.dataTransfer.files[0]) cargarLogo(e.dataTransfer.files[0]);
}));

/* Archivos */
$('#exp-json').addEventListener('click', exportarRespaldo);
$('#exp-csv').addEventListener('click', exportarSesionesCSV);
$('#exp-pac').addEventListener('click', exportarPacientesCSV);
$('#imp-btn').addEventListener('click', () => $('#file-import').click());
$('#file-import').addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) importarRespaldo(f, $('#imp-modo').value);
  e.target.value = '';
});
$('#dat-demo').addEventListener('click', () => {
  if (enNube()) {
    toast('Con la base de datos conectada no se usan datos de ejemplo');
    return;
  }
  if (!confirm('¿Restaurar los datos de ejemplo? Se perderá lo que hayas capturado en este navegador.')) return;
  localStorage.removeItem(KEY);
  DB = cargar();
  renderTodo();
  toast('Datos de ejemplo restaurados');
});
$('#dat-wipe').addEventListener('click', () => {
  const aviso = enNube()
    ? '¿Borrar TODOS los pacientes y sesiones de la base de datos? Afecta a TODAS las computadoras del consultorio y no se puede deshacer.'
    : '¿Borrar TODOS los pacientes y sesiones? Quedará el consultorio vacío. No se puede deshacer.';
  if (!confirm(aviso)) return;
  DB.pacientes = []; DB.sesiones = [];
  guardar(); cerrarDrawer(); renderTodo();
  sincronizar(() => nube.subirTodo(DB, { limpiar: true }), 'el borrado');
  toast('Datos borrados: el consultorio quedó vacío');
});

/* Acciones delegadas (administración, tablero y expediente) */
function accion(act, id) {
  switch (act) {
    case 'iniciar': iniciar(id); break;
    case 'fin': mover(id, 'atendido'); break;
    case 'volver': mover(id, 'pendiente'); break;
    case 'editar': case 'ses-edit': abrirModalSesion(null, id); break;
    case 'ses-del': eliminarSesion(id); break;
    case 'pac-ver': abrirPaciente(id); break;
    case 'pac-edit': abrirModalPaciente(id); break;
    case 'pac-mail': enviarCorreo(id); break;
    case 'pac-wapp': enviarWhatsApp(id); break;
    case 'ses-mail': {
      const s = DB.sesiones.find(x => x.id === id);
      if (s) enviarCorreo(s.pid, s.id);
      break;
    }
    case 'pac-exp': exportarExpediente(id); break;
    case 'pac-print': imprimirExpediente(id); break;
    case 'pac-arch': archivarPaciente(id); break;
    case 'pac-del': eliminarPaciente(id); break;
    case 'svc-edit': abrirModalServicio(id); break;
    case 'svc-toggle': alternarServicio(id); break;
    case 'svc-del': eliminarServicio(id); break;
    case 'ter-edit': abrirModalTerapeuta(id); break;
    case 'ter-toggle': alternarTerapeuta(id); break;
    case 'ter-del': eliminarTerapeuta(id); break;
  }
}
['#view-admin', '#dr-body', '.board'].forEach(sel => $(sel).addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  e.stopPropagation();
  accion(b.dataset.act, b.dataset.id);
}));
$('.board').addEventListener('pointerdown', dragStart);
$('#tbody').addEventListener('click', e => {
  const tr = e.target.closest('tr[data-pid]');
  if (tr) abrirPaciente(tr.dataset.pid);
});
$('#activity').addEventListener('click', e => {
  const r = e.target.closest('[data-pid]');
  if (r) abrirPaciente(r.dataset.pid);
});
$('#dr-body').addEventListener('click', e => {
  const b = e.target.closest('[data-nueva]');
  if (b) { cerrarDrawer(); abrirModalSesion(b.dataset.nueva); }
});
$('#scrim').addEventListener('click', cerrarDrawer);
$('#dr-close').addEventListener('click', cerrarDrawer);

/* Paleta de búsqueda */
$('#pal-q').addEventListener('input', () => { ui.palIdx = 0; pintarPaleta(); });
$('#pal-res').addEventListener('click', e => {
  const it = e.target.closest('.it'); if (!it) return;
  ui.palIdx = +it.dataset.i; elegirPaleta();
});
$('#pal').addEventListener('click', e => { if (e.target === $('#pal')) $('#pal').classList.remove('on'); });

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrirPaleta($('#q').value.trim()); return; }
  if ($('#pal').classList.contains('on')) {
    if (e.key === 'ArrowDown') { e.preventDefault(); ui.palIdx = Math.min(ui.palRes.length - 1, ui.palIdx + 1); pintarPaleta(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); ui.palIdx = Math.max(0, ui.palIdx - 1); pintarPaleta(); }
    if (e.key === 'Enter') { e.preventDefault(); elegirPaleta(); }
    if (e.key === 'Escape') $('#pal').classList.remove('on');
    return;
  }
  if (e.key === 'Escape') { cerrarDrawer(); $$('.modal').forEach(m => m.classList.remove('on')); }
  if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(document.activeElement.tagName)) {
    e.preventDefault(); abrirModalSesion();
  }
});

/* Tema */
function tema(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(KEY + '.tema', t); } catch (e) { }
  $('#theme').innerHTML = t === 'dark'
    ? '<svg><use href="#i-sun"/></svg> Claro'
    : '<svg><use href="#i-moon"/></svg> Oscuro';
}
$('#theme').addEventListener('click', () => tema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

/* =============================================================
   ACCESO Y ARRANQUE
   ============================================================= */
let modoRegistro = false;

function errorAcceso(msg) {
  const el = $('#acc-error');
  el.hidden = !msg;
  el.textContent = msg || '';
}
function pintarAcceso() {
  $('#acc-title').textContent = modoRegistro ? 'Crea la cuenta del consultorio' : 'Inicia sesión';
  $('#acc-sub').textContent = modoRegistro
    ? 'Esta será la cuenta con la que recepción entre desde cualquier computadora.'
    : 'Los expedientes están protegidos: se necesita una cuenta del consultorio.';
  $('#acc-entrar').textContent = modoRegistro ? 'Crear cuenta y entrar' : 'Entrar';
  $('#acc-modo').textContent = modoRegistro
    ? 'Ya tengo cuenta: iniciar sesión'
    : 'Primera vez: crear la cuenta del consultorio';
  $('#acc-pass').autocomplete = modoRegistro ? 'new-password' : 'current-password';
  const pf = DB.perfil || {};
  $('#acc-nombre').textContent = pf.nombre || 'Consultorio Fisio';
  if (pf.logo) {
    $('#acc-logo').classList.add('limpio');
    $('#acc-logo').innerHTML = `<img src="${pf.logo}" alt="">`;
  }
  errorAcceso('');
}
function mostrarAcceso() {
  pintarAcceso();
  $('#acceso').classList.add('on');
  setTimeout(() => $('#acc-mail').focus(), 120);
}
function modoLocal(motivo) {
  MODO.nube = false; MODO.listo = false;
  $('#acceso').classList.remove('on');
  $('#nube-barra').hidden = false;
  $('#nube-salir').hidden = true;
  marcarEstado('local', 'Solo aquí');
  renderTodo();
  if (motivo) toast(motivo);
}
async function abrirPanel() {
  $('#acc-entrar').textContent = 'Cargando…';
  try {
    const d = await nube.cargarTodo();
    DB = migrar(d);
    guardar();
    MODO.listo = true;
    $('#acceso').classList.remove('on');
    $('#nube-barra').hidden = false;
    marcarEstado('bien');
    renderTodo();
    escucharCambios();
  } catch (e) {
    MODO.listo = false;
    errorAcceso('No se pudo leer la base de datos: ' + e.message);
    $('#acc-entrar').textContent = modoRegistro ? 'Crear cuenta y entrar' : 'Entrar';
    throw e;
  }
}
async function accionAcceso() {
  const correo = $('#acc-mail').value.trim();
  const clave = $('#acc-pass').value;
  if (!correoValido(correo)) { errorAcceso('Escribe un correo válido'); return; }
  if (clave.length < 6) { errorAcceso('La contraseña debe tener al menos 6 caracteres'); return; }
  errorAcceso('');
  const btn = $('#acc-entrar');
  btn.textContent = 'Un momento…';
  try {
    if (modoRegistro) {
      await nube.registrar(correo, clave);
      const u = await nube.usuario();
      if (!u) {                                   // el proyecto pide confirmar por correo
        errorAcceso('Cuenta creada. Revisa el correo para confirmarla y luego inicia sesión.');
        modoRegistro = false; pintarAcceso();
        return;
      }
    } else {
      await nube.entrar(correo, clave);
    }
    await abrirPanel();
    toast(`Bienvenida a <b>${esc(DB.perfil.nombre || 'tu consultorio')}</b>`);
  } catch (e) {
    errorAcceso(e.message);
    btn.textContent = modoRegistro ? 'Crear cuenta y entrar' : 'Entrar';
  }
}
$('#acc-entrar').addEventListener('click', accionAcceso);
$('#acc-pass').addEventListener('keydown', e => { if (e.key === 'Enter') accionAcceso(); });
$('#acc-mail').addEventListener('keydown', e => { if (e.key === 'Enter') $('#acc-pass').focus(); });
$('#acc-modo').addEventListener('click', () => { modoRegistro = !modoRegistro; pintarAcceso(); });
$('#acc-local').addEventListener('click', () => {
  if (!confirm('Vas a trabajar solo en esta computadora: lo que captures no se compartirá con el consultorio. ¿Continuar?')) return;
  modoLocal('Modo local: los datos se quedan en este navegador');
});
$('#nube-salir').addEventListener('click', async () => {
  if (!confirm('¿Cerrar sesión?')) return;
  try { await nube.salir(); } catch (e) { }
  location.reload();
});

/* Cambios hechos en otra computadora */
let recargando = null;
function escucharCambios() {
  try {
    nube.escuchar(() => {
      if (recargando) clearTimeout(recargando);
      recargando = setTimeout(refrescarDesdeNube, 1800);
    });
  } catch (e) { /* sin tiempo real: se refresca al volver a la pestaña */ }
}
async function refrescarDesdeNube() {
  if (!enNube()) return;
  if (drag || $$('.modal.on').length || $('#pal').classList.contains('on')) return;
  try {
    DB = migrar(await nube.cargarTodo());
    guardar();
    renderTodo();
    refrescarDrawer();
    marcarEstado('bien');
  } catch (e) { marcarEstado('malo'); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescarDesdeNube(); });

/* Arranque */
let temaGuardado = null;
try { temaGuardado = localStorage.getItem(KEY + '.tema'); } catch (e) { }
tema(temaGuardado || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

(async function arrancar() {
  if (!nube.CFG.url || !nube.CFG.key) { modoLocal(); return; }
  MODO.nube = true;
  try {
    const u = await nube.usuario();
    if (u) await abrirPanel();
    else mostrarAcceso();
  } catch (e) {
    modoLocal('Sin conexión con la base de datos: trabajando solo en esta computadora');
  }
})();
