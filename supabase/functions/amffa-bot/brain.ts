// Lógica de cada turno. Pura: recibe estado + lectura de la IA y devuelve respuesta, estado y caso.
import { conocimiento, ofertasDe, PLANES, SOCIOS, TARGETS, type Oferta, type Socio } from './data.ts';
import type { Lectura } from './ai.ts';
import {
  cobertura, decidirOrden, deuda, fechaAR, findPractica, findZona, pesos, resumenRetencion,
  textoAvisoDeuda, textoCobertura, textoCuentaCorriente, textoDatosPago, validarComprobante,
} from './rules.ts';

export type Flujo = null | 'cobertura' | 'baja_motivo' | 'retencion' | 'deuda_opcion' | 'deuda_comprobante' | 'orden';
export type Estado = {
  socio_id: string; flujo: Flujo; bienvenida: boolean; dni?: string;
  practica?: string; zona?: string; deuda_monto?: number; intentos_comprobante?: number;
  ret_instancia?: number; ret_motivo?: string; ret_categoria?: string;
};
export type Caso = { tipo: 'baja' | 'retencion' | 'autorizacion' | 'pago' | 'deuda_excepcion' | 'derivacion'; resumen: string; datos: Record<string, unknown> };
export type Salida = { salida: 'RESPONDER' | 'DERIVAR'; respuesta: string; nota?: string; prioridad?: 'normal' | 'alta'; estado: Estado; caso?: Caso };

export const socioDe = (e: Estado, padron: Socio[] = SOCIOS): Socio => padron.find((s) => s.id === e.socio_id) || padron[0] || SOCIOS[0];
export const estadoInicial = (): Estado => ({ socio_id: SOCIOS[0].id, flujo: null, bienvenida: false });
const nombre = (s: Socio) => s.nombre.split(' ')[0];

export const ayuda = (padron: Socio[]) => `🧪 *Comandos de demo*
#aviso · simula el aviso de deuda que envía la entidad
#reiniciar · cierra la sesión y vuelve a pedir el DNI

*Padrón de socios (DNI para ingresar)*
${padron.map((s) => `• ${s.nombre} · DNI ${s.dni} · ${PLANES[s.plan].nombre} · ${s.zona}${s.cuotas_adeudadas ? ` · ${s.cuotas_adeudadas} cuotas adeudadas` : ''}`).join('\n')}`;

// Socios con deuda: una mención breve al inicio, con la opción de mandar el comprobante si ya pagó.
function avisoDeuda(s: Socio) {
  const d = deuda(s);
  if (!d.cuotas) return '';
  return `💳 Te figuran *${d.cuotas} ${d.cuotas === 1 ? 'cuota pendiente' : 'cuotas pendientes'}* (${pesos(d.capital)}). Si ya pagaste, mandame la *foto del comprobante* y lo registro; si no, escribime *"quiero pagar"* y te paso las opciones.\n\n`;
}
export function bienvenida(s: Socio) {
  return `¡Hola ${nombre(s)}! 👋 Soy el asistente virtual de *Atención al Socio*.
${avisoDeuda(s) ? '\n' + avisoDeuda(s) : ''}Te puedo ayudar con:
• Coberturas y prestadores de tu plan
• Autorizaciones (mandame la foto de la orden 📸)
• Tu cuenta corriente y pagos
También podés mandarme un *audio* 🎙️. ¿En qué te ayudo?`;
}

export const FUERA_DE_ALCANCE = `Eso no lo puedo resolver por este canal 🙏 Te puedo ayudar con:
• Coberturas y prestadores de tu plan
• Autorizaciones de órdenes médicas
• Tu cuenta corriente y pagos
• Consultas generales (horarios, credencial, reintegros, urgencias)
Si preferís, escribí *humano* y te paso con una persona.`;

