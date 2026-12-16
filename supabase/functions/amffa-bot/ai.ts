// IA: entiende el mensaje (texto, audio o foto) y extrae datos. No decide coberturas, montos ni autorizaciones.
import { catalogo, conocimiento, ZONAS } from './data.ts';

export type Media = { kind: 'image' | 'audio'; mimeType: string; data: string };
export type Lectura = {
  intencion: 'cobertura' | 'prestadores' | 'baja' | 'deuda' | 'cuenta_corriente' | 'autorizacion' | 'comprobante'
    | 'saludo' | 'humano' | 'faq' | 'respuesta' | 'otra';
  transcripcion?: string;
  practica?: string; zona?: string;
  motivo_baja?: string; motivo_categoria?: 'precio' | 'servicio' | 'cartilla' | 'mudanza' | 'otra_cobertura' | 'otro';
  opcion_pago?: 'pago_hoy' | 'plan_pago' | 'ninguna';
  afirma?: boolean; niega?: boolean;
  imagen_tipo?: 'orden' | 'comprobante' | 'otra' | 'ninguna';
  orden?: { legible?: boolean; socio_nombre?: string; dni?: string; nro_socio?: string; practica?: string; fecha_emision?: string; medico?: string; matricula?: string; diagnostico?: string };
  comprobante?: { monto?: number; fecha?: string; destino?: string; operacion?: string };
  tema_id?: string; fuera_de_alcance?: boolean;
};

const s = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    intencion: { type: 'string', enum: ['cobertura', 'prestadores', 'baja', 'deuda', 'cuenta_corriente', 'autorizacion', 'comprobante', 'saludo', 'humano', 'faq', 'respuesta', 'otra'] },
    transcripcion: s, practica: s, zona: s, motivo_baja: s,
    motivo_categoria: { type: 'string', enum: ['precio', 'servicio', 'cartilla', 'mudanza', 'otra_cobertura', 'otro'] },
    opcion_pago: { type: 'string', enum: ['pago_hoy', 'plan_pago', 'ninguna'] },
    afirma: { type: 'boolean' }, niega: { type: 'boolean' },
    imagen_tipo: { type: 'string', enum: ['orden', 'comprobante', 'otra', 'ninguna'] },
    orden: { type: 'object', properties: { legible: { type: 'boolean' }, socio_nombre: s, dni: s, nro_socio: s, practica: s, fecha_emision: s, medico: s, matricula: s, diagnostico: s } },
    comprobante: { type: 'object', properties: { monto: { type: 'number' }, fecha: s, destino: s, operacion: s } },
    tema_id: s, fuera_de_alcance: { type: 'boolean' },
  },
  required: ['intencion'],
};

export function systemPrompt(ctx: { socio: string; plan: string; zona: string; pendiente: string; hoy: string }) {
  return `Sos el lector de mensajes del asistente de WhatsApp de una entidad de salud (demo). Hoy es ${ctx.hoy}.
Socio: ${ctx.socio}, ${ctx.plan}, zona ${ctx.zona}. Lo que el asistente le preguntó o espera ahora: ${ctx.pendiente || 'nada en particular'}.
Tu trabajo es SOLO interpretar y extraer datos en JSON. Nunca inventes coberturas, montos, prestadores ni autorizaciones.
- Si hay audio: transcribilo literal en "transcripcion" y analizá lo que dice.
- Si hay imagen: clasificala en "imagen_tipo". Orden médica → completá "orden" con lo que se lea (fecha_emision en AAAA-MM-DD; legible=false si no se puede leer). Comprobante de transferencia → completá "comprobante" (monto como número, fecha AAAA-MM-DD, destino = alias/CBU/titular destino).
- "practica": usá el nombre más parecido de esta lista: ${catalogo().map((p) => p.nombre).join(' | ')}.
- "zona": una de ${ZONAS.join(', ')} si la menciona (barrio o localidad).
- Baja: si quiere darse de baja o irse, intencion=baja; si explica por qué, completá motivo_baja (sus palabras, breve) y motivo_categoria.
- Deuda: si elige pagar hoy/todo → opcion_pago=pago_hoy; cuotas/plan → plan_pago.
- Si responde a lo que el asistente esperaba (un sí/no, una zona, un motivo), intencion=respuesta y completá afirma/niega y los campos.
- Nunca redactes respuestas: el asistente sólo envía textos aprobados.
- Base de conocimiento (temas permitidos). Si pregunta algo de estos temas, intencion=faq y "tema_id" = el id exacto:
${conocimiento().map((k) => `  ${k.id}: ${k.tema} (${k.palabras_clave})`).join('\n') || '  (vacía)'}
- "fuera_de_alcance"=true si pide algo que no es una consulta de salud de su plan ni está en la base de conocimiento: planes o servicios de otras empresas, productos o temas ajenos (ej.: comprar una pelota, el clima, política). En ese caso intencion=otra.`;
}

const PRIMARY = () => Deno.env.get('AMF_GEMINI_MODEL') || 'gemini-3.5-flash';
const FALLBACK = 'gemini-2.5-flash-lite';

