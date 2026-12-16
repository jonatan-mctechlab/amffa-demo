-- Demo AMFFA · target del socio y modelos de retención (2 ofertas por target; al tercer "no" se deriva).
alter table public.amf_socios add column if not exists target text not null default 'estandar';
alter table public.amf_socios drop constraint if exists amf_socios_target_check;
alter table public.amf_socios add constraint amf_socios_target_check check (target in ('estandar', 'rentable', 'muy_rentable'));
update public.amf_socios set target = 'muy_rentable' where id = 's1';
update public.amf_socios set target = 'rentable' where id = 's3';

create table if not exists public.amf_retencion (
  id text primary key,
  target text not null check (target in ('estandar', 'rentable', 'muy_rentable')),
  instancia int not null check (instancia between 1 and 5),
  descuento_pct int not null check (descuento_pct between 1 and 100),
  meses int not null check (meses between 1 and 24),
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.amf_retencion enable row level security;
revoke all on public.amf_retencion from anon, authenticated;
grant select, insert, update, delete on public.amf_retencion to service_role;
insert into public.amf_retencion (id, target, instancia, descuento_pct, meses) values
  ('muy_rentable_1', 'muy_rentable', 1, 20, 3),
  ('muy_rentable_2', 'muy_rentable', 2, 30, 6),
  ('rentable_1',     'rentable',     1, 10, 3),
  ('rentable_2',     'rentable',     2, 15, 6)
on conflict (id) do nothing;

-- Las retenciones aceptadas también quedan registradas como gestión.
alter table public.amf_casos drop constraint if exists amf_casos_tipo_check;
alter table public.amf_casos add constraint amf_casos_tipo_check check (tipo in ('baja', 'retencion', 'autorizacion', 'pago', 'deuda_excepcion', 'derivacion'));