// Identidad: nadie pasa sin un DNI que esté en el padrón. Se vuelve a chequear en cada mensaje,
// así que si el padrón cambia en vivo la sesión se cierra.
const PEDIR_DNI = `¡Hola! 👋 Soy el asistente virtual de *Atención al Socio*.
Para ayudarte, primero necesito validar tu identidad: ¿me pasás tu *DNI*? (solo números)`;
const fmtDni = (d: string) => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function identidad(texto: string, e: Estado, padron: Socio[]): { salida?: Salida; estado: Estado } {
  const t = texto.trim().toLowerCase();
  const fuera: Estado = { socio_id: '', flujo: null, bienvenida: false };
  const responder = (respuesta: string, estado: Estado): { salida: Salida; estado: Estado } => ({ salida: { salida: 'RESPONDER', respuesta, estado }, estado });
  if (t === '#reiniciar') return responder('🧪 Sesión cerrada.\n\n' + PEDIR_DNI, fuera);
  const actual = e.dni ? padron.find((s) => s.dni === e.dni) : undefined;
  if (actual) return { estado: { ...e, socio_id: actual.id } };
  if (t === '#ayuda') return responder(ayuda(padron), e);
  const dni = (texto.match(/(?<!\d)\d{1,2}[.\s]?\d{3}[.\s]?\d{3}(?!\d)/)?.[0] || '').replace(/\D/g, '');
  if (dni.length >= 7) {
    const s = padron.find((x) => x.dni === dni);
    if (s) {
      return responder(`✅ Validé tus datos en el padrón: *${s.nombre}* · Socio ${s.nro_socio} · ${PLANES[s.plan].nombre} · ${s.zona}.\n\n${bienvenida(s)}`,
        { socio_id: s.id, flujo: null, bienvenida: true, dni });
    }
    return responder(`❌ No encuentro el DNI *${fmtDni(dni)}* en el padrón de socios, así que no puedo darte acceso a tu información. Revisá el número y escribilo de nuevo 🙏`, fuera);
  }
  if (e.dni) return responder('⚠️ Tus datos ya no coinciden con el padrón de socios, así que cerré tu sesión por seguridad. ¿Me pasás tu *DNI* de nuevo?', fuera);
  return responder(PEDIR_DNI, fuera);
}

// Comandos de demo: se resuelven sin IA. #reiniciar lo resuelve index (identidad).
export function comando(texto: string, e: Estado, padron: Socio[] = SOCIOS): Salida | undefined {
  const t = texto.trim().toLowerCase();
  if (!t.startsWith('#')) return undefined;
  if (t === '#aviso') {
    const s = socioDe(e, padron);
    const d = deuda(s);
    if (!d.cuotas) return { salida: 'RESPONDER', respuesta: `🧪 ${s.nombre} está al día. Para probar el aviso, ingresá con un socio que tenga cuotas adeudadas (o cargale deuda en el padrón).`, estado: e };
    return { salida: 'RESPONDER', respuesta: textoAvisoDeuda(s, d), estado: { ...e, flujo: 'deuda_opcion', bienvenida: true } };
  }
  return { salida: 'RESPONDER', respuesta: ayuda(padron), estado: e };
}

const derivar = (respuesta: string, nota: string, estado: Estado, caso: Caso, prioridad: 'normal' | 'alta' = 'normal'): Salida =>
  ({ salida: 'DERIVAR', respuesta, nota, prioridad, estado: { ...estado, flujo: null }, caso });

