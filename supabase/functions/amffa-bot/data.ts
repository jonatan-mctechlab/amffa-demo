// Datos ficticios para la demo. Ningún dato corresponde a socios reales.
// Montos en pesos enteros. Fechas ISO (AAAA-MM-DD).

export type PlanId = 'balance' | 'premium_plata' | 'premium_oro';
export type Plan = { id: PlanId; nombre: string; cuota: number };

export const PLANES: Record<PlanId, Plan> = {
  balance: { id: 'balance', nombre: 'Plan Balance', cuota: 98000 },
  premium_plata: { id: 'premium_plata', nombre: 'Plan Premium Plata', cuota: 135000 },
  premium_oro: { id: 'premium_oro', nombre: 'Plan Premium Oro', cuota: 182000 },
};

// Cobertura por plan: porcentaje cubierto, copago fijo y si requiere autorización previa.
export type Cobertura = { cubre: boolean; porcentaje: number; copago: number; autorizacion: boolean; tope_anual?: number };
export type Practica = {
  id: string; nombre: string; sinonimos: string[]; valor_referencia: number;
  autorizacion_automatica: boolean; // se puede autorizar por reglas si cumple todo
  cobertura: Record<PlanId, Cobertura>;
  vigencia_dias?: number; // vigencia de la orden; si falta, VIGENCIA_ORDEN_DIAS
  regla_tabla?: boolean; // la regla viene de la tabla amf_practicas (sin tope por monto)
};

const c = (cubre: boolean, porcentaje: number, copago: number, autorizacion: boolean, tope_anual?: number): Cobertura =>
  ({ cubre, porcentaje, copago, autorizacion, ...(tope_anual ? { tope_anual } : {}) });

export const PRACTICAS: Practica[] = [
  { id: 'consulta_clinica', nombre: 'Consulta clínica', sinonimos: ['consulta', 'clinico', 'medico de cabecera', 'turno con el medico', 'medico clinico'],
    valor_referencia: 18000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 100, 3500, false), premium_plata: c(true, 100, 0, false), premium_oro: c(true, 100, 0, false) } },
  { id: 'consulta_especialista', nombre: 'Consulta con especialista', sinonimos: ['especialista', 'cardiologo', 'dermatologo', 'traumatologo', 'ginecologo', 'oftalmologo', 'pediatra'],
    valor_referencia: 24000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 100, 5500, false), premium_plata: c(true, 100, 2000, false), premium_oro: c(true, 100, 0, false) } },
  { id: 'laboratorio', nombre: 'Análisis de laboratorio', sinonimos: ['analisis', 'laboratorio', 'analisis de sangre', 'extraccion', 'hemograma', 'orina'],
    valor_referencia: 32000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 80, 0, false), premium_plata: c(true, 100, 0, false), premium_oro: c(true, 100, 0, false) } },
  { id: 'radiografia', nombre: 'Radiografía', sinonimos: ['radiografia', 'rayos', 'placa', 'rx'],
    valor_referencia: 28000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 80, 0, false), premium_plata: c(true, 100, 0, false), premium_oro: c(true, 100, 0, false) } },
  { id: 'ecografia', nombre: 'Ecografía', sinonimos: ['ecografia', 'eco', 'ecografia abdominal', 'ecodoppler'],
    valor_referencia: 45000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 70, 0, true), premium_plata: c(true, 100, 0, false), premium_oro: c(true, 100, 0, false) } },
  { id: 'resonancia', nombre: 'Resonancia magnética', sinonimos: ['resonancia', 'rmn', 'resonancia magnetica', 'resonador'],
    valor_referencia: 185000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 60, 0, true), premium_plata: c(true, 90, 0, true), premium_oro: c(true, 100, 0, true) } },
  { id: 'tomografia', nombre: 'Tomografía', sinonimos: ['tomografia', 'tac', 'tomografia computada'],
    valor_referencia: 150000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 60, 0, true), premium_plata: c(true, 90, 0, true), premium_oro: c(true, 100, 0, true) } },
  { id: 'kinesiologia', nombre: 'Kinesiología (por sesión)', sinonimos: ['kinesiologia', 'kinesiologo', 'rehabilitacion', 'fisioterapia', 'kine'],
    valor_referencia: 15000, autorizacion_automatica: true,
    cobertura: { balance: c(true, 100, 4500, true, 25), premium_plata: c(true, 100, 0, true, 40), premium_oro: c(true, 100, 0, false, 45) } },
  { id: 'cirugia_programada', nombre: 'Cirugía programada', sinonimos: ['cirugia', 'operacion', 'intervencion quirurgica', 'artroscopia'],
    valor_referencia: 2400000, autorizacion_automatica: false,
    cobertura: { balance: c(true, 70, 0, true), premium_plata: c(true, 90, 0, true), premium_oro: c(true, 100, 0, true) } },
  { id: 'odontologia', nombre: 'Odontología general', sinonimos: ['dentista', 'odontologo', 'limpieza dental', 'caries', 'odontologia'],
    valor_referencia: 22000, autorizacion_automatica: true,
    cobertura: { balance: c(false, 0, 0, false), premium_plata: c(true, 100, 0, false), premium_oro: c(true, 100, 0, false) } },
];

