// Datos ficticios para la demo. Ningún dato corresponde a socios reales.
// Montos en pesos enteros. Fechas ISO (AAAA-MM-DD).

export type PlanId = 'base' | 'integral' | 'superior';
export type Plan = { id: PlanId; nombre: string; cuota: number };

export const PLANES: Record<PlanId, Plan> = {
  base: { id: 'base', nombre: 'Plan Base', cuota: 68000 },
  integral: { id: 'integral', nombre: 'Plan Integral', cuota: 94000 },
  superior: { id: 'superior', nombre: 'Plan Superior', cuota: 132000 },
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
    cobertura: { base: c(true, 100, 3500, false), integral: c(true, 100, 0, false), superior: c(true, 100, 0, false) } },
  { id: 'consulta_especialista', nombre: 'Consulta con especialista', sinonimos: ['especialista', 'cardiologo', 'dermatologo', 'traumatologo', 'ginecologo', 'oftalmologo', 'pediatra'],
    valor_referencia: 24000, autorizacion_automatica: true,
    cobertura: { base: c(true, 100, 5500, false), integral: c(true, 100, 2000, false), superior: c(true, 100, 0, false) } },
  { id: 'laboratorio', nombre: 'Análisis de laboratorio', sinonimos: ['analisis', 'laboratorio', 'analisis de sangre', 'extraccion', 'hemograma', 'orina'],
    valor_referencia: 32000, autorizacion_automatica: true,
    cobertura: { base: c(true, 80, 0, false), integral: c(true, 100, 0, false), superior: c(true, 100, 0, false) } },
  { id: 'radiografia', nombre: 'Radiografía', sinonimos: ['radiografia', 'rayos', 'placa', 'rx'],
    valor_referencia: 28000, autorizacion_automatica: true,
    cobertura: { base: c(true, 80, 0, false), integral: c(true, 100, 0, false), superior: c(true, 100, 0, false) } },
  { id: 'ecografia', nombre: 'Ecografía', sinonimos: ['ecografia', 'eco', 'ecografia abdominal', 'ecodoppler'],
    valor_referencia: 45000, autorizacion_automatica: true,
    cobertura: { base: c(true, 70, 0, true), integral: c(true, 100, 0, false), superior: c(true, 100, 0, false) } },
  { id: 'resonancia', nombre: 'Resonancia magnética', sinonimos: ['resonancia', 'rmn', 'resonancia magnetica', 'resonador'],
    valor_referencia: 185000, autorizacion_automatica: true,
    cobertura: { base: c(true, 60, 0, true), integral: c(true, 90, 0, true), superior: c(true, 100, 0, true) } },
  { id: 'tomografia', nombre: 'Tomografía', sinonimos: ['tomografia', 'tac', 'tomografia computada'],
    valor_referencia: 150000, autorizacion_automatica: true,
    cobertura: { base: c(true, 60, 0, true), integral: c(true, 90, 0, true), superior: c(true, 100, 0, true) } },
  { id: 'kinesiologia', nombre: 'Kinesiología (por sesión)', sinonimos: ['kinesiologia', 'kinesiologo', 'rehabilitacion', 'fisioterapia', 'kine'],
    valor_referencia: 15000, autorizacion_automatica: true,
    cobertura: { base: c(true, 70, 0, true, 10), integral: c(true, 100, 0, true, 25), superior: c(true, 100, 0, false, 40) } },
  { id: 'cirugia_programada', nombre: 'Cirugía programada', sinonimos: ['cirugia', 'operacion', 'intervencion quirurgica', 'artroscopia'],
    valor_referencia: 2400000, autorizacion_automatica: false,
    cobertura: { base: c(true, 70, 0, true), integral: c(true, 90, 0, true), superior: c(true, 100, 0, true) } },
  { id: 'odontologia', nombre: 'Odontología general', sinonimos: ['dentista', 'odontologo', 'limpieza dental', 'caries', 'odontologia'],
    valor_referencia: 22000, autorizacion_automatica: true,
    cobertura: { base: c(false, 0, 0, false), integral: c(true, 100, 0, false), superior: c(true, 100, 0, false) } },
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
    cobertura: { base: cob('base'), integral: cob('integral'), superior: cob('superior') },
    vigencia_dias: Math.max(1, Number(f.vigencia_orden_dias) || VIGENCIA_ORDEN_DIAS), regla_tabla: true,
  };
}
export function armarCatalogo(filas: FilaPractica[]): Practica[] {
  const ids = new Set(filas.map((f) => f.id));
  const tabla = filas.filter((f) => f.activa).map(practicaDesdeFila).filter((p): p is Practica => !!p);
  return [...PRACTICAS.filter((p) => !ids.has(p.id)), ...tabla];
}

