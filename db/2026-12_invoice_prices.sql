-- =====================================================================
--  K-CORE · Ціни з рахунків постачальників (рішення власника 24.12.2026)
--
--  Відділ закупівель отримує рахунки в Excel. Програма бере з них ціни,
--  навіть якщо товар прийшов без оформленого приходу:
--    purchase_orders.price_only — рахунок внесено лише заради цін:
--      товару по ньому не чекаємо й на склад не приймаємо.
--  Ціна закупівлі тепер зважає на дату рахунку: старий файл, внесений
--  пізніше, не перебиває новішої ціни.
--
--  Наявні дані не змінюються — копія не потрібна.
--  Повернути назад: alter table public.purchase_orders drop column price_only;
--  і попередній текст функції з db/2026-10_object_profit.sql.
-- =====================================================================

alter table public.purchase_orders add column if not exists price_only boolean not null default false;
comment on column public.purchase_orders.price_only is 'Рахунок внесено лише заради цін: поставки по ньому не чекаємо';

create or replace function public.nomenclature_cost_from_purchase()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
    v_cur  text;
    v_date date;
begin
    if new.nomenclature_id is null or coalesce(new.unit_price, 0) <= 0 or coalesce(new.is_package, false) then
        return new;
    end if;
    select coalesce(currency, 'UAH'), coalesce(invoice_date, order_date)
      into v_cur, v_date from purchase_orders where id = new.purchase_order_id;
    v_date := coalesce(v_date, current_date);
    update nomenclature
       set cost_price = new.unit_price,
           cost_currency = coalesce(v_cur, 'UAH'),
           cost_price_updated_at = case when v_date >= current_date then now() else v_date::timestamp at time zone 'Europe/Kyiv' end
     where id = new.nomenclature_id
       and (cost_price is null or cost_price_updated_at is null
            or (cost_price_updated_at at time zone 'Europe/Kyiv')::date <= v_date);
    return new;
end $$;