// Catálogo vigente: las prácticas de código, pisadas por las filas de la tabla amf_practicas.
let CATALOGO: Practica[] = PRACTICAS;
export const catalogo = () => CATALOGO;
export const setCatalogo = (p: Practica[]) => { CATALOGO = p.length ? p : PRACTICAS; };

export type FilaPractica = {
  id: string; nombre: string; sinonimos: string | null; autorizacion: string; vigencia_orden_dias: number;
  planes: string; cobertura_pct: number; copago: number; valor_referencia: number; activa: boolean;
};
export function practicaDesdeFila(f: FilaPractica): Practica | null {
  const nombre = String(f.nombre || '').trim();
  if (!f.id || !nombre) return null;
  const planes = String(f.planes || '').toLowerCase();
  const pct = Math.max(0, Math.min(100, Number(f.cobertura_pct) || 0));
  const cob = (plan: PlanId) => c(planes.includes(plan), pct, Math.max(0, Number(f.copago) || 0), true);
  return {
    id: f.id, nombre, sinonimos: String(f.sinonimos || '').split(',').map((x) => x.trim()).filter(Boolean),
    valor_referencia: Math.max(0, Number(f.valor_referencia) || 0), autorizacion_automatica: f.autorizacion === 'automatica',
    cobertura: { balance: cob('balance'), premium_plata: cob('premium_plata'), premium_oro: cob('premium_oro') },
    vigencia_dias: Math.max(1, Number(f.vigencia_orden_dias) || VIGENCIA_ORDEN_DIAS), regla_tabla: true,
  };
}
export function armarCatalogo(filas: FilaPractica[]): Practica[] {
  const ids = new Set(filas.map((f) => f.id));
  const tabla = filas.filter((f) => f.activa).map(practicaDesdeFila).filter((p): p is Practica => !!p);
  return [...PRACTICAS.filter((p) => !ids.has(p.id)), ...tabla];
}

// Topes de monto para autorizar automáticamente según plan (valor de referencia de la práctica).
export const TOPE_AUTORIZACION_AUTOMATICA: Record<PlanId, number> = { balance: 120000, premium_plata: 200000, premium_oro: 260000 };
export const VIGENCIA_ORDEN_DIAS = 30;

export type Prestador = {
  id: string; nombre: string; zona: string; direccion: string; telefono: string;
  practicas: string[]; prioridad: 1 | 2 | 3; // 1 = propio o preferido (el que le conviene a la entidad)
};

export const ZONAS = ['La Plata', 'City Bell', 'Gonnet', 'Berisso', 'Ensenada'];
const DIAG = ['laboratorio', 'radiografia', 'ecografia', 'resonancia', 'tomografia'];

// Prestadores reales de La Plata que trabajan con la entidad. La prioridad ("el que nos conviene") es un supuesto de la demo.
export const PRESTADORES: Prestador[] = [
  { id: 'p1', nombre: 'Instituto de Diagnóstico de La Plata', zona: 'La Plata', direccion: 'Calle 3 Nº 1474', telefono: '', practicas: DIAG, prioridad: 1 },
  { id: 'p2', nombre: 'Instituto Médico Platense', zona: 'La Plata', direccion: 'Calle 1 Nº 315', telefono: '', practicas: ['consulta_clinica', 'consulta_especialista', 'laboratorio', 'kinesiologia', 'ecografia', 'radiografia'], prioridad: 1 },
  { id: 'p3', nombre: 'Hospital Italiano de La Plata', zona: 'La Plata', direccion: 'Calle 51 entre 29 y 30', telefono: '', practicas: [...DIAG, 'cirugia_programada', 'consulta_clinica', 'consulta_especialista'], prioridad: 2 },
];