// Topes de monto para autorizar automáticamente según plan (valor de referencia de la práctica).
export const TOPE_AUTORIZACION_AUTOMATICA: Record<PlanId, number> = { base: 120000, integral: 200000, superior: 260000 };
export const VIGENCIA_ORDEN_DIAS = 30;

export type Prestador = {
  id: string; nombre: string; zona: string; direccion: string; telefono: string;
  practicas: string[]; prioridad: 1 | 2 | 3; // 1 = propio o preferido (el que le conviene a la entidad)
};

export const ZONAS = ['Caballito', 'Belgrano', 'Centro', 'Quilmes', 'La Plata', 'San Isidro'];
const TODAS = PRACTICAS.map((p) => p.id);
const DIAG = ['laboratorio', 'radiografia', 'ecografia', 'resonancia', 'tomografia'];

export const PRESTADORES: Prestador[] = [
  { id: 'p1', nombre: 'Centro Médico Propio Caballito', zona: 'Caballito', direccion: 'Av. Rivadavia 5200', telefono: '11 4000-1001', practicas: TODAS.filter((x) => x !== 'cirugia_programada'), prioridad: 1 },
  { id: 'p2', nombre: 'Diagnóstico Acoyte', zona: 'Caballito', direccion: 'Acoyte 300', telefono: '11 4000-1002', practicas: DIAG, prioridad: 2 },
  { id: 'p3', nombre: 'Sanatorio Parque Centenario', zona: 'Caballito', direccion: 'Díaz Vélez 4800', telefono: '11 4000-1003', practicas: [...DIAG, 'cirugia_programada', 'consulta_especialista'], prioridad: 3 },
  { id: 'p4', nombre: 'Centro Médico Propio Belgrano', zona: 'Belgrano', direccion: 'Cabildo 2100', telefono: '11 4000-2001', practicas: TODAS.filter((x) => !['cirugia_programada', 'resonancia'].includes(x)), prioridad: 1 },
  { id: 'p5', nombre: 'Imágenes Belgrano', zona: 'Belgrano', direccion: 'Juramento 2400', telefono: '11 4000-2002', practicas: ['resonancia', 'tomografia', 'ecografia', 'radiografia'], prioridad: 1 },
  { id: 'p6', nombre: 'Clínica Barrancas', zona: 'Belgrano', direccion: 'Sucre 1500', telefono: '11 4000-2003', practicas: [...DIAG, 'cirugia_programada', 'consulta_especialista'], prioridad: 2 },
  { id: 'p7', nombre: 'Policlínico Propio Centro', zona: 'Centro', direccion: 'Av. de Mayo 900', telefono: '11 4000-3001', practicas: TODAS, prioridad: 1 },
  { id: 'p8', nombre: 'Diagnóstico Tribunales', zona: 'Centro', direccion: 'Talcahuano 500', telefono: '11 4000-3002', practicas: DIAG, prioridad: 3 },
  { id: 'p9', nombre: 'Centro Médico Propio Quilmes', zona: 'Quilmes', direccion: 'Rivadavia 400, Quilmes', telefono: '11 4000-4001', practicas: TODAS.filter((x) => !['cirugia_programada', 'resonancia', 'tomografia'].includes(x)), prioridad: 1 },
  { id: 'p10', nombre: 'Instituto de Imágenes del Sur', zona: 'Quilmes', direccion: 'Mitre 800, Quilmes', telefono: '11 4000-4002', practicas: ['resonancia', 'tomografia', 'ecografia'], prioridad: 1 },
  { id: 'p11', nombre: 'Clínica Bernal', zona: 'Quilmes', direccion: 'Zapiola 100, Bernal', telefono: '11 4000-4003', practicas: [...DIAG, 'cirugia_programada'], prioridad: 2 },
  { id: 'p12', nombre: 'Centro Médico Propio La Plata', zona: 'La Plata', direccion: 'Calle 7 Nº 1100', telefono: '221 400-5001', practicas: TODAS.filter((x) => x !== 'cirugia_programada'), prioridad: 1 },
  { id: 'p13', nombre: 'Sanatorio Platense', zona: 'La Plata', direccion: 'Calle 51 Nº 600', telefono: '221 400-5002', practicas: [...DIAG, 'cirugia_programada'], prioridad: 2 },
  { id: 'p14', nombre: 'Centro Médico Propio San Isidro', zona: 'San Isidro', direccion: 'Belgrano 300, San Isidro', telefono: '11 4000-6001', practicas: TODAS.filter((x) => x !== 'cirugia_programada'), prioridad: 1 },
  { id: 'p15', nombre: 'Clínica del Bajo', zona: 'San Isidro', direccion: 'Primera Junta 800, San Isidro', telefono: '11 4000-6002', practicas: [...DIAG, 'cirugia_programada'], prioridad: 2 },
];

