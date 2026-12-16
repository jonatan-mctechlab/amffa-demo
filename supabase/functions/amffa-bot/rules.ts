// Reglas determinísticas: la IA nunca decide cobertura, montos ni autorizaciones.
import {
  catalogo, COBRANZA, MAX_CUOTAS_PLAN, MAX_DEUDA_AUTOGESTION, PLANES, PRESTADORES, RECARGO_MORA,
  TOPE_AUTORIZACION_AUTOMATICA, VIGENCIA_ORDEN_DIAS, ZONAS, type Practica, type Prestador, type Socio,
} from './data.ts';

export const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9ñ\s/.-]/g, ' ').replace(/\s+/g, ' ').trim();
export const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-AR').replace(/,/g, '.');
export const fechaAR = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
export const hoyAR = (now: Date) => new Date(now.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function findPractica(text: string | undefined): Practica | undefined {
  const t = ' ' + norm(text || '') + ' ';
  if (!t.trim()) return undefined;
  const byId = catalogo().find((p) => norm(p.nombre) === t.trim() || p.id === t.trim());
  if (byId) return byId;
  let best: { p: Practica; len: number } | undefined;
  for (const p of catalogo()) for (const s of [p.nombre, ...p.sinonimos]) {
    const k = norm(s);
    if (k && t.includes(' ' + k)) {
      if (!best || k.length > best.len) best = { p, len: k.length };
    }
  }
  return best?.p;
}

export function findZona(text: string | undefined): string | undefined {
  const t = norm(text || '');
  return ZONAS.find((z) => t.includes(norm(z)));
}

export type ResultadoCobertura = {
  practica: Practica; plan: string; cubre: boolean; porcentaje: number; copago: number; autorizacion: boolean;
  tope_anual?: number; a_cargo_socio: number;
};

export function cobertura(socio: Socio, practica: Practica): ResultadoCobertura {
  const c = practica.cobertura[socio.plan];
  const aCargo = c.cubre ? Math.round(practica.valor_referencia * (100 - c.porcentaje) / 100) + c.copago : practica.valor_referencia;
  return { practica, plan: PLANES[socio.plan].nombre, ...c, a_cargo_socio: aCargo };
}

export function prestadores(practicaId: string, zona: string, max = 2): Prestador[] {
  const todos = PRESTADORES.filter((p) => p.practicas.includes(practicaId));
  const enZona = todos.filter((p) => p.zona === zona);
  return (enZona.length ? enZona : todos).sort((a, b) => a.prioridad - b.prioridad).slice(0, max);
}

export function textoCobertura(socio: Socio, r: ResultadoCobertura, zona?: string): string {
  const primero = socio.nombre.split(' ')[0];
  if (!r.cubre) {
    return `${primero}, tu *${r.plan}* no incluye *${r.practica.nombre}*. Si querés, te paso con una persona para ver alternativas o un cambio de plan.`;
  }
  const lineas = [`✅ *${r.practica.nombre}* está cubierta por tu *${r.plan}* al *${r.porcentaje}%*.`];
  if (r.copago) lineas.push(`Copago: ${pesos(r.copago)}.`);
  if (r.a_cargo_socio > 0) lineas.push(`Valor de referencia a tu cargo: ${pesos(r.a_cargo_socio)}.`);
  else lineas.push('No tenés nada a cargo.');
  if (r.tope_anual) lineas.push(`Tope: ${r.tope_anual} sesiones por año.`);
  lineas.push(r.autorizacion
    ? '📋 *Requiere autorización previa.* Mandame una foto de la orden y la gestiono ahora.'
    : 'No necesita autorización: vas directo con la orden.');
  const z = zona || socio.zona;
  const lista = prestadores(r.practica.id, z);
  if (lista.length) {
    const [rec, ...otros] = lista;
    lineas.push('', `📍 Te recomiendo en *${rec.zona}*: *${rec.nombre}* — ${rec.direccion}${rec.telefono ? ` (tel. ${rec.telefono})` : ''}.`);
    if (otros.length) lineas.push(`Otra opción: ${otros.map((o) => `${o.nombre} — ${o.direccion}`).join('; ')}.`);
  } else {
    lineas.push('', `No tengo prestadores para esa práctica en ${z}. ¿Te sirve otra zona? (${ZONAS.join(', ')})`);
  }
  return lineas.join('\n');
}

// ─────────────── Deuda ───────────────
export type Deuda = {
  cuotas: number; cuota: number; capital: number; recargo: number; total_con_recargo: number;
  pago_hoy: number; plan_cuotas: number; valor_cuota_plan: number; excepcion?: string;
};

export function deuda(socio: Socio): Deuda {
  const cuota = PLANES[socio.plan].cuota;
  const capital = cuota * socio.cuotas_adeudadas;
  const recargo = Math.round(capital * RECARGO_MORA * socio.cuotas_adeudadas);
  const planCuotas = Math.min(MAX_CUOTAS_PLAN, Math.max(2, socio.cuotas_adeudadas));
  const excepcion = socio.cuotas_adeudadas > MAX_DEUDA_AUTOGESTION ? 'Deuda mayor a 3 cuotas'
    : socio.plan_pago_incumplido ? 'Plan de pago anterior incumplido' : undefined;
  return {
    cuotas: socio.cuotas_adeudadas, cuota, capital, recargo, total_con_recargo: capital + recargo,
    pago_hoy: capital, plan_cuotas: planCuotas, valor_cuota_plan: Math.ceil(capital / planCuotas),
    ...(excepcion ? { excepcion } : {}),
  };
}

export function textoAvisoDeuda(socio: Socio, d: Deuda): string {
  const primero = socio.nombre.split(' ')[0];
  return [
    `Hola ${primero} 👋 Te escribimos de Atención al Socio.`,
    `Registramos *${d.cuotas} cuotas pendientes* de tu ${PLANES[socio.plan].nombre} por ${pesos(d.capital)} (+ ${pesos(d.recargo)} de recargo).`,
    '',
    'Te propongo dos opciones:',
    `1️⃣ *Pagás hoy* ${pesos(d.pago_hoy)} y te bonificamos el recargo.`,
    `2️⃣ *Plan de ${d.plan_cuotas} cuotas* sin interés de ${pesos(d.valor_cuota_plan)}.`,
    '',
    '¿Cuál preferís?',
  ].join('\n');
}

export function textoDatosPago(monto: number, detalle: string): string {
  return [
    `Perfecto. ${detalle}`,
    `Transferí *${pesos(monto)}* a:`,
    `• Alias: *${COBRANZA.alias}*`,
    `• Titular: ${COBRANZA.titular} · ${COBRANZA.banco}`,
    '',
    'Cuando lo hagas, mandame la foto del comprobante por acá 🧾',
  ].join('\n');
}

export type Comprobante = { monto?: number; fecha?: string; destino?: string; operacion?: string };
export function validarComprobante(c: Comprobante, esperado: number, hoy: string): { ok: boolean; motivos: string[] } {
  const motivos: string[] = [];
  if (!c.monto) motivos.push('no se lee el monto');
  else if (Math.round(c.monto) !== Math.round(esperado)) motivos.push(`el monto (${pesos(c.monto)}) no coincide con ${pesos(esperado)}`);
  if (c.destino && !norm(c.destino).includes(norm(COBRANZA.alias)) && !norm(c.destino).includes('demo')) {
    motivos.push('el destino no es nuestra cuenta');
  }
  if (c.fecha && /^\d{4}-\d{2}-\d{2}$/.test(c.fecha) && Math.abs(dias(c.fecha, hoy)) > 2) motivos.push('la fecha no es reciente');
  return { ok: motivos.length === 0, motivos };
}

// ─────────────── Cuenta corriente ───────────────
export function textoCuentaCorriente(socio: Socio): string {
  const movs = socio.movimientos.slice(-8);
  const saldo = socio.movimientos.reduce((s, m) => s + m.debe - m.haber, 0);
  return [
    `📄 *Cuenta corriente* · Socio ${socio.nro_socio} · ${PLANES[socio.plan].nombre}`,
    '',
    ...movs.map((m) => `${fechaAR(m.fecha)} · ${m.concepto} · ${m.debe ? pesos(m.debe) : '−' + pesos(m.haber)}`),
    '',
    saldo > 0 ? `*Saldo pendiente: ${pesos(saldo)}*` : '*Estás al día* ✅',
  ].join('\n');
}

// ─────────────── Autorización de órdenes ───────────────
export type Orden = {
  legible?: boolean; socio_nombre?: string; dni?: string; nro_socio?: string; practica?: string;
  fecha_emision?: string; medico?: string; matricula?: string; diagnostico?: string;
};
export type DecisionOrden =
  | { tipo: 'faltan'; faltan: string[] }
  | { tipo: 'rechazo'; motivo: string }
  | { tipo: 'autorizada'; practica: Practica; numero: string; vence: string }
  | { tipo: 'derivar'; practica?: Practica; motivo: string };

export function decidirOrden(socio: Socio, o: Orden, hoy: string): DecisionOrden {
  if (o.legible === false) return { tipo: 'faltan', faltan: ['una foto más nítida de la orden (que se lea completa)'] };
  const faltan: string[] = [];
  const practica = findPractica(o.practica);
  if (!o.practica) faltan.push('la práctica indicada');
  if (!o.fecha_emision) faltan.push('la fecha de emisión');
  if (!o.medico && !o.matricula) faltan.push('la firma y matrícula del médico');
  if (faltan.length) return { tipo: 'faltan', faltan };
  const idOk = [o.dni && norm(o.dni).replace(/\D/g, '') === socio.dni, o.nro_socio && norm(o.nro_socio).replace(/\D/g, '') === socio.nro_socio,
    o.socio_nombre && norm(socio.nombre).split(' ').every((w) => norm(o.socio_nombre!).includes(w))].some(Boolean);
  if (!idOk) return { tipo: 'derivar', practica, motivo: 'Los datos del paciente en la orden no coinciden con el socio' };
  if (o.fecha_emision && /^\d{4}-\d{2}-\d{2}$/.test(o.fecha_emision)) {
    const edad = dias(o.fecha_emision, hoy);
    const vigencia = practica?.vigencia_dias ?? VIGENCIA_ORDEN_DIAS;
    if (edad > vigencia) return { tipo: 'rechazo', motivo: `la orden venció (tiene ${edad} días y la vigencia${practica ? ' para ' + practica.nombre : ''} es de ${vigencia})` };
    if (edad < -1) return { tipo: 'derivar', practica, motivo: 'Fecha de emisión futura' };
  }
  if (!practica) return { tipo: 'derivar', motivo: `Práctica no reconocida: ${o.practica}` };
  const cob = practica.cobertura[socio.plan];
  if (!cob.cubre) return { tipo: 'rechazo', motivo: `tu ${PLANES[socio.plan].nombre} no cubre ${practica.nombre}` };
  if (!practica.autorizacion_automatica) return { tipo: 'derivar', practica, motivo: `${practica.nombre} requiere auditoría médica` };
  if (!practica.regla_tabla && practica.valor_referencia > TOPE_AUTORIZACION_AUTOMATICA[socio.plan]) {
    return { tipo: 'derivar', practica, motivo: `Monto ${pesos(practica.valor_referencia)} supera el tope automático del plan` };
  }
  const numero = 'AUT-' + hoy.replace(/-/g, '').slice(2) + '-' + socio.nro_socio.slice(-3) + practica.id.slice(0, 2).toUpperCase();
  const vence = new Date(Date.parse(hoy) + 30 * 864e5).toISOString().slice(0, 10);
  return { tipo: 'autorizada', practica, numero, vence };
}

// ─────────────── Baja y retención ───────────────
export function resumenRetencion(socio: Socio, motivo: string, categoria: string, hoy: string): string {
  const anios = Math.max(0, Math.floor(dias(socio.alta, hoy) / 365));
  const consumo12 = socio.consumos.filter((x) => dias(x.fecha, hoy) <= 365).reduce((s, x) => s + x.costo, 0);
  const aportes12 = PLANES[socio.plan].cuota * 12;
  const saldo = socio.movimientos.reduce((s, m) => s + m.debe - m.haber, 0);
  const ratio = aportes12 ? consumo12 / aportes12 : 0;
  const sugerencia =
    categoria === 'precio' ? (socio.plan !== 'balance' ? 'Ofrecer pasar a un plan inferior o bonificación del 20% por 3 meses' : 'Ofrecer bonificación del 15% por 3 meses')
    : categoria === 'cartilla' ? 'Mostrar prestadores propios en su zona y coordinar turno prioritario'
    : categoria === 'servicio' ? 'Asignar gestor personal y resolver el reclamo pendiente'
    : categoria === 'mudanza' ? 'Verificar cobertura en la nueva zona antes de procesar'
    : 'Escuchar y evaluar propuesta a medida';
  return [
    `BAJA SOLICITADA · ${socio.nombre} · Socio ${socio.nro_socio} · ${PLANES[socio.plan].nombre}`,
    `Motivo: ${motivo || 'sin detalle'} (${categoria})`,
    `Antigüedad: ${anios} años · Cuota: ${pesos(PLANES[socio.plan].cuota)} · Saldo: ${saldo > 0 ? pesos(saldo) : 'al día'}`,
    `Consumo 12 meses: ${pesos(consumo12)} vs aportes ${pesos(aportes12)} (${Math.round(ratio * 100)}%)`,
    `Sugerencia: ${sugerencia}`,
  ].join('\n');
}
