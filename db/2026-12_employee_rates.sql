-- =====================================================================
--  Ставки працівників із датою (рішення власника 25.12.2026)
--
--   • employee_rates — ставка за день діє з date_from, доки не почнеться
--     наступна. Підвищили — додається новий рядок, старий лишається.
--   • v_object_labour_cost (вартість робіт на об'єкті, з неї — прибуток):
--     кожен день рахується за ставкою ТОГО дня, а не за нинішньою.
--     Стовпці ті самі; якщо на об'єкті ставка змінилась, у людини два
--     рядки. Дні до першої ставки — без ставки, як і досі.
--
--  Наявна ставка (employees.day_rate) переходить у нову таблицю з першого
--  робочого дня людини, тож порахована вартість робіт не змінюється.
--  Сам стовпець employees.day_rate лишається, але програма його не читає.
--  Застосовано 25.12.2026. Копії до змін: backup.employees_day_rate_20261225,
--  backup.labour_cost_20261225, backup.definitions_20261225 (перегляд).
-- =====================================================================

create table if not exists public.employee_rates (
    id          bigserial primary key,
    employee_id integer not null references public.employees(id) on delete cascade,
    date_from   date not null,
    day_rate    numeric(10, 2) not null check (day_rate >= 0),
    saved_by    integer,
    saved_at    timestamptz not null default now(),
    unique (employee_id, date_from)
);
comment on table public.employee_rates is 'Ставка працівника за день, грн: діє з date_from до наступної';

-- Лише для тих, хто увійшов: без входу таблиці не видно
alter table public.employee_rates enable row level security;
drop policy if exists employee_rates_all on public.employee_rates;
create policy employee_rates_all on public.employee_rates for all to authenticated using (true) with check (true);
revoke all on public.employee_rates from anon;
revoke all on sequence public.employee_rates_id_seq from anon;
grant select, insert, update, delete on public.employee_rates to authenticated;
grant usage, select on sequence public.employee_rates_id_seq to authenticated;

insert into public.employee_rates (employee_id, date_from, day_rate)
select e.id, coalesce((select min(w.work_date) from public.installation_workers w where w.employee_custom_id = e.custom_id), current_date), e.day_rate
from public.employees e
where e.day_rate is not null
on conflict (employee_id, date_from) do nothing;

-- Після перенесення наявних ставок, щоб у журнал писались лише зміни людей
drop trigger if exists trg_log_employee_rates on public.employee_rates;
create trigger trg_log_employee_rates
    after insert or update or delete on public.employee_rates
    for each row execute function public.log_changes('employee_id', 'date_from', 'day_rate');

create or replace view public.v_object_labour_cost
with (security_invoker = true) as
select d.installation_custom_id,
       d.employee_custom_id,
       d.name,
       count(*)                       as days,
       d.day_rate,
       count(*)::numeric * d.day_rate as amount_uah
from (
    select w.installation_custom_id,
           w.employee_custom_id,
           e.name,
           (select r.day_rate from public.employee_rates r
             where r.employee_id = e.id and r.date_from <= w.work_date
             order by r.date_from desc limit 1)::numeric(10, 2) as day_rate
    from public.installation_workers w
    left join public.employees e on e.custom_id = w.employee_custom_id
) d
group by d.installation_custom_id, d.employee_custom_id, d.name, d.day_rate;