export async function leer(system: string, texto: string, media: Media[], fetcher = fetch): Promise<Lectura> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY_FALTANTE');
  let last: unknown;
  for (const model of [PRIMARY(), FALLBACK]) {
    try {
      const r = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(14000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: texto || '(sin texto)' }, ...media.map((m) => ({ inlineData: { mimeType: m.mimeType, data: m.data } }))] }],
          generationConfig: {
            responseMimeType: 'application/json', responseJsonSchema: SCHEMA, maxOutputTokens: 2048,
            thinkingConfig: model === FALLBACK ? { thinkingBudget: 0 } : { thinkingLevel: 'MINIMAL' },
          },
        }),
      });
      if (!r.ok) throw new Error('GEMINI_HTTP_' + r.status);
      const data = await r.json();
      const out = (data?.candidates?.[0]?.content?.parts || []).filter((p: any) => !p.thought && typeof p.text === 'string').map((p: any) => p.text).join('');
      const parsed = JSON.parse(out.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, ''));
      if (!parsed || typeof parsed.intencion !== 'string') throw new Error('GEMINI_SALIDA_INVALIDA');
      return parsed as Lectura;
    } catch (e) { last = e; }
  }
  throw last instanceof Error ? last : new Error('GEMINI_NO_DISPONIBLE');
}

// ─────────────── Adjuntos de Botmaker ───────────────
const SIGNER = 'https://api.botmaker.com/v2.0/private-media/temp-access-link';
const TRUSTED = new Set(['storage.googleapis.com', 'cdn.botmaker.com', 'cdn2.botmaker.com']);
const MAX = 6 * 1024 * 1024;

function sniff(kind: 'image' | 'audio', b: Uint8Array, ct: string): string | null {
  const str = (a: number, z: number) => String.fromCharCode(...b.subarray(a, z));
  if (kind === 'image') {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x89 && str(1, 4) === 'PNG') return 'image/png';
    if (str(0, 4) === 'RIFF' && str(8, 12) === 'WEBP') return 'image/webp';
    if (str(4, 8) === 'ftyp' && /hei[cx]|mif1/.test(str(8, 12))) return 'image/heic';
    if (/^image\/(jpeg|png|webp|heic|heif)$/.test(ct)) return ct;
    return null;
  }
  if (str(0, 4) === 'OggS') return 'audio/ogg';
  if (str(0, 4) === 'RIFF' && str(8, 12) === 'WAVE') return 'audio/wav';
  if (str(0, 4) === 'fLaC') return 'audio/flac';
  if (str(0, 3) === 'ID3') return 'audio/mp3';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'audio/mp3';
  if (str(4, 8) === 'ftyp') return 'audio/mp4';
  if (str(0, 5) === '#!AMR') return 'audio/amr';
  if (/^audio\/(ogg|mpeg|mp3|aac|wav|flac|mp4|m4a|webm|amr)$/.test(ct)) return ct === 'audio/mpeg' ? 'audio/mp3' : ct;
  return null;
}

export async function descargar(att: { type: string; url: string }): Promise<Media | string> {
  const kind = att.type === 'audio' ? 'audio' : att.type === 'image' ? 'image' : null;
  if (!kind) return 'TIPO';
  let url: URL;
  try { url = new URL(att.url); } catch { return 'URL'; }
  if (url.protocol !== 'https:' || !TRUSTED.has(url.hostname)) return 'ORIGEN';
  const signal = AbortSignal.timeout(6000);
  let target = url;
  if (url.hostname === 'storage.googleapis.com' && url.pathname.startsWith('/secured-cdn/')) {
    const token = (Deno.env.get('AMF_BOTMAKER_TOKEN') || '').trim().replace(/^["']|["']$/g, '');
    if (!token) return 'TOKEN_FALTANTE';
    const signer = new URL(SIGNER);
    signer.searchParams.set('file-url', url.href); signer.searchParams.set('expire-minutes', '2');
    const r = await fetch(signer, { signal, headers: { 'access-token': token } });
    if (!r.ok) return 'FIRMA_' + r.status;
    let v = (await r.text()).trim();
    if (v.startsWith('{') || v.startsWith('"')) { try { const p = JSON.parse(v); v = typeof p === 'string' ? p : p?.url ?? p?.link ?? p?.tempAccessLink ?? ''; } catch { return 'FIRMA'; } }
    try { target = new URL(v); } catch { return 'FIRMA'; }
    if (!TRUSTED.has(target.hostname)) return 'FIRMA_ORIGEN';
  }
  let res = await fetch(target, { signal, redirect: 'manual' });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location'); await res.body?.cancel();
    let next: URL;
    try { next = new URL(loc || '', target); } catch { return 'REDIRECCION'; }
    if (next.protocol !== 'https:' || !TRUSTED.has(next.hostname)) return 'REDIRECCION_ORIGEN';
    res = await fetch(next, { signal, redirect: 'error' });
  }
  if (!res.ok) return 'HTTP_' + res.status;
  const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > MAX) return 'GRANDE';
  const mimeType = sniff(kind, buf, ct);
  if (!mimeType) {
    const head = Array.from(buf.subarray(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
    return `FORMATO ${kind} ct=${ct} head=${head} bytes=${buf.length} firmado=${target !== url}`;
  }
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { kind, mimeType, data: btoa(bin) };
}
