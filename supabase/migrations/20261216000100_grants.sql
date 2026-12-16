-- La función usa service_role; este proyecto no da permisos por defecto en tablas nuevas.
grant select, insert, update on public.amf_sesiones to service_role;
grant select, insert, update on public.amf_casos to service_role;
