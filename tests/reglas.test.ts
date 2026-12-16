const assert = (v: unknown, m = 'assert') => { if (!v) throw new Error(m); };
const assertEquals = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };
const assertMatch = (s: string, r: RegExp) => { if (!r.test(s)) throw new Error(`no coincide ${r}: ${s}`); };
import { comando, estadoInicial, identidad, turno, type Estado } from '../supabase/functions/amffa-bot/brain.ts';
import { cobertura, decidirOrden, deuda, findPractica, prestadores, validarComprobante } from '../supabase/functions/amffa-bot/rules.ts';
import { armarCatalogo, setCatalogo, SOCIOS, socioDesdeFila, PRACTICAS } from '../supabase/functions/amffa-bot/data.ts';

const HOY = '2026-12-16';
const [maria, jorge, laura] = SOCIOS;
const conBienvenida = (socio_id = 's1'): Estado => ({ ...estadoInicial(), socio_id, bienvenida: true });

Deno.test('reconoce prácticas por sinónimos', () => {
  assertEquals(findPractica('necesito una RMN de rodilla')?.id, 'resonancia');
  assertEquals(findPractica('turno con el traumatologo')?.id, 'consulta_especialista');
  assertEquals(findPractica('Resonancia magnética')?.id, 'resonancia');
  assertEquals(findPractica('hola'), undefined);
});

Deno.test('cobertura según el plan del socio', () => {
  const rm = findPractica('resonancia')!;
  assertEquals(cobertura(maria, rm).porcentaje, 90);
  assertEquals(cobertura(laura, rm).porcentaje, 100);
  assertEquals(cobertura(jorge, findPractica('dentista')!).cubre, false);
});

Deno.test('recomienda primero el prestador preferido de la zona', () => {
  const p = prestadores('resonancia', 'La Plata');
  assertEquals(p[0].prioridad, 1);
  assertEquals(p[0].nombre, 'Instituto de Diagnóstico de La Plata');
  assertEquals(prestadores('resonancia', 'Berisso')[0].nombre, 'Instituto de Diagnóstico de La Plata'); // sin prestador en la zona: La Plata
});

Deno.test('consulta de cobertura arma respuesta con autorización y prestador', () => {
  const r = turno(conBienvenida(), { intencion: 'cobertura', practica: 'Resonancia magnética' }, HOY);
  assertMatch(r.respuesta, /90%/);
  assertMatch(r.respuesta, /Requiere autorización/);
  assertMatch(r.respuesta, /Instituto de Diagnóstico de La Plata/);
  assertEquals(r.estado.flujo, 'orden');
});

Deno.test('baja sin modelo de retención (estándar): registra motivo y deriva con resumen', () => {
  const a = turno(conBienvenida('s2'), { intencion: 'baja' }, HOY);
  assertEquals(a.estado.flujo, 'baja_motivo');
  const b = turno(a.estado, { intencion: 'respuesta', motivo_baja: 'me aumentaron mucho la cuota', motivo_categoria: 'precio' }, HOY);
  assertEquals(b.salida, 'DERIVAR');
  assertMatch(b.nota!, /Sin modelo de retención/);
  assertEquals(b.caso?.tipo, 'baja');
});

Deno.test('retención por target: 2 ofertas y al tercer no deriva', () => {
  const motivo = { motivo_baja: 'me aumentaron la cuota', motivo_categoria: 'precio' as const };
  const a = turno(conBienvenida('s3'), { intencion: 'baja', ...motivo }, HOY); // Laura: rentable
  assertEquals(a.estado.flujo, 'retencion');
  assertMatch(a.respuesta, /10% de descuento en tu cuota durante 3 meses/);
  const b = turno(a.estado, { intencion: 'respuesta', niega: true }, HOY);
  assertMatch(b.respuesta, /15% de descuento.*6 meses/);
  const c = turno(b.estado, { intencion: 'baja', niega: true }, HOY);
  assertEquals(c.salida, 'DERIVAR');
  assertMatch(c.nota!, /Antigüedad: 7 años/);
  assertMatch(c.nota!, /Target: Rentable · Rechazó 2 ofertas: 10% x 3 meses; 15% x 6 meses/);
  const m = turno(conBienvenida('s1'), { intencion: 'baja', ...motivo }, HOY); // María: muy rentable
  assertMatch(m.respuesta, /20% de descuento/);
  const ok = turno(m.estado, { intencion: 'respuesta', afirma: true }, HOY);
  assertEquals(ok.salida, 'RESPONDER');
  assertEquals(ok.caso?.tipo, 'retencion');
  assertEquals(ok.estado.flujo, null);
});