export function turno(e0: Estado, l: Lectura, hoy: string, padron: Socio[] = SOCIOS): Salida {
  const s = socioDe(e0, padron);
  const e: Estado = { ...e0 };
  const pre: string[] = [];
  if (l.transcripcion?.trim()) pre.push(`🎙️ _Te escuché:_ «${l.transcripcion.trim().slice(0, 300)}»`);
  const out = (respuesta: string, estado: Estado = e, caso?: Caso): Salida =>
    ({ salida: 'RESPONDER', respuesta: [...pre, respuesta].join('\n\n'), estado: { ...estado, bienvenida: true }, ...(caso ? { caso } : {}) });
  const der = (respuesta: string, nota: string, caso: Caso, prioridad: 'normal' | 'alta' = 'normal') =>
    derivar([...pre, respuesta].join('\n\n'), nota, { ...e, bienvenida: true }, caso, prioridad);

  // 1) Imágenes: orden médica o comprobante.
  if (l.imagen_tipo === 'orden' || (l.orden && (l.intencion === 'autorizacion' || e.flujo === 'orden'))) return ordenMedica(s, e, l, hoy, out, der);
  if (l.imagen_tipo === 'comprobante' || (l.comprobante?.monto && e.flujo === 'deuda_comprobante')) return comprobante(s, e, l, hoy, out, der);
  if (l.imagen_tipo === 'otra') return out('Recibí la imagen, pero no parece una orden médica ni un comprobante. ¿Me contás qué necesitás?');

  // 2) Respuestas a lo que el bot estaba esperando.
  if (e.flujo === 'retencion') {
    const r = respuestaRetencion(s, e, l, hoy, out, der);
    if (r) return r;
  }
  if (e.flujo === 'baja_motivo' && (l.motivo_baja || l.intencion === 'respuesta' || l.intencion === 'baja' || l.intencion === 'otra')) {
    return baja(s, e, l.motivo_baja || l.transcripcion || '', l.motivo_categoria || 'otro', hoy, out, der);
  }
  if (e.flujo === 'deuda_opcion' && (l.opcion_pago === 'pago_hoy' || l.opcion_pago === 'plan_pago')) return opcionPago(s, e, l.opcion_pago, out);
  if (e.flujo === 'cobertura' && (l.practica || l.zona) && !['baja', 'deuda', 'cuenta_corriente', 'humano'].includes(l.intencion)) {
    return consultaCobertura(s, e, l, out);
  }

  // 3) Fuera de lo que la entidad define: respuesta fija, nunca texto libre.
  if (l.fuera_de_alcance) return out(FUERA_DE_ALCANCE);

  // 4) Intenciones nuevas.
  switch (l.intencion) {
    case 'cobertura': case 'prestadores': return consultaCobertura(s, e, l, out);
    case 'autorizacion': return out('Dale 📋 Mandame una *foto de la orden médica* (que se vea completa: tus datos, la práctica, la fecha y la firma del médico) y la gestiono ahora.', { ...e, flujo: 'orden' });
    case 'baja':
      if (l.motivo_baja) return baja(s, e, l.motivo_baja, l.motivo_categoria || 'otro', hoy, out, der);
      return out(`Lamento que estés pensando en irte, ${nombre(s)} 😔 Antes de pasarte con el equipo, ¿me contás por qué querés darte de baja? Así lo dejamos registrado y te pueden dar una mejor respuesta.`, { ...e, flujo: 'baja_motivo' });
    case 'deuda': {
      const d = deuda(s);
      if (!d.cuotas) return out(`Estás al día ✅ No tenés cuotas pendientes, ${nombre(s)}.`);
      if (d.excepcion) return excepcionDeuda(s, e, d.excepcion, der);
      return out(textoAvisoDeuda(s, d), { ...e, flujo: 'deuda_opcion' });
    }
    case 'comprobante': return out('Mandame la *foto del comprobante* 🧾 y lo registro para Tesorería.', { ...e, flujo: 'deuda_comprobante' });
    case 'cuenta_corriente': {
      const d = deuda(s);
      if (!d.cuotas || d.excepcion) return out(textoCuentaCorriente(s));
      return out(`${textoCuentaCorriente(s)}\n\n¿Querés regularizarlo? Podés *pagar hoy ${pesos(d.pago_hoy)}* (te bonificamos el recargo) o en *${d.plan_cuotas} cuotas de ${pesos(d.valor_cuota_plan)}* sin interés.`, { ...e, flujo: 'deuda_opcion' });
    }
    case 'humano':
      return der('Te paso con una persona del equipo 🙌 En breve te responden por acá.',
        `DERIVACIÓN · ${s.nombre} · Socio ${s.nro_socio} · ${PLANES[s.plan].nombre}\nPidió hablar con una persona.`,
        { tipo: 'derivacion', resumen: 'Pidió una persona', datos: { socio: s.nro_socio } });
  }
  if (e.flujo === 'deuda_opcion') return out('¿Preferís *pagar hoy* (te bonificamos el recargo) o un *plan de cuotas* sin interés?');
  if (!e0.bienvenida || l.intencion === 'saludo') return out(bienvenida(s));
  const tema = conocimiento().find((k) => k.id === l.tema_id);
  if (tema) return out(`${tema.respuesta}\n\n¿En qué más te ayudo?`);
  return out(FUERA_DE_ALCANCE);
}

