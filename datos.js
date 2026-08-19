/* =============================================================
   Capa de datos · Supabase
   El resto de la app no sabe que existe la nube: aquí se traduce
   entre el formato que usa el panel y las tablas de Postgres.
   ============================================================= */
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const CFG = {
  url: 'https://icoxcgmsbzfhgawfrjni.supabase.co',
  key: 'sb_publishable_dzM02mQP_ccT80KTWKWtYA_bdsjK1k9'
};

export const sb = createClient(CFG.url, CFG.key, {
  auth: { persistSession: true, autoRefreshToken: true }
});

/* ---------- Sesión de usuario ---------- */
export async function usuario() {
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}
export async function entrar(correo, clave) {
  const { data, error } = await sb.auth.signInWithPassword({ email: correo, password: clave });
  if (error) throw new Error(traducir(error.message));
  return data.user;
}
export async function registrar(correo, clave) {
  const { data, error } = await sb.auth.signUp({ email: correo, password: clave });
  if (error) throw new Error(traducir(error.message));
  return data.user;
}
export async function salir() { await sb.auth.signOut(); }

function traducir(m = '') {
  const t = m.toLowerCase();
  if (t.includes('invalid login')) return 'Correo o contraseña incorrectos';
  if (t.includes('already registered')) return 'Ese correo ya tiene cuenta: inicia sesión';
  if (t.includes('password should be')) return 'La contraseña debe tener al menos 6 caracteres';
  if (t.includes('email not confirmed')) return 'Falta confirmar el correo de esa cuenta';
  if (t.includes('signups not allowed')) return 'El registro de nuevas cuentas está desactivado';
  if (t.includes('fetch')) return 'Sin conexión con la base de datos';
  return m;
}
const revisar = ({ error }) => { if (error) throw new Error(traducir(error.message)); };
const iso = ms => (ms ? new Date(ms).toISOString() : null);
const ms = txt => (txt ? +new Date(txt) : null);

/* ---------- Traducción de formatos ---------- */
const pacASalida = p => ({
  id: p.id, nombre: p.nombre, edad: p.edad || 0, sexo: p.sexo || 'Femenino',
  telefono: p.tel === '—' ? null : p.tel, correo: p.correo || null,
  autoriza_envio: !!p.autorizaCorreo, diagnostico: p.dx || 'Por valorar',
  referido_por: p.ref || null, antecedentes: p.notas || null,
  activo: p.activo !== false, es_ejemplo: !!p.esEjemplo, creado_en: iso(p.creado)
});
const pacAEntrada = r => ({
  id: r.id, nombre: r.nombre, edad: r.edad || 0, sexo: r.sexo || 'Femenino',
  tel: r.telefono || '—', correo: r.correo || '', autorizaCorreo: !!r.autoriza_envio,
  dx: r.diagnostico, ref: r.referido_por || '', notas: r.antecedentes || '',
  activo: r.activo !== false, esEjemplo: !!r.es_ejemplo, favs: [],
  creado: ms(r.creado_en) || Date.now()
});

const sesASalida = s => ({
  id: s.id, paciente_id: s.pid, terapeuta_id: s.tid || null,
  fecha: s.fecha, hora: s.hora.length === 5 ? s.hora + ':00' : s.hora,
  estado: s.estado === 'atendido' ? 'atendido' : (s.inicio ? 'en_atencion' : 'pendiente'),
  ingreso_en: iso(s.ingreso), inicio_en: iso(s.inicio), fin_en: iso(s.fin),
  espera_min: s.esperaMin, duracion_min: s.durMin,
  detalle_otros: s.otros || null, notas: s.notas || null
});
const sesAEntrada = (r, servicios) => ({
  id: r.id, pid: r.paciente_id, tid: r.terapeuta_id,
  fecha: r.fecha, hora: String(r.hora).slice(0, 5),
  estado: r.estado === 'atendido' ? 'atendido' : 'pendiente',
  ingreso: ms(r.ingreso_en), inicio: ms(r.inicio_en), fin: ms(r.fin_en),
  esperaMin: r.espera_min, durMin: r.duracion_min,
  otros: r.detalle_otros || '', notas: r.notas || '', servicios
});

const svcASalida = (s, i) => ({
  id: s.id, nombre: s.nombre, color: s.color, activo: s.activo !== false,
  es_campo_abierto: !!s.abierto, orden: i
});
const svcAEntrada = r => ({
  id: r.id, nombre: r.nombre, color: r.color,
  activo: r.activo !== false, abierto: !!r.es_campo_abierto
});

const terASalida = t => ({
  id: t.id, nombre: t.nombre, especialidad: t.esp || null,
  cedula: t.cedula || null, activo: t.activo !== false
});
const terAEntrada = r => ({
  id: r.id, nombre: r.nombre, esp: r.especialidad || '',
  cedula: r.cedula || '', activo: r.activo !== false
});

