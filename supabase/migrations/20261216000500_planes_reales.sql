-- Demo AMFFA · planes con nombre real (Balance, Premium Plata, Premium Oro) y socios en La Plata.
alter table public.amf_socios drop constraint if exists amf_socios_plan_check;
update public.amf_socios set plan = case plan when 'base' then 'balance' when 'integral' then 'premium_plata' when 'superior' then 'premium_oro' else plan end;
update public.amf_socios set zona = case id when 's2' then 'City Bell' else 'La Plata' end where id in ('s1', 's2', 's3');
alter table public.amf_socios add constraint amf_socios_plan_check check (plan in ('balance', 'premium_plata', 'premium_oro'));
alter table public.amf_practicas alter column planes set default 'balance,premium_plata,premium_oro';
update public.amf_practicas set planes = replace(replace(replace(planes, 'superior', 'premium_oro'), 'integral', 'premium_plata'), 'base', 'balance');
