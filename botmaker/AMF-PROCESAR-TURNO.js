/* AMF-PROCESAR-TURNO · Demo Atención al Socio
 * Una llamada HTTP por mensaje. Deja amf_respuesta, amf_salida, amf_nota y amf_prioridad.
 * La caja de Botmaker que sigue muestra ${amf_respuesta}.
 * Variables a crear a mano en Botmaker: amf_respuesta, amf_salida, amf_nota, amf_prioridad, amf_ultimo_id.
 * La credencial viaja como Secret de Botmaker (bmSecret) en el header X-AMF-Integration.
 */
const CONFIG = {
  url: 'https://bfflzbhrtaqenofharyt.supabase.co/functions/v1/amffa-bot',
};
const ERROR_MESSAGE = 'Disculpá, no pude procesar tu mensaje. Probá de nuevo en un momento 🙏';

function show(salida, texto, nota, prioridad) {
  user.set('amf_respuesta', texto || '');
  user.set('amf_salida', salida);
  user.set('amf_nota', nota || '');
  user.set('amf_prioridad', prioridad || 'normal');
}

function urls(value, type) {
  if (!Array.isArray(value)) return [];
  return value.filter(v => typeof v === 'string' && v.startsWith('https://') && v.length < 2048).map(url => ({ type, url }));
}

async function main() {
  show('IGNORAR', '');
  const native = context.userData || {};
  const message = context.message || {};
  const contact = String(native.PLATFORM_CONTACT_ID || '').replace(/\D/g, '');
  if (!contact) return;
  const text = typeof message.MESSAGE === 'string' ? message.MESSAGE : '';
  const attachments = [...urls(message.AUDIOS_URLS, 'audio'), ...urls(message.IMAGES_URLS, 'image')].slice(0, 2);
  if (!text.trim() && !attachments.length) return;
  const id = String(message._id_ || native.variables?.lastUserMessageID || '');
  if (id && user.get('amf_ultimo_id') === id) return;

  let response;
  try {
    response = await rp({
      uri: CONFIG.url, method: 'POST', bmSecret: true, json: true, timeout: 25000,
      simple: false, resolveWithFullResponse: true,
      headers: { 'Content-Type': 'application/json' },
      body: { contact_id: contact, channel_id: String(native.CHAT_CHANNEL_ID || ''), message_id: id, text, attachments },
    });
  } catch (e) {
    bmconsole.log('AMF: sin respuesta del servidor');
    return show('RESPONDER', ERROR_MESSAGE);
  }
  const body = response && response.body;
  if (!response || response.statusCode !== 200 || !body || typeof body.salida !== 'string') {
    bmconsole.log('AMF: respuesta inválida http=' + (response && response.statusCode));
    return show('RESPONDER', ERROR_MESSAGE);
  }
  if (id) user.set('amf_ultimo_id', id);
  if (body.salida === 'IGNORAR') return;
  show(body.salida === 'DERIVAR' ? 'DERIVAR' : 'RESPONDER', body.respuesta, body.nota, body.prioridad);
}

main().catch(() => show('RESPONDER', ERROR_MESSAGE)).finally(() => result.done());
