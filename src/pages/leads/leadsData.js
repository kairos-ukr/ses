// =====================================================================
//  K-CORE · Ліди: робота з базою (таблиця й екран клієнта)
//
//  Хто перший узяв — того й заявка: «взяти» спрацьовує, лише поки
//  відповідального немає. Свої та вільні бачить кожен, усіх — той, у
//  кого в «Доступах» стоїть «усі».
// =====================================================================

import { supabase } from '../../supabaseClient';
import { fetchAll } from '../../utils/fetchAll';
import { hasLeadEvents, hasLeadTaking } from '../../utils/features';

export const canSeeLead = (l, { leadsAll, me }) => leadsAll || l.responsible_emp_id == null || (me != null && Number(l.responsible_emp_id) === Number(me));

const isoDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };

const takenBy = async (id) => (await hasLeadTaking() ? { taken_at: id == null ? null : new Date().toISOString(), taken_by: id } : {});

export const allLeads = () => fetchAll(() => supabase.from('leads').select('*').order('created_at', { ascending: false }));

export async function allEvents() {
    if (!await hasLeadEvents()) return [];
    return fetchAll(() => supabase.from('lead_events').select('*').order('id', { ascending: false }));
}

export async function getLead(id) {
    const { data, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data || null;
}

export async function leadEvents(id) {
    if (!await hasLeadEvents()) return [];
    const { data, error } = await supabase.from('lead_events').select('*').eq('lead_id', id).order('id', { ascending: false });
    if (error) throw error;
    return data || [];
}

/** Журнал змін заявки: хто взяв, передав, відмова */
export async function leadChanges(id) {
    const { data } = await supabase.from('change_log').select('id, table_name, record_key, action, changes, actor_name, created_at')
        .eq('table_name', 'leads').eq('record_key', String(id)).order('created_at', { ascending: false }).limit(100);
    return data || [];
}

export async function loadPeople() {
    const { data, error } = await supabase.from('employees').select('custom_id, name, role, access_blocked_at').order('name');
    if (error) throw error;
    return data || [];
}

/** Взяти вільну заявку. { row, taken } — taken: false, якщо хтось устиг раніше */
export async function takeLead(id, me) {
    const { data, error } = await supabase.from('leads').update({ responsible_emp_id: me, ...await takenBy(me) })
        .eq('id', id).is('responsible_emp_id', null).select();
    if (error) throw error;
    if (data?.[0]) return { row: data[0], taken: true };
    return { row: await getLead(id), taken: false };
}

export async function giveLeads(ids, to) {
    const { data, error } = await supabase.from('leads').update({ responsible_emp_id: to, ...await takenBy(to) })
        .in('id', ids).is('responsible_emp_id', null).select();
    if (error) throw error;
    return data || [];
}

/** Відмова з причиною: одна заявка або кілька давніх одразу */
export async function closeLeads(ids, { reason, comment }) {
    const { data, error } = await supabase.from('leads')
        .update({ status: 'lost', lost_reason: reason, lost_comment: (comment || '').trim() || null, lost_at: new Date().toISOString() })
        .in('id', ids).in('status', ['new', 'contacted', 'measure']).select();
    if (error) throw error;
    return data || [];
}

export async function reopenLead(id) {
    const { data, error } = await supabase.from('leads')
        .update({ status: 'contacted', lost_reason: null, lost_comment: null, lost_at: null, next_action_at: addDays(0) })
        .eq('id', id).select().single();
    if (error) throw error;
    return data;
}

/** Дані з форми → рядок заявки. withDetails — чи є в базі область і тип об'єкта */
export const leadPayload = (f, withDetails) => {
    const t = (v) => (v || '').trim() || null;
    return {
        contact_name: f.contact_name.trim(), phone: t(f.phone), place: t(f.place), source: f.source || null, request: t(f.request),
        capacity_kw: f.capacity_kw === '' || f.capacity_kw == null ? null : Number(f.capacity_kw),
        station_type: f.station_type || null, notes: t(f.notes),
        responsible_emp_id: f.responsible_emp_id === '' || f.responsible_emp_id == null ? null : Number(f.responsible_emp_id),
        ...(withDetails ? { oblast: t(f.oblast), object_type: f.object_type || null } : {}),
    };
};

export async function saveLead(before, f, withDetails, employeeId) {
    const p = leadPayload(f, withDetails);
    const moved = (before?.responsible_emp_id ?? null) !== p.responsible_emp_id;
    const row = { ...p, ...(moved ? await takenBy(p.responsible_emp_id) : {}) };
    const q = before
        ? supabase.from('leads').update(row).eq('id', before.id)
        : supabase.from('leads').insert({ ...row, status: 'new', first_contact_at: addDays(0), next_action_at: addDays(1), created_by: employeeId || null });
    const { data, error } = await q.select().single();
    if (error) throw error;
    return data;
}

/* Порядок рядків таблиці — щоб на екрані клієнта гортати «попередній / наступний» */
const ORDER_KEY = 'kcore.leads.order';
export const rememberOrder = (ids, back) => { try { sessionStorage.setItem(ORDER_KEY, JSON.stringify({ ids, back })); } catch { /* немає сховища */ } };
export const recallOrder = () => { try { return JSON.parse(sessionStorage.getItem(ORDER_KEY)) || { ids: [] }; } catch { return { ids: [] }; } };
