-- =====================================================================
--  Генератор комерційних пропозицій у K-Core (власник 22.11.2026)
--
--   • kp_records — спільне сховище генератора (пропозиції, версії,
--     послуги каталогу, налаштування, фото). Раніше це лежало в браузері
--     кожної людини окремо; тепер КП бачить уся команда.
--   • app_settings.kp_price_rules — як рахуються роботи в новій КП:
--     база + ставка за кВт (долари). Стартові цифри — із 31 реальної КП:
--       монтаж 725 + 36/кВт · конструкція 66/кВт · захист 375 + 3,5/кВт ·
--       логістика 180 · кабель DC 2,05/м · кабель AC 6,8/м.
--     Міняються в генераторі: Налаштування → Ціни робіт.
--   • Угода з КП іде в наявні commercial_offers / commercial_offer_items:
--     звідти працюють потреба об'єкта й забезпечення, як і з оцифрованою КП.
--
--  Без RLS (рішення власника), але й без доступу для незалогінених:
--  anon знято з kp_records і з таблиць автопарку й виплат, створених
--  18.11 (vehicle_expenses, payout_requests, pay_periods).
--
--  Копії до змін: не потрібні (нова таблиця, одне нове налаштування).
-- =====================================================================

create table if not exists public.kp_records (
    store                  text not null,
    id                     text not null,
    value                  jsonb not null,
    proposal_id            text,
    installation_custom_id integer,
    updated_at             timestamptz not null default now(),
    updated_by             integer,
    primary key (store, id)
);
comment on table public.kp_records is 'Генератор КП: proposals, versions, catalog (послуги), assets, meta';
create index if not exists kp_records_proposal on public.kp_records (store, proposal_id) where proposal_id is not null;
create index if not exists kp_records_object on public.kp_records (installation_custom_id) where installation_custom_id is not null;

revoke all on public.kp_records from anon;
grant select, insert, update, delete on public.kp_records to authenticated;

-- Таблиці автопарку й виплат — лише для тих, хто ввійшов
revoke all on public.vehicle_expenses, public.payout_requests, public.pay_periods from anon;
revoke all on sequence public.vehicle_expenses_id_seq, public.payout_requests_id_seq, public.pay_periods_id_seq from anon;
revoke execute on function public.submit_km_request(integer, text) from anon, public;
grant execute on function public.submit_km_request(integer, text) to authenticated, service_role;

-- Наскрізний номер КП: двоє менеджерів одночасно не отримають однаковий
create sequence if not exists public.kp_number_seq start with 4;
create or replace function public.next_kp_number()
returns text
language sql
set search_path to 'public'
as $function$
    select 'КП-' || lpad(nextval('public.kp_number_seq')::text, 4, '0')
$function$;
revoke all on sequence public.kp_number_seq from anon;
revoke execute on function public.next_kp_number() from anon, public;
grant usage, select on sequence public.kp_number_seq to authenticated;
grant execute on function public.next_kp_number() to authenticated, service_role;

insert into app_settings (key, value, updated_at)
values ('kp_price_rules', '{
    "work":       { "base": 725, "perKw": 36 },
    "mounting":   { "base": 0,   "perKw": 66 },
    "protection": { "base": 375, "perKw": 3.5 },
    "logistics":  { "base": 180, "perKw": 0 },
    "dc": 2.05,
    "ac": 6.8,
    "round": 5
}'::jsonb, now())
on conflict (key) do nothing;
