-- Demo AMFFA · aviso de deuda desde el panel: teléfono del socio, canal y último mensaje de cada sesión.
alter table public.amf_socios add column if not exists telefono text;
alter table public.amf_sesiones add column if not exists bm_channel text;
alter table public.amf_sesiones add column if not exists ultimo_mensaje timestamptz;
alter table public.amf_casos drop constraint if exists amf_casos_tipo_check;
alter table public.amf_casos add constraint amf_casos_tipo_check check (tipo in ('baja', 'retencion', 'autorizacion', 'pago', 'deuda_excepcion', 'derivacion', 'aviso'));
