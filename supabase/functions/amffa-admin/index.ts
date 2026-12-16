// amffa-admin · API del panel de la demo (Socios, Prácticas, Base de conocimiento).
// Sólo responde con la clave del panel (secret AMF_ADMIN_CLAVE) y sólo toca las tres tablas editables.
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
      target: { tipo: 'texto', requerido: true, opciones: ['estandar', 'rentable', 'muy_rentable'] }, activo: { tipo: 'bool' },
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
      out[k] = k === 'dni' ? s.replace(/\D/g, '') : s;
    }
  }
  if (typeof out.id === 'string' && !/^[a-z0-9_-]+$/i.test(out.id)) return 'id: sólo letras, números, guion y guion bajo';
  return out;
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