type Out = (r: string, e?: Estado, c?: Caso) => Salida;
type Der = (r: string, nota: string, c: Caso, p?: 'normal' | 'alta') => Salida;

function consultaCobertura(s: Socio, e: Estado, l: Lectura, out: Out): Salida {
  const practica = findPractica(l.practica) || findPractica(e.practica);
  const zona = findZona(l.zona) || e.zona;
  if (!practica) return out('¿Qué práctica o estudio necesitás? (por ejemplo: resonancia, ecografía, kinesiología, consulta con especialista)', { ...e, flujo: 'cobertura', zona });
  const r = cobertura(s, practica);
  return out(textoCobertura(s, r, zona), { ...e, flujo: r.autorizacion ? 'orden' : null, practica: practica.id, zona });
}

// Baja: primero se registra el motivo; si el target del socio tiene ofertas, se ofrecen en orden.
// Si rechaza todas (o no hay modelo para su target), se deriva al agente con el resumen de retención.
const cuotaCon = (s: Socio, o: Oferta) => Math.round(PLANES[s.plan].cuota * (100 - o.descuento_pct) / 100);
function textoOferta(s: Socio, o: Oferta, n: number) {
  const det = `*${o.descuento_pct}% de descuento en tu cuota durante ${o.meses} meses* (pagarías ${pesos(cuotaCon(s, o))} en lugar de ${pesos(PLANES[s.plan].cuota)})`;
  return n === 1
    ? `Gracias por contarme, ${nombre(s)} 🙏 Dejé registrado el motivo.\n\nAntes de avanzar con la baja, queremos que te quedes: te ofrecemos ${det}. ¿Lo aceptás?`
    : `Te entiendo. Hagamos un último esfuerzo: te ofrecemos ${det}. ¿Te quedás con nosotros?`;
}
function derivarBaja(s: Socio, motivo: string, categoria: string, hoy: string, rechazadas: Oferta[], der: Der): Salida {
  const extra = `Target: ${TARGETS[s.target]} · ` + (rechazadas.length
    ? `Rechazó ${rechazadas.length} ofertas: ${rechazadas.map((o) => `${o.descuento_pct}% x ${o.meses} meses`).join('; ')}`
    : 'Sin modelo de retención automática para su target');
  const nota = resumenRetencion(s, motivo, categoria, hoy) + '\n' + extra;
  const txt = rechazadas.length
    ? `Entendido, ${nombre(s)}. Te paso con una persona del equipo para avanzar con tu baja; ya tiene todo el detalle, no vas a tener que repetir nada 🙏`
    : `Gracias por contarme, ${nombre(s)} 🙏 Dejé registrado el motivo. Te paso con una persona del equipo que va a revisar tu caso y comunicarse con vos.`;
  return der(txt, nota, { tipo: 'baja', resumen: nota, datos: { socio: s.nro_socio, motivo, categoria, target: s.target, ofertas_rechazadas: rechazadas.map((o) => o.id) } }, 'alta');
}
function baja(s: Socio, e: Estado, motivo: string, categoria: string, hoy: string, out: Out, der: Der): Salida {
  const ofertas = ofertasDe(s.target);
  if (!ofertas.length) return derivarBaja(s, motivo, categoria, hoy, [], der);
  return out(textoOferta(s, ofertas[0], 1), { ...e, flujo: 'retencion', ret_instancia: 1, ret_motivo: motivo, ret_categoria: categoria });
}
function respuestaRetencion(s: Socio, e: Estado, l: Lectura, hoy: string, out: Out, der: Der): Salida | undefined {
  const ofertas = ofertasDe(s.target);
  const n = e.ret_instancia || 1;
  const actual = ofertas[n - 1];
  const fin = { ...e, flujo: null as Flujo, ret_instancia: undefined, ret_motivo: undefined, ret_categoria: undefined };
  if (!actual) return derivarBaja(s, e.ret_motivo || '', e.ret_categoria || 'otro', hoy, ofertas, der);
  if (l.afirma && !l.niega) {
    const resumen = `RETENCIÓN ACEPTADA · ${s.nombre} · Socio ${s.nro_socio} · ${PLANES[s.plan].nombre} · Target ${TARGETS[s.target]}\nOferta ${n}: ${actual.descuento_pct}% x ${actual.meses} meses (cuota ${pesos(cuotaCon(s, actual))}) · Motivo de baja: ${e.ret_motivo || '-'}`;
    return out(`¡Buenísimo, ${nombre(s)}! 🙌 Te aplicamos el *${actual.descuento_pct}% de descuento durante ${actual.meses} meses* a partir de tu próxima cuota. Queda registrado y seguís con nosotros 💙`,
      fin, { tipo: 'retencion', resumen, datos: { socio: s.nro_socio, oferta: actual.id, motivo: e.ret_motivo, target: s.target } });
  }
  if (l.niega || l.intencion === 'baja') {
    const sig = ofertas[n];
    if (sig) return out(textoOferta(s, sig, n + 1), { ...e, ret_instancia: n + 1 });
    return derivarBaja(s, e.ret_motivo || '', e.ret_categoria || 'otro', hoy, ofertas.slice(0, n), der);
  }
  if (l.intencion === 'respuesta' || l.intencion === 'otra') return out('¿Aceptás el descuento o preferís seguir con la baja?');
  return undefined;
}

