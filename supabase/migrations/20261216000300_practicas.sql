-- Demo AMFFA · reglas de autorización por práctica (editables en vivo).
-- autorizacion: 'automatica' = el bot autoriza si la orden cumple; 'auditoria' = deriva con el caso armado.
create table if not exists public.amf_practicas (
  id text primary key,
  nombre text not null,
  sinonimos text,
  autorizacion text not null check (autorizacion in ('automatica', 'auditoria')),
  vigencia_orden_dias int not null default 30 check (vigencia_orden_dias between 1 and 365),
  planes text not null default 'base,integral,superior',
  cobertura_pct int not null default 100 check (cobertura_pct between 0 and 100),
  copago int not null default 0 check (copago >= 0),
  valor_referencia int not null default 0 check (valor_referencia >= 0),
  activa boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.amf_practicas enable row level security;
revoke all on public.amf_practicas from anon, authenticated;
grant select, insert, update, delete on public.amf_practicas to service_role;

insert into public.amf_practicas (id, nombre, sinonimos, autorizacion, vigencia_orden_dias, planes, cobertura_pct, copago, valor_referencia) values
  ('ecografia',          'Ecografía',               'eco, ecografia abdominal, ecodoppler',            'automatica', 30, 'base,integral,superior', 90,  0, 45000),
  ('laboratorio',        'Análisis de laboratorio', 'analisis, analisis de sangre, hemograma, orina',  'automatica', 60, 'base,integral,superior', 100, 0, 32000),
  ('radiografia',        'Radiografía',             'rayos, placa, rx',                                'automatica', 30, 'base,integral,superior', 100, 0, 28000),
  ('resonancia',         'Resonancia magnética',    'resonancia, rmn, resonador',                      'auditoria',  30, 'integral,superior',      90,  0, 185000),
  ('tomografia',         'Tomografía',              'tac, tomografia computada',                       'auditoria',  30, 'integral,superior',      90,  0, 150000),
  ('cirugia_programada', 'Cirugía programada',      'cirugia, operacion, artroscopia',                 'auditoria',  15, 'base,integral,superior', 90,  0, 2400000)
on conflict (id) do nothing;
