-- =====================================================================
--  Добові й проживання для кожного відрядження (рішення власника 25.12.2026)
--
--   • trip_costs — для однієї людини й одного відрядження:
--       per_diem — свої добові, ₴ за день (діють замість спільних);
--                  with_weekends — рахувати й дні між робочими (неділі);
--       lodging  — проживання, сума цілком; paid_by: own — людина платила
--                  сама, їй треба повернути; company — платила компанія,
--                  лише витрата.
--     reimbursed_at — коли людині повернули (порожньо — ще ні), так
--     само, як у пального за свої гроші.
--   • pay_periods.per_diem_sum: скільки в сумі добових.
--   • merge_clients: разом з об'єктами переходять платежі й резерви
--     клієнта (досі таке об'єднання зупинялось з помилкою).
--
--  Наявні дані не змінюються: нова таблиця, нові порожні стовпці, функція.
--  Застосовано 25.12.2026. Копії до змін: backup.pay_periods_20261225,
--  backup.definitions_20261225 (merge_clients).
-- =====================================================================

create table if not exists public.trip_costs (
    id                     bigserial primary key,
    employee_id            integer not null references public.employees(id) on delete cascade,
    installation_custom_id integer references public.installations(custom_id) on delete set null,
    kind                   text not null check (kind in ('per_diem', 'lodging')),
    date_from              date not null,
    date_to                date not null check (date_to >= date_from),
    amount                 numeric(12, 2) not null check (amount >= 0),
    with_weekends          boolean not null default false,
    paid_by                text not null default 'own' check (paid_by in ('own', 'company')),
    note                   text,
    reimbursed_at          timestamptz,
    reimbursed_by          integer,
    created_by             integer,
    created_at             timestamptz not null default now(),
    updated_at             timestamptz not null default now()
);
comment on table public.trip_costs is 'Відрядження людини: свої добові (₴ за день) і проживання (сума)';
create index if not exists trip_costs_emp on public.trip_costs (employee_id, date_to desc);

alter table public.pay_periods add column if not exists per_diem_sum numeric(12, 2);
comment on column public.pay_periods.per_diem_sum is 'Скільки в сумі добових';

drop trigger if exists trg_log_trip_costs on public.trip_costs;
create trigger trg_log_trip_costs
    after insert or update or delete on public.trip_costs
    for each row execute function public.log_changes('employee_id', 'installation_custom_id', 'kind', 'date_from', 'date_to', 'amount', 'paid_by', 'reimbursed_at');

-- Лише для тих, хто увійшов: без входу таблиці не видно
alter table public.trip_costs enable row level security;
drop policy if exists trip_costs_all on public.trip_costs;
create policy trip_costs_all on public.trip_costs for all to authenticated using (true) with check (true);
revoke all on public.trip_costs from anon;
revoke all on sequence public.trip_costs_id_seq from anon;
grant select, insert, update, delete on public.trip_costs to authenticated;
grant usage, select on sequence public.trip_costs_id_seq to authenticated;

-- Об'єднання клієнтів: платежі й резерви теж переходять
do $patch$
declare
    src text := pg_get_functiondef('public.merge_clients(integer, integer, integer)'::regprocedure);
    old text := 'GET DIAGNOSTICS n_orders = ROW_COUNT;';
begin
    if position('UPDATE payment_history' in src) > 0 then return; end if;
    if position(old in src) = 0 then raise exception 'merge_clients має інший вигляд — перевірте вручну'; end if;
    execute replace(src, old, old || E'\n    UPDATE payment_history SET client_id = t.id WHERE client_id = s.id;\n    UPDATE reservations    SET client_id = t.id WHERE client_id = s.id;');
end $patch$;