function excepcionDeuda(s: Socio, e: Estado, motivo: string, der: Der): Salida {
  const d = deuda(s);
  const nota = `DEUDA · EXCEPCIÓN · ${s.nombre} · Socio ${s.nro_socio}\n${d.cuotas} cuotas · ${pesos(d.capital)} · Motivo: ${motivo}`;
  return der('Tu caso necesita una propuesta especial. Te paso con Tesorería para encontrar la mejor opción 🙌', nota,
    { tipo: 'deuda_excepcion', resumen: nota, datos: { socio: s.nro_socio, cuotas: d.cuotas } });
}

function opcionPago(s: Socio, e: Estado, opcion: 'pago_hoy' | 'plan_pago', out: Out): Salida {
  const d = deuda(s);
  if (opcion === 'pago_hoy') return out(textoDatosPago(d.pago_hoy, 'Te bonificamos el recargo 🎉'), { ...e, flujo: 'deuda_comprobante', deuda_monto: d.pago_hoy, intentos_comprobante: 0 });
  return out(textoDatosPago(d.valor_cuota_plan, `Armamos un *plan de ${d.plan_cuotas} cuotas* sin interés de ${pesos(d.valor_cuota_plan)}. Hoy abonás la primera.`),
    { ...e, flujo: 'deuda_comprobante', deuda_monto: d.valor_cuota_plan, intentos_comprobante: 0 });
}

function comprobante(s: Socio, e: Estado, l: Lectura, hoy: string, out: Out, der: Der): Salida {
  const c = l.comprobante || {};
  // Si no venía de un acuerdo en la conversación, se contrasta contra la deuda del padrón.
  const d = deuda(s);
  const candidatos = e.deuda_monto ? [e.deuda_monto] : d.cuotas ? [d.pago_hoy, d.valor_cuota_plan, d.total_con_recargo] : [];
  const leido = `🧾 _Leí tu comprobante:_ ${c.monto ? pesos(c.monto) : 'monto sin leer'}${c.fecha ? ' · ' + fechaAR(c.fecha) : ''}${c.destino ? ' · destino ' + c.destino : ''}`;
  if (!candidatos.length) {
    return out(`${leido}\n\nNo te figura deuda pendiente en tu cuenta, ${nombre(s)}. Lo dejo registrado para que Tesorería lo revise y te contacte si hace falta 🙌`, { ...e, flujo: null },
      { tipo: 'pago', resumen: `COMPROBANTE SIN DEUDA EN PADRÓN · ${s.nombre} · Socio ${s.nro_socio} · Leído ${c.monto ? pesos(c.monto) : '-'} · a revisar por Tesorería`, datos: { socio: s.nro_socio, ...c } });
  }
  const esperado = candidatos.find((x) => c.monto && Math.round(c.monto) === Math.round(x)) ?? candidatos[0];
  const v = validarComprobante(c, esperado, hoy);
  if (v.ok) {
    return out(`${leido}\n\n¡Gracias, ${nombre(s)}! ✅ Coincide con lo acordado. Quedó registrado y Tesorería lo confirma en el día.`, { ...e, flujo: null, deuda_monto: undefined },
      { tipo: 'pago', resumen: `Pago ${pesos(esperado)} · ${s.nombre} · Socio ${s.nro_socio} · pendiente de control`, datos: { socio: s.nro_socio, esperado, ...c } });
  }
  const intentos = (e.intentos_comprobante || 0) + 1;
  if (intentos >= 2) {
    const nota = `PAGO A REVISAR · ${s.nombre} · Socio ${s.nro_socio}\nEsperado ${pesos(esperado)} · Leído: ${JSON.stringify(c)}\nObservaciones: ${v.motivos.join('; ')}`;
    return der(`${leido}\n\nHay algo que no me cierra (${v.motivos.join(', ')}). Te paso con Tesorería para revisarlo 🙌`, nota,
      { tipo: 'pago', resumen: nota, datos: { socio: s.nro_socio, esperado, ...c } });
  }
  return out(`${leido}\n\nMmm, ${v.motivos.join(' y ')}. ¿Lo revisás y me mandás el comprobante correcto?`, { ...e, intentos_comprobante: intentos });
}

