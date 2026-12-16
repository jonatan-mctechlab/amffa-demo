-- Demo AMFFA · padrón de socios (simula el export del sistema de gestión).
-- El bot lo lee en cada mensaje: lo que se edite acá impacta en la conversación siguiente.
create table if not exists public.amf_socios (
  id text primary key,
  nombre text not null,
  dni text not null unique,
  nro_socio text not null unique,
  plan text not null check (plan in ('base', 'integral', 'superior')),
  zona text not null,
  alta date not null,
  cuotas_adeudadas int not null default 0 check (cuotas_adeudadas between 0 and 6),
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.amf_socios enable row level security;
revoke all on public.amf_socios from anon, authenticated;
grant select, insert, update, delete on public.amf_socios to service_role;

insert into public.amf_socios (id, nombre, dni, nro_socio, plan, zona, alta, cuotas_adeudadas) values
  ('s1', 'María Gómez',     '30111222', '100245', 'integral', 'Caballito', '2021-03-01', 0),
  ('s2', 'Jorge Pérez',     '27333444', '100877', 'base',     'Quilmes',   '2023-08-01', 2),
  ('s3', 'Laura Fernández', '25555666', '099310', 'superior', 'Belgrano',  '2019-05-01', 0)
on conflict (id) do nothing;
