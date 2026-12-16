-- Demo AMFFA · estado de conversación y casos registrados.
-- Sólo el servidor (clave de servicio) accede: RLS activo y sin políticas públicas.
create table if not exists public.amf_sesiones (
  contact_ref text primary key,
  estado jsonb not null default '{}'::jsonb,
  ultimo_id text,
  ultima_respuesta jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.amf_casos (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  contact_ref text not null,
  socio text not null,
  tipo text not null check (tipo in ('baja', 'autorizacion', 'pago', 'deuda_excepcion', 'derivacion')),
  resumen text not null,
  datos jsonb not null default '{}'::jsonb
);
create index if not exists amf_casos_creado_idx on public.amf_casos (creado desc);

alter table public.amf_sesiones enable row level security;
alter table public.amf_casos enable row level security;
revoke all on public.amf_sesiones, public.amf_casos from anon, authenticated;
