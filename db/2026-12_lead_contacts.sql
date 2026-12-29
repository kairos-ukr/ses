-- =====================================================================
--  K-CORE · Робота із заявками: журнал дзвінків (рішення власника 24.12.2026)
--
--  lead_events — що було по заявці: дзвінок (поговорили / не відповів /
--  номер не той) або запис. Хто, коли, що сказали і коли дзвонити далі.
--  Хто взяв заявку, відмову та зміну стану пише журнал змін (change_log).
--
--  log_lead_contact — один крок замість трьох: записує дзвінок, вільну
--  заявку закріплює за тим, хто дзвонив, після розмови «Новий» стає
--  «Зв'язались», і ставить день наступного дзвінка.
--
--  Нова таблиця й функція, наявні дані не змінюються — копія не потрібна.
--  Повернути назад:
--    drop function public.log_lead_contact(bigint, text, text, date, integer);
--    drop table public.lead_events;
-- =====================================================================

create table if not exists public.lead_events (
    id              bigint generated always as identity primary key,
    lead_id         bigint not null references public.leads(id) on delete cascade,
    result          text check (result in ('talked', 'no_answer', 'bad_number')),   -- порожньо — просто запис
    note            text check (note is null or char_length(note) <= 2000),
    next_action_at  date,
    emp_id          integer references public.employees(custom_id) on delete set null,
    created_at      timestamptz not null default now(),
    check (result is not null or note is not null)
);
create index if not exists lead_events_lead_idx on public.lead_events (lead_id, created_at desc);
comment on table public.lead_events is 'Журнал заявки: дзвінки й записи';

alter table public.lead_events enable row level security;
drop policy if exists lead_events_read on public.lead_events;
create policy lead_events_read on public.lead_events for select to authenticated using (true);
drop policy if exists lead_events_add on public.lead_events;
create policy lead_events_add on public.lead_events for insert to authenticated with check (true);
revoke all on public.lead_events from anon;
grant select, insert on public.lead_events to authenticated;   -- журнал не правлять і не видаляють

create or replace function public.log_lead_contact(p_lead_id bigint, p_result text, p_note text, p_next date, p_emp integer)
returns jsonb
language plpgsql
set search_path to 'public'
as $$
declare
    l leads%rowtype;
begin
    select * into l from leads where id = p_lead_id for update;
    if not found then raise exception 'Заявку не знайдено'; end if;

    insert into lead_events (lead_id, result, note, next_action_at, emp_id)
    values (p_lead_id, nullif(p_result, ''), nullif(btrim(p_note), ''), p_next, p_emp);

    update leads set
        taken_at = case when responsible_emp_id is null and p_emp is not null then now() else taken_at end,
        taken_by = case when responsible_emp_id is null and p_emp is not null then p_emp else taken_by end,
        responsible_emp_id = coalesce(responsible_emp_id, p_emp),
        status = case when status = 'new' and p_result = 'talked' then 'contacted' else status end,
        next_action_at = case when nullif(p_result, '') is null and p_next is null then next_action_at else p_next end
    where id = p_lead_id
    returning * into l;
    return to_jsonb(l);
end $$;
revoke execute on function public.log_lead_contact(bigint, text, text, date, integer) from public, anon;
grant execute on function public.log_lead_contact(bigint, text, text, date, integer) to authenticated;