export type Movimiento = { fecha: string; concepto: string; debe: number; haber: number };
export type Consumo = { fecha: string; practica: string; prestador: string; costo: number };
export type Target = 'estandar' | 'rentable' | 'muy_rentable';
export const TARGETS: Record<Target, string> = { estandar: 'Estándar', rentable: 'Rentable', muy_rentable: 'Muy rentable' };
export type Socio = {
  id: string; nombre: string; nro_socio: string; dni: string; plan: PlanId; zona: string; target: Target;
  alta: string; cuotas_adeudadas: number; plan_pago_incumplido: boolean;
  movimientos: Movimiento[]; consumos: Consumo[];
};

export const cuotas = (plan: PlanId, meses: string[], pagadas: number): Movimiento[] =>
  meses.flatMap((m, i) => {
    const out: Movimiento[] = [{ fecha: `${m}-01`, concepto: `Cuota ${m.slice(5)}/${m.slice(0, 4)}`, debe: PLANES[plan].cuota, haber: 0 }];
    if (i < pagadas) out.push({ fecha: `${m}-08`, concepto: 'Pago recibido', debe: 0, haber: PLANES[plan].cuota });
    return out;
  });
export const MESES = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

export const SOCIOS: Socio[] = [
  { id: 's1', nombre: 'María Gómez', nro_socio: '100245', dni: '30111222', plan: 'premium_plata', zona: 'La Plata', target: 'muy_rentable', alta: '2021-03-01',
    cuotas_adeudadas: 0, plan_pago_incumplido: false, movimientos: cuotas('premium_plata', MESES, 6),
    consumos: [
      { fecha: '2026-09-12', practica: 'Consulta con especialista', prestador: 'Instituto Médico Platense', costo: 24000 },
      { fecha: '2026-10-03', practica: 'Análisis de laboratorio', prestador: 'Instituto Médico Platense', costo: 32000 },
    ] },
  { id: 's2', nombre: 'Jorge Pérez', nro_socio: '100877', dni: '27333444', plan: 'balance', zona: 'City Bell', target: 'estandar', alta: '2023-08-01',
    cuotas_adeudadas: 2, plan_pago_incumplido: false, movimientos: cuotas('balance', MESES, 4),
    consumos: [{ fecha: '2026-08-20', practica: 'Consulta clínica', prestador: 'Instituto Médico Platense', costo: 18000 }] },
  { id: 's3', nombre: 'Laura Fernández', nro_socio: '099310', dni: '25555666', plan: 'premium_oro', zona: 'La Plata', target: 'rentable', alta: '2019-05-01',
    cuotas_adeudadas: 0, plan_pago_incumplido: false, movimientos: cuotas('premium_oro', MESES, 6),
    consumos: [
      { fecha: '2026-01-15', practica: 'Resonancia magnética', prestador: 'Instituto de Diagnóstico de La Plata', costo: 185000 },
      { fecha: '2026-03-02', practica: 'Kinesiología (10 sesiones)', prestador: 'Instituto Médico Platense', costo: 150000 },
      { fecha: '2026-06-18', practica: 'Cirugía programada (artroscopia)', prestador: 'Hospital Italiano de La Plata', costo: 2400000 },
      { fecha: '2026-09-09', practica: 'Consulta con especialista', prestador: 'Instituto Médico Platense', costo: 24000 },
    ] },
];

// Padrón: fila editable de la base → socio completo. Deuda y cuenta corriente salen de cuotas_adeudadas;
// los consumos de ejemplo se toman del socio de muestra con el mismo id.
export type FilaPadron = { id: string; nombre: string; dni: string; nro_socio: string; plan: string; zona: string; alta: string; cuotas_adeudadas: number; target?: string | null };
export function socioDesdeFila(f: FilaPadron): Socio | null {
  if (!['balance', 'premium_plata', 'premium_oro'].includes(f.plan)) return null;
  const plan = f.plan as PlanId;
  const adeudadas = Math.max(0, Math.min(MESES.length, Number(f.cuotas_adeudadas) || 0));
  const muestra = SOCIOS.find((s) => s.id === f.id);
  return {
    id: f.id, nombre: String(f.nombre).trim(), dni: String(f.dni).replace(/\D/g, ''), nro_socio: String(f.nro_socio).trim(), plan,
    zona: String(f.zona).trim(), target: (f.target && f.target in TARGETS ? f.target : 'estandar') as Target, alta: String(f.alta).slice(0, 10), cuotas_adeudadas: adeudadas, plan_pago_incumplido: false,
    movimientos: cuotas(plan, MESES, MESES.length - adeudadas), consumos: muestra?.consumos || [],
  };
}

