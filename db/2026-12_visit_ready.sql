-- =====================================================================
--  K-CORE · Готовність об'єкта до виїзду (рішення власника 24.12.2026)
--
--  Менеджер доводить об'єкт до ясності: чи все є, чи можна їхати завтра,
--  чи коли зручно клієнту. Специфікацію й матеріали програма бачить сама;
--  тут — лише те, що знає тільки менеджер:
--    ready    — можна їхати (from_date — з якого дня, порожньо — будь-коли)
--    wait     — чекаємо клієнта (from_date — коли йому зручно, якщо відомо)
--    question — є питання (note — яке саме)
--  Один рядок на об'єкт. Немає рядка — менеджер ще не з'ясував.
--
--  Нова таблиця, наявні дані не змінюються — копія не потрібна.
--  Доступ — лише тим, хто увійшов у програму.
--  Повернути назад: drop table public.visit_ready;
-- =====================================================================

create table if not exists public.visit_ready (
    installation_custom_id integer primary key references public.installations(custom_id) on delete cascade,
    state      text not null check (state in ('ready', 'wait', 'question')),
    from_date  date,
    note       text check (note is null or char_length(note) <= 1000),
    updated_by integer,                         -- employees.custom_id
    updated_at timestamptz not null default now()
);
comment on table public.visit_ready is 'Готовність об''єкта до виїзду: відповідь менеджера';

alter table public.visit_ready enable row level security;
drop policy if exists visit_ready_all on public.visit_ready;
create policy visit_ready_all on public.visit_ready for all to authenticated using (true) with check (true);
revoke all on public.visit_ready from anon;
grant select, insert, update, delete on public.visit_ready to authenticated;

-- Наживо: зміну одного менеджера інші бачать одразу
do $$
begin
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visit_ready') then
        alter publication supabase_realtime add table public.visit_ready;
    end if;
end $$;
