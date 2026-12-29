// =====================================================================
//  K-CORE · Маршрут матеріалів: дані для domain/supply.js
//
//  Лише читання. Один набір запитів на весь робочий простір складу —
//  розділи отримують той самий результат, тож цифри в них не розходяться.
//  Чого в базі ще немає (представлення з пізніших міграцій) — просто
//  без цієї частини; без об'єктів, потреби чи залишків — помилка.
// =====================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { fetchAll } from './fetchAll';
import { buildSupply } from '../domain/supply';

export const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const soft = async (promise) => { try { const { data, error } = await promise; return error ? [] : data || []; } catch { return []; } };
const softAll = async (build) => { try { return await fetchAll(build); } catch { return []; } };

export async function loadSupplyRaw(today) {
    const [objects, needs, stock, site, nomenclature, categories, warehouses, employees, reservations, requests, orders, visits, leftovers, offers, offerNeeds, given] = await Promise.all([
        fetchAll(() => supabase.from('installations')
            .select('custom_id, name, status, workflow_stage, created_at, responsible_emp_id, brigadier_emp_id, client:clients(name, company_name, populated_place, phone)')
            .in('status', ['planning', 'in_progress', 'pending', 'on_hold', 'completed']).order('custom_id')),
        fetchAll(() => supabase.from('v_object_material_needs').select('*').order('installation_custom_id').order('nomenclature_id')),
        fetchAll(() => supabase.from('v_warehouse_stock_available').select('*').order('nomenclature_id').order('warehouse_id')),
        softAll(() => supabase.from('v_object_site_stock').select('installation_custom_id, nomenclature_id, nomenclature_name, issued_quantity')
            .gt('issued_quantity', 0).order('installation_custom_id').order('nomenclature_id')),
        fetchAll(() => supabase.from('nomenclature').select('id, name, sku, category_id, unit:units(name)').order('id')),
        soft(supabase.from('categories').select('id, name, parent_id')),
        soft(supabase.from('warehouses').select('id, name, is_active').order('name')),
        soft(supabase.from('employees').select('id, custom_id, name, tier')),
        softAll(() => supabase.from('reservations')
            .select(`id, installation_custom_id, client_id, warehouse_id, nomenclature_id, reserved_quantity, released_quantity, reserved_at, created_at, created_by, notes,
                client:clients(id, custom_id, name, company_name, phone)`)
            .eq('status', 'active').order('id')),
        softAll(() => supabase.from('procurement_requests').select('id, installation_custom_id, nomenclature_id, quantity, status, source, note, created_at')
            .in('status', ['requested', 'ordered']).order('id')),
        soft(supabase.from('purchase_orders')
            .select('id, installation_custom_id, status, items:purchase_order_items(nomenclature_id, quantity, movements:stock_movements(quantity, operation_type))')
            .in('status', ['draft', 'sent', 'partially_received'])),
        soft(supabase.from('installation_workers').select('installation_custom_id, employee_custom_id, work_date')
            .gte('work_date', today).not('installation_custom_id', 'is', null)),
        soft(supabase.from('v_object_spec_leftovers').select('installation_custom_id, nomenclature_id, name, unit, to_return, to_release')),
        soft(supabase.from('v_object_offer_equipment').select('installation_custom_id, nomenclature_id, nomenclature_name, quantity')),
        soft(supabase.from('v_object_offer_need').select('installation_custom_id, need_status')),
        soft(supabase.from('stock_movements').select('installation_custom_id, nomenclature_id, quantity, reference_document')
            .eq('operation_type', 'issue').gte('operation_date', new Date(`${today}T00:00:00`).toISOString()).not('installation_custom_id', 'is', null)),
    ]);
    return { objects, needs, stock, site, nomenclature, categories, warehouses, employees, reservations, requests, orders, visits, leftovers, offers, offerNeeds, given };
}

/** { supply, raw, loading, error, reload } — після дії викликайте reload(), старі цифри лишаються на екрані до нових */
export function useSupply(enabled = true) {
    const { employee } = useAuth();
    const myId = employee?.custom_id ?? null;
    const [raw, setRaw] = useState(null);
    const [today, setToday] = useState(isoDay);
    const [error, setError] = useState(null);
    const seq = useRef(0);

    const reload = useCallback(async () => {
        const my = ++seq.current;
        const day = isoDay();
        try {
            const data = await loadSupplyRaw(day);
            if (my !== seq.current) return;   // новіше оновлення вже в дорозі
            setToday(day);
            setRaw(data);
            setError(null);
        } catch (e) {
            if (my === seq.current) setError(e);
        }
    }, []);

    useEffect(() => { if (enabled) reload(); return () => { seq.current += 1; }; }, [enabled, reload]);

    const supply = useMemo(() => (raw ? buildSupply(raw, { today, myId }) : null), [raw, today, myId]);
    return { supply, raw, today, loading: !raw && !error, error, reload };
}