export type Movimiento = { fecha: string; concepto: string; debe: number; haber: number };
export type Consumo = { fecha: string; practica: string; prestador: string; costo: number };
export type Socio = {
  id: string; nombre: string; nro_socio: string; dni: string; plan: PlanId; zona: string;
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
  { id: 's1', nombre: 'María Gómez', nro_socio: '100245', dni: '30111222', plan: 'integral', zona: 'Caballito', alta: '2021-03-01',
    cuotas_adeudadas: 0, plan_pago_incumplido: false, movimientos: cuotas('integral', MESES, 6),
    consumos: [
      { fecha: '2026-09-12', practica: 'Consulta con especialista', prestador: 'Centro Médico Propio Caballito', costo: 24000 },
      { fecha: '2026-10-03', practica: 'Análisis de laboratorio', prestador: 'Centro Médico Propio Caballito', costo: 32000 },
    ] },
  { id: 's2', nombre: 'Jorge Pérez', nro_socio: '100877', dni: '27333444', plan: 'base', zona: 'Quilmes', alta: '2023-08-01',
    cuotas_adeudadas: 2, plan_pago_incumplido: false, movimientos: cuotas('base', MESES, 4),
    consumos: [{ fecha: '2026-08-20', practica: 'Consulta clínica', prestador: 'Centro Médico Propio Quilmes', costo: 18000 }] },
  { id: 's3', nombre: 'Laura Fernández', nro_socio: '099310', dni: '25555666', plan: 'superior', zona: 'Belgrano', alta: '2019-05-01',
    cuotas_adeudadas: 0, plan_pago_incumplido: false, movimientos: cuotas('superior', MESES, 6),
    consumos: [
      { fecha: '2026-01-15', practica: 'Resonancia magnética', prestador: 'Imágenes Belgrano', costo: 185000 },
      { fecha: '2026-03-02', practica: 'Kinesiología (10 sesiones)', prestador: 'Centro Médico Propio Belgrano', costo: 150000 },
      { fecha: '2026-06-18', practica: 'Cirugía programada (artroscopia)', prestador: 'Clínica Barrancas', costo: 2400000 },
      { fecha: '2026-09-09', practica: 'Consulta con especialista', prestador: 'Centro Médico Propio Belgrano', costo: 24000 },
    ] },
];

// Padrón: fila editable de la base → socio completo. Deuda y cuenta corriente salen de cuotas_adeudadas;
// los consumos de ejemplo se toman del socio de muestra con el mismo id.
export type FilaPadron = { id: string; nombre: string; dni: string; nro_socio: string; plan: string; zona: string; alta: string; cuotas_adeudadas: number };
export function socioDesdeFila(f: FilaPadron): Socio | null {
  if (!['base', 'integral', 'superior'].includes(f.plan)) return null;
  const plan = f.plan as PlanId;
  const adeudadas = Math.max(0, Math.min(MESES.length, Number(f.cuotas_adeudadas) || 0));
  const muestra = SOCIOS.find((s) => s.id === f.id);
  return {
    id: f.id, nombre: String(f.nombre).trim(), dni: String(f.dni).replace(/\D/g, ''), nro_socio: String(f.nro_socio).trim(), plan,
    zona: String(f.zona).trim(), alta: String(f.alta).slice(0, 10), cuotas_adeudadas: adeudadas, plan_pago_incumplido: false,
    movimientos: cuotas(plan, MESES, MESES.length - adeudadas), consumos: muestra?.consumos || [],
  };
}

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
  { id: 'planes', tema: 'Planes que ofrecemos', palabras_clave: 'planes, contratar, otras prepagas, competencia', respuesta: 'Ofrecemos tres planes propios: *Base*, *Integral* y *Superior*. No comercializamos planes de otras prepagas ni obras sociales.' },
  { id: 'medios_pago', tema: 'Medios de pago', palabras_clave: 'pagar, pago, débito, transferencia, tarjeta', respuesta: 'Podés pagar la cuota por transferencia al alias *amffa.cobranzas.demo*, con débito automático o en cualquier sucursal.' },
];
let CONOCIMIENTO: Conocimiento[] = CONOCIMIENTO_BASE;
export const conocimiento = () => CONOCIMIENTO;
export const setConocimiento = (k: Conocimiento[]) => { CONOCIMIENTO = k; };