// Retención: ofertas escalonadas por target del socio (tabla amf_retencion). Tras la última, se deriva al agente.
export type Oferta = { id: string; target: Target; instancia: number; descuento_pct: number; meses: number };
export const RETENCION_BASE: Oferta[] = [
  { id: 'muy_rentable_1', target: 'muy_rentable', instancia: 1, descuento_pct: 20, meses: 3 },
  { id: 'muy_rentable_2', target: 'muy_rentable', instancia: 2, descuento_pct: 30, meses: 6 },
  { id: 'rentable_1', target: 'rentable', instancia: 1, descuento_pct: 10, meses: 3 },
  { id: 'rentable_2', target: 'rentable', instancia: 2, descuento_pct: 15, meses: 6 },
];
let RETENCION: Oferta[] = RETENCION_BASE;
export const retencion = () => RETENCION;
export const setRetencion = (o: Oferta[]) => { RETENCION = o; };
export const ofertasDe = (t: Target) => RETENCION.filter((o) => o.target === t).sort((a, b) => a.instancia - b.instancia);

// Cobranza: datos ficticios de cuenta destino.
export const COBRANZA = { alias: 'amffa.cobranzas.demo', titular: 'Entidad de Salud (demo)', banco: 'Banco Demo' };
export const RECARGO_MORA = 0.05; // por cuota atrasada; se bonifica si paga en el día
export const MAX_CUOTAS_PLAN = 3; // plan de pago sin interés hasta 3 cuotas
export const MAX_DEUDA_AUTOGESTION = 3; // más cuotas adeudadas → excepción, va a Tesorería

// Base de conocimiento: las únicas respuestas informativas que puede dar el bot (tabla amf_conocimiento).
export type Conocimiento = { id: string; tema: string; palabras_clave: string; respuesta: string };
export const CONOCIMIENTO_BASE: Conocimiento[] = [
  { id: 'horarios', tema: 'Horario de atención', palabras_clave: 'horario, atienden, abierto, oficina', respuesta: 'Nuestro horario de atención administrativa es de lunes a viernes de 8 a 18 hs.' },
  { id: 'credencial', tema: 'Credencial digital', palabras_clave: 'credencial, carnet, tarjeta', respuesta: 'La credencial digital se descarga desde la app de socios. Si la necesitás ahora, escribí *humano* y te la enviamos por acá.' },
  { id: 'reintegros', tema: 'Reintegros', palabras_clave: 'reintegro, reembolso, devolución, factura', respuesta: 'Los reintegros se presentan con factura a nombre del socio dentro de los 60 días de la prestación y se acreditan en 15 días hábiles.' },
  { id: 'urgencias', tema: 'Urgencias y emergencias', palabras_clave: 'urgencia, emergencia, ambulancia, guardia', respuesta: 'Para urgencias y emergencias llamá al 0800-DEMO-111, disponible las 24 hs.' },
  { id: 'planes', tema: 'Planes que ofrecemos', palabras_clave: 'planes, contratar, otras prepagas, competencia', respuesta: 'Nuestros planes son *Balance*, *Start*, *Premium Plata*, *Premium Oro* y *Senior*, con adhesión individual o para tu grupo familiar. No comercializamos planes de otras prepagas ni obras sociales.' },
  { id: 'sede', tema: 'Sede central', palabras_clave: 'sede, dirección, oficina, dónde están', respuesta: 'Nuestra sede central está en *Diagonal 75 Nº 350, La Plata*.' },
  { id: 'farmacias', tema: 'Descuento en farmacias', palabras_clave: 'farmacia, medicamentos, remedios, descuento', respuesta: 'Tenés descuento en medicamentos en farmacias adheridas: *40%* en Balance y Premium Plata, *50%* en Premium Oro y *60%* en Senior.' },
  { id: 'medios_pago', tema: 'Medios de pago', palabras_clave: 'pagar, pago, débito, transferencia, tarjeta', respuesta: 'Podés pagar la cuota por transferencia al alias *amffa.cobranzas.demo*, con débito automático o en cualquier sucursal.' },
];
let CONOCIMIENTO: Conocimiento[] = CONOCIMIENTO_BASE;
export const conocimiento = () => CONOCIMIENTO;
export const setConocimiento = (k: Conocimiento[]) => { CONOCIMIENTO = k; };