function ordenMedica(s: Socio, e: Estado, l: Lectura, hoy: string, out: Out, der: Der): Salida {
  const o = l.orden || {};
  const d = decidirOrden(s, o, hoy);
  const consultada = findPractica(e.practica);
  const dePractica = d.tipo === 'autorizada' || d.tipo === 'derivar' ? d.practica : undefined;
  const distinta = consultada && dePractica && dePractica.id !== consultada.id;
  const aviso = distinta ? `\n\n⚠️ Ojo: antes me consultaste por *${consultada!.nombre}*, pero esta orden es de *${dePractica!.nombre}*. Si también necesitás ${consultada!.nombre.toLowerCase()}, mandame esa orden.` : '';
  const leido = (o.practica ? `📄 _Leí tu orden:_ ${o.practica}${o.medico ? ' · ' + o.medico : ''}${o.fecha_emision ? ' · emitida ' + fechaAR(o.fecha_emision) : ''}` : '📄 Recibí la orden.') + aviso;
  if (d.tipo === 'faltan') return out(`${leido}\n\nPara avanzar me falta ${d.faltan.join(', ')}. ¿Me la mandás?`, { ...e, flujo: 'orden' });
  if (d.tipo === 'rechazo') return out(`${leido}\n\nNo la puedo autorizar: ${d.motivo}. Si querés, te paso con Autorizaciones para revisarlo.`, { ...e, flujo: null });
  if (d.tipo === 'autorizada') {
    const r = cobertura(s, d.practica);
    return out(`${leido}\n\n✅ *¡Autorizada!* Nº *${d.numero}* · válida hasta ${fechaAR(d.vence)}.\nCobertura ${r.porcentaje}%${r.a_cargo_socio ? ` · a tu cargo ${pesos(r.a_cargo_socio)}` : ''}.\n\n${textoCobertura(s, r).split('\n\n').slice(1).join('\n\n') || ''}`.trim(),
      { ...e, flujo: null }, { tipo: 'autorizacion', resumen: `Autorizada ${d.numero} · ${d.practica.nombre} · ${s.nombre}`, datos: { socio: s.nro_socio, numero: d.numero, ...o } });
  }
  const nota = `AUTORIZACIÓN · ${s.nombre} · Socio ${s.nro_socio} · ${PLANES[s.plan].nombre}\nPráctica: ${d.practica?.nombre || o.practica} · Médico: ${o.medico || '-'} ${o.matricula ? '(MP ' + o.matricula + ')' : ''} · Emitida: ${o.fecha_emision || '-'}\nDiagnóstico: ${o.diagnostico || '-'}\nMotivo de derivación: ${d.motivo}`;
  return der(`${leido}\n\nEsta autorización la revisa el equipo de *Autorizaciones* (${d.motivo.toLowerCase()}). Ya les pasé el caso armado, así que no vas a tener que repetir nada 🙌`,
    nota, { tipo: 'autorizacion', resumen: nota, datos: { socio: s.nro_socio, ...o } });
}
