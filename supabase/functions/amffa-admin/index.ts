// amffa-admin · API del panel de la demo (Socios, Prácticas, Base de conocimiento).
// Sólo responde con la clave del panel (secret AMF_ADMIN_CLAVE) y sólo toca las tablas de la demo.
import { socioDesdeFila, type FilaPadron } from '../amffa-bot/data.ts';
import { deuda, textoAvisoDeuda } from '../amffa-bot/rules.ts';
const ORIGENES = ['https://jonatan-mctechlab.github.io'];

type Campo = { tipo: 'texto' | 'entero' | 'bool' | 'fecha'; requerido?: boolean; opciones?: string[]; max?: number };
const TABLAS: Record<string, { tabla: string; campos: Record<string, Campo>; orden: string; soloLectura?: boolean }> = {
  socios: {
    tabla: 'amf_socios', orden: 'id',
    campos: {
      id: { tipo: 'texto', requerido: true, max: 40 }, nombre: { tipo: 'texto', requerido: true, max: 80 },
      dni: { tipo: 'texto', requerido: true, max: 12 }, nro_socio: { tipo: 'texto', requerido: true, max: 20 },
      plan: { tipo: 'texto', requerido: true, opciones: ['balance', 'premium_plata', 'premium_oro'] }, zona: { tipo: 'texto', requerido: true, max: 40 },
      alta: { tipo: 'fecha', requerido: true }, cuotas_adeudadas: { tipo: 'entero' },
      target: { tipo: 'texto', requerido: true, opciones: ['estandar', 'rentable', 'muy_rentable'] }, telefono: { tipo: 'texto', max: 20 }, activo: { tipo: 'bool' },
    },
  },
  practicas: {
    tabla: 'amf_practicas', orden: 'id',
    campos: {
      id: { tipo: 'texto', requerido: true, max: 40 }, nombre: { tipo: 'texto', requerido: true, max: 80 }, sinonimos: { tipo: 'texto', max: 300 },
      autorizacion: { tipo: 'texto', requerido: true, opciones: ['automatica', 'auditoria'] }, vigencia_orden_dias: { tipo: 'entero' },
      planes: { tipo: 'texto', requerido: true, max: 40 }, cobertura_pct: { tipo: 'entero' }, copago: { tipo: 'entero' },
      valor_referencia: { tipo: 'entero' }, activa: { tipo: 'bool' },
    },
  },
  retencion: {
    tabla: 'amf_retencion', orden: 'target,instancia',
    campos: {
      id: { tipo: 'texto', requerido: true, max: 40 }, target: { tipo: 'texto', requerido: true, opciones: ['rentable', 'muy_rentable', 'estandar'] },
      instancia: { tipo: 'entero', requerido: true }, descuento_pct: { tipo: 'entero', requerido: true }, meses: { tipo: 'entero', requerido: true }, activo: { tipo: 'bool' },
    },
  },
  casos: {
    tabla: 'amf_casos', orden: 'creado.desc', soloLectura: true,
    campos: { id: { tipo: 'entero' }, creado: { tipo: 'texto' }, socio: { tipo: 'texto' }, tipo: { tipo: 'texto' }, resumen: { tipo: 'texto' } },
  },
  conocimiento: {
    tabla: 'amf_conocimiento', orden: 'id',
    campos: {
      id: { tipo: 'texto', requerido: true, max: 40 }, tema: { tipo: 'texto', requerido: true, max: 80 },
      palabras_clave: { tipo: 'texto', max: 300 }, respuesta: { tipo: 'texto', requerido: true, max: 1500 }, activo: { tipo: 'bool' },
    },
  },
};