/* ---------- Lectura completa ---------- */
export async function cargarTodo() {
  const [pac, ses, svc, ter, cfg, ss] = await Promise.all([
    sb.from('pacientes').select('*').order('creado_en', { ascending: false }),
    sb.from('sesiones').select('*').order('ingreso_en', { ascending: true }),
    sb.from('servicios').select('*').order('orden', { ascending: true }),
    sb.from('terapeutas').select('*').order('creado_en', { ascending: true }),
    sb.from('configuracion').select('*').limit(1).maybeSingle(),
    sb.from('sesion_servicios').select('*')
  ]);
  [pac, ses, svc, ter, cfg, ss].forEach(revisar);

  const porSesion = new Map();
  (ss.data || []).forEach(r => {
    if (!porSesion.has(r.sesion_id)) porSesion.set(r.sesion_id, []);
    porSesion.get(r.sesion_id).push(r.servicio_id);
  });

  const c = cfg.data || {};
  return {
    pacientes: (pac.data || []).map(pacAEntrada),
    sesiones: (ses.data || []).map(r => sesAEntrada(r, porSesion.get(r.id) || [])),
    servicios: (svc.data || []).map(svcAEntrada),
    terapeutas: (ter.data || []).map(terAEntrada),
    perfil: {
      nombre: c.nombre || 'Consultorio Fisio', lema: c.lema || '',
      logo: c.logo_url || null, tel: c.telefono || '', mail: c.correo || '',
      dir: c.direccion || '', turno: c.terapeuta_turno || null
    }
  };
}

/* ---------- Escrituras ---------- */
export async function guardarPaciente(p) {
  revisar(await sb.from('pacientes').upsert(pacASalida(p)));
}
export async function borrarPaciente(id) {
  revisar(await sb.from('pacientes').delete().eq('id', id));
}
export async function guardarSesion(s) {
  revisar(await sb.from('sesiones').upsert(sesASalida(s)));
  revisar(await sb.from('sesion_servicios').delete().eq('sesion_id', s.id));
  if (s.servicios.length) {
    revisar(await sb.from('sesion_servicios')
      .insert(s.servicios.map(sv => ({ sesion_id: s.id, servicio_id: sv }))));
  }
}
export async function borrarSesion(id) {
  revisar(await sb.from('sesiones').delete().eq('id', id));
}
export async function guardarServicio(sv, orden = 0) {
  revisar(await sb.from('servicios').upsert(svcASalida(sv, orden)));
}
export async function borrarServicio(id) {
  revisar(await sb.from('servicios').delete().eq('id', id));
}
export async function guardarTerapeuta(t) {
  revisar(await sb.from('terapeutas').upsert(terASalida(t)));
}
export async function borrarTerapeuta(id) {
  revisar(await sb.from('terapeutas').delete().eq('id', id));
}
export async function guardarPerfil(pf) {
  revisar(await sb.from('configuracion').upsert({
    id: true, nombre: pf.nombre || 'Consultorio Fisio', lema: pf.lema || null,
    logo_url: pf.logo || null, telefono: pf.tel || null, correo: pf.mail || null,
    direccion: pf.dir || null, terapeuta_turno: pf.turno || null
  }));
}
export async function registrarEnvio(s, p, canal, destino) {
  await sb.from('envios').insert({
    sesion_id: s.id, paciente_id: p.id, canal, destino,
    estado: 'enviado', enviado_en: new Date().toISOString()
  });
}

/* ---------- Volcado completo (importar respaldo o migrar) ---------- */
export async function subirTodo(db, { limpiar = false } = {}) {
  if (limpiar) {
    revisar(await sb.from('sesiones').delete().neq('id', '00000000-0000-0000-0000-000000000000'));
    revisar(await sb.from('pacientes').delete().neq('id', '00000000-0000-0000-0000-000000000000'));
  }
  if (db.servicios.length) {
    revisar(await sb.from('servicios').upsert(db.servicios.map(svcASalida)));
  }
  if (db.terapeutas.length) {
    revisar(await sb.from('terapeutas').upsert(db.terapeutas.map(terASalida)));
  }
  if (db.pacientes.length) {
    revisar(await sb.from('pacientes').upsert(db.pacientes.map(pacASalida)));
  }
  if (db.sesiones.length) {
    revisar(await sb.from('sesiones').upsert(db.sesiones.map(sesASalida)));
    const filas = db.sesiones.flatMap(s => s.servicios.map(sv => ({ sesion_id: s.id, servicio_id: sv })));
    if (filas.length) revisar(await sb.from('sesion_servicios').upsert(filas));
  }
  if (db.perfil) await guardarPerfil(db.perfil);
}

/* ---------- Cambios en vivo (otras computadoras) ---------- */
export function escuchar(alCambiar) {
  return sb.channel('panel')
    .on('postgres_changes', { event: '*', schema: 'public' }, alCambiar)
    .subscribe();
}
