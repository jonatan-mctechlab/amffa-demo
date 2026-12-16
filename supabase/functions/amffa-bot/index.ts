// amffa-bot · servidor de la demo de Atención al Socio.
// Botmaker es sólo el transporte: manda el mensaje y muestra la respuesta.
import { descargar, leer, systemPrompt, type Lectura, type Media } from './ai.ts';
import { comando, estadoInicial, identidad, socioDe, turno, type Estado, type Salida } from './brain.ts';
import { armarCatalogo, PLANES, setCatalogo, setConocimiento, setRetencion, type Conocimiento, type Oferta, socioDesdeFila, type FilaPadron, type FilaPractica, type Socio } from './data.ts';
import { hoyAR } from './rules.ts';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function sha(v: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}
function igual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// PostgREST con la clave de servicio (sólo del lado servidor).
async function db(path: string, init: RequestInit = {}) {
  const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const r = await fetch(`${url}/rest/v1/${path}`, {
    ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`DB_${r.status}: ${(await r.text()).slice(0, 200)}`);
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}

async function cargarPadron(): Promise<Socio[]> {
  const filas: FilaPadron[] = await db('amf_socios?activo=eq.true&select=id,nombre,dni,nro_socio,plan,zona,alta,cuotas_adeudadas,target&order=id') || [];
  return filas.map(socioDesdeFila).filter((s): s is Socio => !!s);
}

// Reglas de autorización editables (tabla amf_practicas): se leen en cada mensaje.
async function cargarPracticas() {
  const filas: FilaPractica[] = await db('amf_practicas?select=id,nombre,sinonimos,autorizacion,vigencia_orden_dias,planes,cobertura_pct,copago,valor_referencia,activa') || [];
  setCatalogo(armarCatalogo(filas));
}

// Base de conocimiento editable (tabla amf_conocimiento): se lee en cada mensaje.
async function cargarConocimiento() {
  const filas: (Conocimiento & { activo: boolean })[] = await db('amf_conocimiento?select=id,tema,palabras_clave,respuesta,activo&order=id') || [];
  setConocimiento(filas.filter((f) => f.activo && f.respuesta?.trim()).map(({ id, tema, palabras_clave, respuesta }) => ({ id, tema, palabras_clave: palabras_clave || '', respuesta: respuesta.trim() })));
}

// Modelos de retención por target (tabla amf_retencion): se leen en cada mensaje.
async function cargarRetencion() {
  const filas: (Oferta & { activo: boolean })[] = await db('amf_retencion?select=id,target,instancia,descuento_pct,meses,activo&order=target,instancia') || [];
  setRetencion(filas.filter((f) => f.activo).map(({ id, target, instancia, descuento_pct, meses }) => ({ id, target, instancia: Number(instancia), descuento_pct: Number(descuento_pct), meses: Number(meses) })));
}

type Sesion = { contact_ref: string; estado: Estado; ultimo_id: string | null; ultima_respuesta: Salida | null; bm_channel?: string | null; ultimo_mensaje?: string | null };

async function cargar(ref: string): Promise<Sesion> {
  const rows = await db(`amf_sesiones?contact_ref=eq.${ref}&select=*`);
  return rows?.[0] || { contact_ref: ref, estado: estadoInicial(), ultimo_id: null, ultima_respuesta: null };
}
async function guardar(s: Sesion) {
  await db('amf_sesiones?on_conflict=contact_ref', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ ...s, updated_at: new Date().toISOString() }),
  });
}