function cors(req: Request) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGENES.includes(o) ? o : ORIGENES[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-AMF-Admin',
    'Vary': 'Origin',
  };
}
function igual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function db(path: string, init: RequestInit = {}) {
  const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const r = await fetch(`${url}/rest/v1/${path}`, {
    ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) throw new Error(t.slice(0, 300));
  return t ? JSON.parse(t) : null;
}

export function limpiar(def: Record<string, Campo>, fila: Record<string, unknown>): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  for (const [k, c] of Object.entries(def)) {
    const v = fila?.[k];
    if (v === undefined || v === null || v === '') {
      if (c.requerido) return `Falta ${k}`;
      if (c.tipo === 'bool') out[k] = true;
      continue;
    }
    if (c.tipo === 'entero') { const n = Number(v); if (!Number.isInteger(n) || n < 0) return `${k} debe ser un número entero`; out[k] = n; }
    else if (c.tipo === 'bool') out[k] = v === true || v === 'true';
    else if (c.tipo === 'fecha') { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return `${k} debe ser AAAA-MM-DD`; out[k] = String(v); }
    else {
      const s = String(v).trim();
      if (c.max && s.length > c.max) return `${k} es demasiado largo`;
      if (c.opciones && !c.opciones.includes(s)) return `${k} debe ser: ${c.opciones.join(' o ')}`;
      out[k] = k === 'dni' || k === 'telefono' ? s.replace(/\D/g, '') : s;
    }
  }
  if (typeof out.id === 'string' && !/^[a-z0-9_-]+$/i.test(out.id)) return 'id: sólo letras, números, guion y guion bajo';
  return out;
}

async function sha(v: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}
const VENTANA_MS = (23 * 60 + 45) * 60e3; // margen antes de las 24 h de WhatsApp

