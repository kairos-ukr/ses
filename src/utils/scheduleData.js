// =====================================================================
//  K-CORE · Графік монтажників за період — для «Історії» та «Виплат»
//  Один рядок = людина + день + об'єкт (або завдання без об'єкта).
// =====================================================================

import { supabase } from '../supabaseClient';
import { fetchAll } from './fetchAll';

export async function loadSchedule(from, to) {
    const rows = await fetchAll(() => supabase.from('installation_workers')
        .select('id, employee_custom_id, installation_custom_id, work_date, notes, business_trip, installation:installations(custom_id, name, client:clients(name, populated_place))')
        .gte('work_date', from).lte('work_date', to).not('employee_custom_id', 'is', null).order('id'));
    return rows.map(r => {
        const task = (r.notes || '').trim();
        return {
            row: r.id, emp: r.employee_custom_id, date: r.work_date, id: r.installation_custom_id || null, trip: !!r.business_trip,
            key: r.installation_custom_id ? String(r.installation_custom_id) : `t:${task.toLowerCase()}`,
            title: r.installation_custom_id ? (r.installation?.name || r.installation?.client?.name || `Об'єкт ${r.installation_custom_id}`) : (task || 'Завдання'),
            place: (r.installation?.client?.populated_place || '').trim() || null,
            note: r.installation_custom_id ? task || null : null,
        };
    });
}

/** Вихідні, відпустки й лікарняні: Map custom_id → Map дата → статус */
export async function loadAbsences(from, to) {
    const rows = await fetchAll(() => supabase.from('attendance').select('id, employee_custom_id, work_date, status')
        .gte('work_date', from).lte('work_date', to).in('status', ['OFF', 'VACATION', 'SICK_LEAVE']).order('id'));
    const m = new Map();
    rows.forEach(r => { if (!m.has(r.employee_custom_id)) m.set(r.employee_custom_id, new Map()); m.get(r.employee_custom_id).set(r.work_date, r.status); });
    return m;
}

/** Дні, коли людина працювала (до дня to включно), без відпусток і лікарняних */
export async function loadWorkDays(customId, to) {
    const [rows, off] = await Promise.all([
        fetchAll(() => supabase.from('installation_workers').select('id, work_date').eq('employee_custom_id', customId).lte('work_date', to).order('id')),
        fetchAll(() => supabase.from('attendance').select('id, work_date').eq('employee_custom_id', customId).in('status', ['OFF', 'VACATION', 'SICK_LEAVE']).order('id')),
    ]);
    const skip = new Set(off.map(r => r.work_date));
    return [...new Set(rows.map(r => r.work_date))].filter(d => !skip.has(d)).sort();
}
