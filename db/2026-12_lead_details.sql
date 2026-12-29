-- =====================================================================
--  K-CORE · Ліди: область і тип об'єкта (рішення власника 25.12.2026)
--
--  Що дізнались у розмові, записуємо в заявку. Коли клієнт готовий,
--  ці дані переходять у картку клієнта — вдруге вписувати не треба.
--
--  Два нові порожні поля, наявні дані не змінюються — копія не потрібна.
--  Повернути назад:
--    alter table public.leads drop column oblast, drop column object_type;
-- =====================================================================

alter table public.leads
    add column if not exists oblast      text,
    add column if not exists object_type text;
comment on column public.leads.oblast is 'Область: переходить у картку клієнта';
comment on column public.leads.object_type is 'Тип об''єкта, як у clients.object_type';