Deno.test('deuda: pago hoy bonifica recargo y pide comprobante', () => {
  const d = deuda(jorge);
  assertEquals(d.cuotas, 2);
  const a = comando('#aviso', conBienvenida('s2'))!;
  assertEquals(a.estado.flujo, 'deuda_opcion');
  const b = turno(a.estado, { intencion: 'respuesta', opcion_pago: 'pago_hoy' }, HOY);
  assertEquals(b.estado.deuda_monto, d.pago_hoy);
  assertMatch(b.respuesta, /amffa\.cobranzas\.demo/);
  const ok = turno(b.estado, { intencion: 'comprobante', imagen_tipo: 'comprobante', comprobante: { monto: d.pago_hoy, fecha: HOY, destino: 'amffa.cobranzas.demo' } }, HOY);
  assertMatch(ok.respuesta, /Coincide/);
  assertEquals(ok.caso?.tipo, 'pago');
});

Deno.test('comprobante con monto distinto: repregunta y a la segunda deriva', () => {
  const e: Estado = { ...conBienvenida('s2'), flujo: 'deuda_comprobante', deuda_monto: 136000 };
  const l = { intencion: 'comprobante' as const, imagen_tipo: 'comprobante' as const, comprobante: { monto: 100000, fecha: HOY } };
  const a = turno(e, l, HOY);
  assertEquals(a.salida, 'RESPONDER');
  const b = turno(a.estado, l, HOY);
  assertEquals(b.salida, 'DERIVAR');
});

Deno.test('orden: autoriza por reglas, pide faltantes, rechaza vencida y deriva cirugía', () => {
  const base = { legible: true, socio_nombre: 'María Gómez', dni: '30111222', medico: 'Dr. Prueba', matricula: '12345', fecha_emision: '2026-12-10' };
  const ok = decidirOrden(maria, { ...base, practica: 'Ecografía abdominal' }, HOY);
  assertEquals(ok.tipo, 'autorizada');
  assertEquals(decidirOrden(maria, { ...base, practica: undefined }, HOY).tipo, 'faltan');
  assertEquals(decidirOrden(maria, { ...base, practica: 'Ecografía', fecha_emision: '2026-10-01' }, HOY).tipo, 'rechazo');
  assertEquals(decidirOrden(maria, { ...base, practica: 'Cirugía programada' }, HOY).tipo, 'derivar');
  assertEquals(decidirOrden(maria, { ...base, practica: 'Ecografía', socio_nombre: 'Otra Persona', dni: '1' }, HOY).tipo, 'derivar');
});

Deno.test('comprobante valida monto y destino', () => {
  assert(validarComprobante({ monto: 1000, fecha: HOY, destino: 'amffa.cobranzas.demo' }, 1000, HOY).ok);
  assert(!validarComprobante({ monto: 900, fecha: HOY }, 1000, HOY).ok);
});

Deno.test('identidad: pide DNI, valida contra el padrón y cierra si el padrón cambia', () => {
  const padron = SOCIOS;
  const a = identidad('Hola', { socio_id: '', flujo: null, bienvenida: false }, padron);
  assertMatch(a.salida!.respuesta, /DNI/);
  const b = identidad('mi dni es 30.111.222', a.estado, padron);
  assertMatch(b.salida!.respuesta, /Validé tus datos.*María Gómez/s);
  assertEquals(b.estado.socio_id, 's1');
  const c = identidad('quiero una resonancia', b.estado, padron);
  assertEquals(c.salida, undefined);
  const cambiado = padron.map((s) => (s.id === 's1' ? { ...s, dni: '30111999' } : s));
  const d = identidad('hola', b.estado, cambiado);
  assertMatch(d.salida!.respuesta, /ya no coinciden/);
  const e = identidad('30111222', d.estado, cambiado);
  assertMatch(e.salida!.respuesta, /No encuentro el DNI \*30\.111\.222\*/);
  assertMatch(identidad('#reiniciar', b.estado, padron).salida!.respuesta, /Sesión cerrada/);
});

Deno.test('padrón: la deuda editada en la tabla impacta en cuenta corriente', () => {
  const s = socioDesdeFila({ id: 's1', nombre: 'María Gómez', dni: '30.111.222', nro_socio: '100245', plan: 'premium_plata', zona: 'La Plata', alta: '2021-03-01', cuotas_adeudadas: 3 })!;
  assertEquals(s.dni, '30111222');
  assertEquals(deuda(s).cuotas, 3);
  assertEquals(socioDesdeFila({ id: 'x', nombre: 'X', dni: '1', nro_socio: '1', plan: 'oro', zona: 'Z', alta: '2020-01-01', cuotas_adeudadas: 0 }), null);
});

Deno.test('audio: muestra la transcripción antes de responder', () => {
  const r = turno(conBienvenida(), { intencion: 'cuenta_corriente', transcripcion: 'quiero mi cuenta corriente' }, HOY);
  assertMatch(r.respuesta, /Te escuché/);
  assertMatch(r.respuesta, /Cuenta corriente/);
});