// Aviso de deuda desde el panel: mensaje normal por la API de Botmaker, sólo a testers y dentro de la ventana de 24 h.
// En producción, fuera de la ventana, iría una plantilla aprobada por Meta.
async function avisoDeuda(id: string): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!/^[a-z0-9_-]+$/i.test(id)) return { status: 400, body: { error: 'id inválido' } };
  const [fila] = await db(`amf_socios?id=eq.${id}&select=id,nombre,dni,nro_socio,plan,zona,alta,cuotas_adeudadas,target,telefono`) || [];
  const socio = fila && socioDesdeFila(fila as FilaPadron);
  if (!socio) return { status: 400, body: { error: 'Socio no encontrado' } };
  const d = deuda(socio);
  if (!d.cuotas) return { status: 400, body: { error: `${socio.nombre} está al día` } };
  const tel = String(fila.telefono || '').replace(/\D/g, '');
  if (tel.length < 10) return { status: 400, body: { error: 'Cargale un teléfono al socio y guardá' } };
  const testers = (Deno.env.get('AMF_TESTERS') || '').split(',').map((x) => x.replace(/\D/g, '').slice(-10)).filter(Boolean);
  if (!testers.includes(tel.slice(-10))) return { status: 400, body: { error: 'Por seguridad de la demo, sólo se envía a números de testers' } };
  const candidatos = [...new Set([tel, '549' + tel.slice(-10), '54' + tel.slice(-10)])];
  const refs = await Promise.all(candidatos.map((c) => sha('amf-contact-v1:' + c)));
  const sesiones: { contact_ref: string; estado: Record<string, unknown>; bm_channel: string | null; ultimo_mensaje: string | null }[] =
    await db(`amf_sesiones?contact_ref=in.(${refs.join(',')})&select=contact_ref,estado,bm_channel,ultimo_mensaje`) || [];
  const s = sesiones.filter((x) => x.bm_channel).sort((a, b) => String(b.ultimo_mensaje).localeCompare(String(a.ultimo_mensaje)))[0];
  if (!s) return { status: 400, body: { error: 'Ese número todavía no le escribió al bot. Mandale un "Hola" desde ese WhatsApp y reintentá' } };
  if (!s.ultimo_mensaje || Date.now() - Date.parse(s.ultimo_mensaje) > VENTANA_MS) {
    return { status: 400, body: { error: 'Pasaron más de 24 h desde el último mensaje de ese número: en producción iría una plantilla aprobada. Mandale un "Hola" y reintentá' } };
  }
  const contacto = candidatos[refs.indexOf(s.contact_ref)];
  const token = (Deno.env.get('AMF_BOTMAKER_TOKEN') || '').trim().replace(/^["']|["']$/g, '');
  if (!token) return { status: 500, body: { error: 'Falta el token de Botmaker' } };
  const texto = textoAvisoDeuda(socio, d);
  const r = await fetch('https://api.botmaker.com/v2.0/chats-actions/send-messages', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'access-token': token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ chat: { channelId: s.bm_channel, contactId: contacto }, messages: [{ text: texto }] }),
  });
  const detalle = (await r.text()).slice(0, 300);
  if (r.status !== 200 && r.status !== 202) {
    console.log('AMF ADMIN AVISO', r.status, `token_len=${token.length} canal=${s.bm_channel}`, detalle);
    return { status: 502, body: { error: `Botmaker no aceptó el envío (${r.status})` } };
  }
  // La conversación queda como del socio avisado, esperando que elija cómo pagar.
  const estado = { socio_id: socio.id, dni: socio.dni, flujo: 'deuda_opcion', bienvenida: true };
  await db(`amf_sesiones?contact_ref=eq.${s.contact_ref}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ estado, updated_at: new Date().toISOString() }) });
  await db('amf_casos', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
    contact_ref: s.contact_ref, socio: socio.nro_socio, tipo: 'aviso',
    resumen: `AVISO DE DEUDA ENVIADO · ${socio.nombre} · Socio ${socio.nro_socio} · ${d.cuotas} cuotas · ${'$' + d.capital.toLocaleString('es-AR')}`,
    datos: { socio: socio.nro_socio, cuotas: d.cuotas, capital: d.capital },
  }) });
  return { status: 200, body: { ok: true, mensaje: `Aviso enviado a ${socio.nombre}` } };
}

Deno.serve(async (req) => {
  const h = cors(req);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' });
  const clave = Deno.env.get('AMF_ADMIN_CLAVE') || '';
  if (!igual(req.headers.get('X-AMF-Admin') || '', clave)) return json(401, { error: 'Clave incorrecta' });
  let b: any;
  try { b = await req.json(); } catch { return json(400, { error: 'JSON inválido' }); }
  if (b?.accion === 'aviso_deuda') {
    try { const r = await avisoDeuda(String(b.id || '')); return json(r.status, r.body); }
    catch (e) { console.log('AMF ADMIN AVISO', String(e)); return json(500, { error: 'No se pudo enviar el aviso' }); }
  }
  const t = TABLAS[b?.tabla];
  if (!t) return json(400, { error: 'Tabla desconocida' });
  try {
    if (b.accion === 'leer') {
      return json(200, { filas: await db(`${t.tabla}?select=${Object.keys(t.campos).join(',')}&order=${t.orden}&limit=200`) });
    }
    if (t.soloLectura) return json(400, { error: 'Esta solapa es de solo lectura' });
    if (b.accion === 'guardar') {
      const fila = limpiar(t.campos, b.fila);
      if (typeof fila === 'string') return json(400, { error: fila });
      const r = await db(`${t.tabla}?on_conflict=id`, {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ ...fila, updated_at: new Date().toISOString() }),
      });
      return json(200, { fila: r?.[0] });
    }
    if (b.accion === 'borrar') {
      const id = String(b.id || '');
      if (!/^[a-z0-9_-]+$/i.test(id)) return json(400, { error: 'id inválido' });
      await db(`${t.tabla}?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return json(200, { ok: true });
    }
    return json(400, { error: 'Acción desconocida' });
  } catch (e) {
    const m = String(e);
    console.log('AMF ADMIN', m);
    return json(400, { error: /duplicate key/.test(m) ? 'Ya existe un registro con ese DNI, número o id' : 'No se pudo guardar' });
  }
});