export async function atender(body: any, deps = { leer, descargar, now: () => new Date() }): Promise<Salida & { ignorar?: boolean }> {
  const contacto = String(body.contact_id || '').replace(/\D/g, '');
  // Compara los últimos 10 dígitos: tolera 54 / 549 / 15 delante del número.
  const clave = (n: string) => n.replace(/\D/g, '').slice(-10);
  const testers = (Deno.env.get('AMF_TESTERS') || '').split(',').map(clave).filter(Boolean);
  if (testers.length && !testers.includes(clave(contacto))) {
    console.log('AMF: contacto no habilitado, termina en ' + contacto.slice(-4) + ' (' + contacto.length + ' dígitos)');
    return { salida: 'RESPONDER', respuesta: '', estado: estadoInicial(), ignorar: true };
  }
  const ref = await sha('amf-contact-v1:' + contacto);
  const sesion = await cargar(ref);
  if (body.message_id && sesion.ultimo_id === body.message_id && sesion.ultima_respuesta) return sesion.ultima_respuesta;

  // Canal y hora del último mensaje: los usa el panel para mandar avisos dentro de la ventana de 24 h.
  const canal = typeof body.channel_id === 'string' && /^[\w.-]{3,200}$/.test(body.channel_id) ? body.channel_id : sesion.bm_channel || null;
  const traza = { bm_channel: canal, ultimo_mensaje: deps.now().toISOString() };
  const texto = String(body.text || '').slice(0, 2000);
  const hoy = hoyAR(deps.now());
  const [padron] = await Promise.all([cargarPadron(), cargarPracticas(), cargarConocimiento(), cargarRetencion()]);
  const id = identidad(texto, sesion.estado, padron);
  if (id.salida) {
    await guardar({ contact_ref: ref, estado: id.estado, ultimo_id: body.message_id || null, ultima_respuesta: id.salida, ...traza });
    return id.salida;
  }
  sesion.estado = id.estado;
  let r = comando(texto, sesion.estado, padron);
  if (!r) {
    const media: Media[] = [];
    for (const att of (Array.isArray(body.attachments) ? body.attachments : []).slice(0, 2)) {
      const m = await deps.descargar(att);
      if (typeof m === 'string') console.log('AMF MEDIA', m); else media.push(m);
    }
    const s = socioDe(sesion.estado, padron);
    const pendiente = ({
      cobertura: 'qué práctica o zona necesita', baja_motivo: 'el motivo de la baja', retencion: 'si acepta el descuento ofrecido (afirma=true) o insiste con la baja (niega=true)', deuda_opcion: 'si paga hoy o en plan de cuotas',
      deuda_comprobante: 'la foto del comprobante de transferencia', orden: 'la foto de la orden médica',
    } as Record<string, string>)[sesion.estado.flujo || ''] || '';
    let lectura: Lectura | undefined;
    try {
      lectura = await deps.leer(systemPrompt({ socio: s.nombre, plan: PLANES[s.plan].nombre, zona: s.zona, pendiente, hoy }), texto, media);
    } catch (e) {
      console.log('AMF IA', String(e));
      lectura = undefined;
    }
    r = lectura ? turno(sesion.estado, lectura, hoy, padron)
      : { salida: 'RESPONDER', respuesta: 'Disculpá, tuve un problema para procesar tu mensaje. ¿Me lo repetís?', estado: sesion.estado };
  }
  if (r.caso) {
    await db('amf_casos', { method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ contact_ref: ref, socio: socioDe(r.estado, padron).nro_socio, tipo: r.caso.tipo, resumen: r.caso.resumen, datos: r.caso.datos }) });
  }
  await guardar({ contact_ref: ref, estado: r.estado, ultimo_id: body.message_id || null, ultima_respuesta: { ...r, caso: undefined }, ...traza });
  return r;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'METODO' });
  const token = Deno.env.get('AMF_INTEGRATION_TOKEN') || '';
  if (!igual(req.headers.get('X-AMF-Integration') || '', token)) return json(401, { error: 'NO_AUTORIZADO' });
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: 'JSON' }); }
  if (!body || typeof body.contact_id !== 'string') return json(400, { error: 'CONTACTO' });
  try {
    const r = await atender(body);
    if (r.ignorar) return json(200, { ok: true, salida: 'IGNORAR', respuesta: '' });
    return json(200, { ok: true, salida: r.salida, respuesta: r.respuesta, nota: r.nota || '', prioridad: r.prioridad || 'normal' });
  } catch (e) {
    console.log('AMF ERROR', String(e));
    return json(200, { ok: false, salida: 'RESPONDER', respuesta: 'Disculpá, tuve un problema técnico. Probá de nuevo en un momento 🙏' });
  }
});