Deno.test('orden distinta a la práctica consultada: autoriza y avisa', () => {
  const c = turno(conBienvenida(), { intencion: 'cobertura', practica: 'Resonancia magnética', zona: 'La Plata' }, HOY);
  const orden = { legible: true, socio_nombre: 'María Gómez', dni: '30111222', medico: 'Dr. Prueba', matricula: '12345', fecha_emision: '2026-12-10', practica: 'Ecografía abdominal' };
  const r = turno(c.estado, { intencion: 'autorizacion', imagen_tipo: 'orden', orden }, HOY);
  assert(r.respuesta.includes('Autorizada'));
  assert(r.respuesta.includes('antes me consultaste por *Resonancia'));
  const sinConsulta = turno(conBienvenida(), { intencion: 'autorizacion', imagen_tipo: 'orden', orden }, HOY);
  assert(!sinConsulta.respuesta.includes('antes me consultaste'));
});

Deno.test('autorizaciones desde la tabla: automática, auditoría, vigencia y plan', () => {
  const fila = (id: string, nombre: string, autorizacion: string, vigencia_orden_dias: number, planes = 'balance,premium_plata,premium_oro') =>
    ({ id, nombre, sinonimos: '', autorizacion, vigencia_orden_dias, planes, cobertura_pct: 90, copago: 0, valor_referencia: 2400000, activa: true });
  try {
    const orden = { legible: true, socio_nombre: 'María Gómez', dni: '30111222', medico: 'Dr. Prueba', fecha_emision: '2026-12-10' };
    setCatalogo(armarCatalogo([fila('ecografia', 'Ecografía', 'automatica', 30), fila('cirugia_programada', 'Cirugía programada', 'automatica', 15)]));
    assertEquals(decidirOrden(maria, { ...orden, practica: 'Cirugía programada' }, HOY).tipo, 'autorizada'); // la tabla manda, sin tope
    setCatalogo(armarCatalogo([fila('ecografia', 'Ecografía', 'auditoria', 30)]));
    assertEquals(decidirOrden(maria, { ...orden, practica: 'Ecografía abdominal' }, HOY).tipo, 'derivar');
    setCatalogo(armarCatalogo([fila('ecografia', 'Ecografía', 'automatica', 3)]));
    const v = decidirOrden(maria, { ...orden, practica: 'Ecografía' }, HOY);
    assertEquals(v.tipo, 'rechazo');
    assertMatch((v as { motivo: string }).motivo, /vigencia para Ecografía es de 3/);
    setCatalogo(armarCatalogo([fila('ecografia', 'Ecografía', 'automatica', 30, 'premium_oro')]));
    assertEquals(decidirOrden(maria, { ...orden, practica: 'Ecografía' }, HOY).tipo, 'rechazo');
  } finally { setCatalogo(PRACTICAS); }
});

Deno.test('base de conocimiento: responde el texto de la tabla y rechaza lo ajeno', async () => {
  const { setConocimiento, CONOCIMIENTO_BASE } = await import('../supabase/functions/amffa-bot/data.ts');
  try {
    setConocimiento([{ id: 'horarios', tema: 'Horario', palabras_clave: 'horario', respuesta: 'Atendemos de 9 a 17 hs.' }]);
    assertMatch(turno(conBienvenida(), { intencion: 'faq', tema_id: 'horarios' }, HOY).respuesta, /de 9 a 17 hs/);
    assertMatch(turno(conBienvenida(), { intencion: 'faq', tema_id: 'inexistente' }, HOY).respuesta, /no lo puedo resolver/);
    assertMatch(turno(conBienvenida(), { intencion: 'cobertura', fuera_de_alcance: true }, HOY).respuesta, /no lo puedo resolver/);
    assertMatch(turno(conBienvenida(), { intencion: 'otra' }, HOY).respuesta, /no lo puedo resolver/);
  } finally { setConocimiento(CONOCIMIENTO_BASE); }
});

Deno.test('comprobante: contrasta contra la deuda del padrón', () => {
  const sinDeuda = turno(conBienvenida('s1'), { intencion: 'comprobante', imagen_tipo: 'comprobante', comprobante: { monto: 196000, fecha: HOY, destino: 'amffa.cobranzas.demo' } }, HOY);
  assertMatch(sinDeuda.respuesta, /No te figura deuda pendiente/);
  const jorgeDeuda = deuda(jorge).pago_hoy;
  const ok = turno(conBienvenida('s2'), { intencion: 'comprobante', imagen_tipo: 'comprobante', comprobante: { monto: jorgeDeuda, fecha: HOY, destino: 'amffa.cobranzas.demo' } }, HOY);
  assertMatch(ok.respuesta, /Coincide con lo acordado/);
  const cc = turno(conBienvenida('s2'), { intencion: 'cuenta_corriente' }, HOY);
  assertMatch(cc.respuesta, /Querés regularizarlo/);
  assertEquals(cc.estado.flujo, 'deuda_opcion');
});

Deno.test('bienvenida de un deudor menciona la deuda y el comprobante', () => {
  const r = identidad('27333444', { socio_id: '', flujo: null, bienvenida: false }, SOCIOS);
  assertMatch(r.salida!.respuesta, /Te figuran \*2 cuotas pendientes\*/);
  assertMatch(r.salida!.respuesta, /foto del comprobante/);
  assert(!identidad('30111222', { socio_id: '', flujo: null, bienvenida: false }, SOCIOS).salida!.respuesta.includes('Te figuran'));
});
