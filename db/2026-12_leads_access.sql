-- =====================================================================
--  K-CORE · Доступи: ліди й КП менеджера — лише свої (рішення 25.12.2026)
--
--  «Один менеджер не буде бачити ліди іншого після того, як їх розділили»,
--  «в адміністратора немає нічого прихованого».
--
--   • Адміністратор: додаються «Комерційні пропозиції», усі.
--   • Офіс, Менеджер продажів: ліди — свої та вільні; КП — свої.
--     (в «Офісу» КП раніше не було зовсім)
--
--  Діє одразу для всіх, хто працює за цими шаблонами, — і в опублікованій
--  програмі. Людей «без обмежень» і з особистими доступами не чіпає.
--
--  Копія до змін: backup.access_templates_20261225
--  Повернути назад:
--    update public.access_templates t set perms = b.perms
--    from backup.access_templates_20261225 b where b.key = t.key;
-- =====================================================================

create schema if not exists backup;
create table if not exists backup.access_templates_20261225 as select * from public.access_templates;
revoke all on backup.access_templates_20261225 from anon, authenticated;

update public.access_templates
set perms = perms || '{"offers": {"view": true, "add": true, "edit": true, "delete": true, "all": true}}'::jsonb
where key = 'admin';

update public.access_templates
set perms = perms || '{"leads":  {"view": true, "add": true, "edit": true, "delete": true, "all": false},
                       "offers": {"view": true, "add": true, "edit": true, "delete": true, "all": false}}'::jsonb
where key in ('office', 'sales');
