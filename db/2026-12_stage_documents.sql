-- =====================================================================
--  K-CORE · Етап «Документи» наприкінці воронки (рішення власника 24.12.2026)
--
--  Воронка: … → Монтаж → Запуск → Документи → об'єкт завершено.
--  Сам етап описаний у src/domain/stages.js; workflow_stage — звичайний
--  текст, тож колонки міняти не треба. Але три місця в базі перелічують
--  етапи поіменно, і без цього об'єкт на «Документах» зник би:
--    • v_receivables — зі списку боргів;
--    • v_object_spec_leftovers — з «повернути на склад після зміни специфікації»;
--    • stage_task_label — у сповіщеннях був би ключ замість назви.
--  «Взяти з собою» (v_object_take_list) навмисно без змін: після запуску
--  на об'єкт уже нічого не везуть.
--
--  Дані не змінюються — копія не потрібна. Повторний запуск безпечний.
--  Повернути назад: прибрати 'documents' з тих самих трьох місць.
-- =====================================================================

do $$
declare
    v    text;
    def  text;
    opts text;
    one  constant text := $q$'monitoring_setup'::text,$q$;
begin
    foreach v in array array['v_receivables', 'v_object_spec_leftovers'] loop
        def := pg_get_viewdef(('public.' || v)::regclass);
        continue when position($q$'documents'::text$q$ in def) > 0;
        if (length(def) - length(replace(def, one, ''))) / length(one) <> 1 then
            raise exception 'Перегляд % виглядає інакше, ніж очікували', v;
        end if;
        -- create or replace скидає налаштування перегляду, тож повторюємо їх
        select case when reloptions is null then '' else ' with (' || array_to_string(reloptions, ', ') || ')' end
          into opts from pg_class where oid = ('public.' || v)::regclass;
        execute format('create or replace view public.%I%s as %s', v, opts,
            replace(def, one, one || $q$ 'documents'::text,$q$));
    end loop;

    def := pg_get_functiondef('public.stage_task_label(text)'::regprocedure);
    if position($q$'documents'$q$ in def) = 0 then
        execute replace(def, $q$WHEN 'project' $q$, $q$WHEN 'documents'           THEN 'Документи для клієнта'
        WHEN 'project' $q$);
    end if;
end $$;

-- Перевірка: обидва перегляди знають етап, назва є, налаштування збережено
-- select stage_task_label('documents'),
--        (select reloptions from pg_class where relname = 'v_receivables');
