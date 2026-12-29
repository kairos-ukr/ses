// =====================================================================
//  K-CORE · Ставки працівників за день (таблиця employee_rates)
//  Правила — domain/rates.js. Поки таблиці в базі немає, єдина ставка
//  людини (employees.day_rate) діє на всі дні, як і було.
// =====================================================================

import { supabase } from '../supabaseClient';
import { fetchAll } from './fetchAll';
import { hasEmployeeRates } from './features';

/** { dated, byEmp: Map employees.id → [{ id, date_from, day_rate, saved_by, saved_at }] } */
export async function loadRates() {
    const dated = await hasEmployeeRates();
    const rows = dated
        ? await fetchAll(() => supabase.from('employee_rates').select('*').order('id'))
        : (await fetchAll(() => supabase.from('employees').select('id, day_rate').not('day_rate', 'is', null).order('id'))).map(x => ({ id: null, employee_id: x.id, date_from: '2000-01-01', day_rate: x.day_rate }));
    const byEmp = new Map();
    rows.forEach(r => { if (!byEmp.has(r.employee_id)) byEmp.set(r.employee_id, []); byEmp.get(r.employee_id).push(r); });
    return { dated, byEmp };
}

const must = ({ error }) => { if (error) throw error; };

/** list: [{ employee_id, date_from, day_rate }] — ставка з того самого дня замінюється */
export const saveRates = async (list, by) => must(await supabase.from('employee_rates').upsert(
    list.map(r => ({ ...r, saved_by: by || null, saved_at: new Date().toISOString() })), { onConflict: 'employee_id,date_from' },
));
export const updateRate = async (id, patch, by) => must(await supabase.from('employee_rates').update({ ...patch, saved_by: by || null, saved_at: new Date().toISOString() }).eq('id', id));
export const deleteRate = async (id) => must(await supabase.from('employee_rates').delete().eq('id', id));
