-- Demo AMFFA · base de conocimiento: las únicas respuestas informativas que puede dar el bot.
create table if not exists public.amf_conocimiento (
  id text primary key,
  tema text not null,
  palabras_clave text,
  respuesta text not null,
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.amf_conocimiento enable row level security;
revoke all on public.amf_conocimiento from anon, authenticated;
grant select, insert, update, delete on public.amf_conocimiento to service_role;

insert into public.amf_conocimiento (id, tema, palabras_clave, respuesta) values
  ('horarios',    'Horario de atención',     'horario, atienden, abierto, oficina',          'Nuestro horario de atención administrativa es de lunes a viernes de 8 a 18 hs.'),
  ('credencial',  'Credencial digital',      'credencial, carnet, tarjeta',                  'La credencial digital se descarga desde la app de socios. Si la necesitás ahora, escribí *humano* y te la enviamos por acá.'),
  ('reintegros',  'Reintegros',              'reintegro, reembolso, devolución, factura',    'Los reintegros se presentan con factura a nombre del socio dentro de los 60 días de la prestación y se acreditan en 15 días hábiles.'),
  ('urgencias',   'Urgencias y emergencias', 'urgencia, emergencia, ambulancia, guardia',    'Para urgencias y emergencias llamá al 0800-DEMO-111, disponible las 24 hs.'),
  ('planes',      'Planes que ofrecemos',    'planes, contratar, otras prepagas, competencia', 'Nuestros planes son *Balance*, *Start*, *Premium Plata*, *Premium Oro* y *Senior*, con adhesión individual o para tu grupo familiar. No comercializamos planes de otras prepagas ni obras sociales.'),
  ('sede',        'Sede central',            'sede, dirección, oficina, dónde están',        'Nuestra sede central está en *Diagonal 75 Nº 350, La Plata*.'),
  ('farmacias',   'Descuento en farmacias',  'farmacia, medicamentos, remedios, descuento',  'Tenés descuento en medicamentos en farmacias adheridas: *40%* en Balance y Premium Plata, *50%* en Premium Oro y *60%* en Senior.'),
  ('medios_pago', 'Medios de pago',          'pagar, pago, débito, transferencia, tarjeta',  'Podés pagar la cuota por transferencia al alias *amffa.cobranzas.demo*, con débito automático o en cualquier sucursal.')
on conflict (id) do nothing;
