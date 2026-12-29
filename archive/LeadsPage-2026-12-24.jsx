// =====================================================================
//  K-CORE · Ліди — робота із заявками від першого дзвінка
//
//  «Робота» — черга: кого ніхто не взяв, кому дзвонити сьогодні, з ким
//  домовлено на потім. Рядок розгортається (pages/leads/LeadWork): що
//  вийшло з дзвінка, коли далі, журнал. Без вікон.
//  «Підсумок» — скільки прийшло, взяли, поговорили, стало об'єктами;
//  по людях і по сторінках сайту (pages/leads/LeadSummary).
//
//  Заявки з сайту приходять самі (db/2026-10_site_leads.sql) вільними:
//  їх бачать усі, хто має «Ліди». Хто перший узяв чи записав дзвінок —
//  того й заявка. «Розподілити» віддає одразу кілька.
//  «Створити об'єкт» знаходить клієнта за телефоном або заводить нового
//  (функція бази convert_lead); файли ліда переходять в об'єкт.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaPlus, FaArrowRight, FaChevronDown, FaFunnelDollar, FaExternalLinkAlt, FaUserCheck } from 'react-icons/fa';

import Layout from './Layout';
import CallLink from './ui/CallLink';
import { supabase } from './supabaseClient';
import { useAuth } from './AuthProvider';
import {
    T, Btn, Chip, Field, Drawer, Picker, Segmented, SearchInput, Skeleton, EmptyState, Person,
    useToast, useConfirm, humanError,
} from './ui';
import {
    LEAD_STATUSES, ACTIVE_LEAD_STATUSES, getLeadStatus, isLeadActive, leadAdLabel, LEAD_SOURCES, getLeadSourceLabel, phoneKey,
    leadGroup, leadCameAt, getContactResult,
} from './domain/leads';
import { getLostReasonLabel } from './domain/objects';
import { daysSince } from './domain/pipeline';
import { fetchAll } from './utils/fetchAll';
import { hasLeadEvents, hasLeadTaking } from './utils/features';
import { WORKFLOW_UPLOADER_URL } from './utils/workflowUpload';
import LeadFiles from './LeadFiles';
import LeadWork, { addDays, dayText } from './pages/leads/LeadWork';
import LeadSummary from './pages/leads/LeadSummary';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' }) : '');
const fmtTime = (d) => (d ? new Date(d).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

/* Групи черги. Те саме — фільтри зверху й розділи списку. ?v= у посиланнях */
const GROUPS = [
    { key: 'free', label: 'Ніхто не взяв', tone: 'danger' },
    { key: 'call', label: 'Подзвонити', tone: 'warn' },
    { key: 'later', label: 'Домовлено на потім', tone: 'accent' },
    { key: 'converted', label: "Стали об'єктами", tone: 'ok' },
    { key: 'lost', label: 'Відмови', tone: 'neutral' },
];
const OPEN_GROUPS = ['call', 'free', 'later'];      // обіцяні дзвінки — перші, щоб не губились під новими
const TILE_TONE = { danger: 'text-rose-700', warn: 'text-amber-700', accent: 'text-indigo-700', ok: 'text-emerald-700', neutral: 'text-slate-600' };

const STATIONS = ['Мережева', 'Гібридна', 'Автономна', 'Інвертор + АКБ'];

const emptyLead = (me) => ({
    contact_name: '', phone: '', place: '', source: '', request: '', capacity_kw: '', station_type: '',
    status: 'new', first_contact_at: addDays(0), next_action_at: addDays(1),
    responsible_emp_id: me ?? '', notes: '', lost_reason: '', lost_comment: '',
});

/** Коли наступний контакт: «сьогодні», «прострочено 3 дн», «18.10» */
const nextLabel = (d) => {
    if (!d) return null;
    const today = addDays(0);
    if (d === today) return { text: 'сьогодні', tone: 'warn' };
    if (d < today) return { text: `прострочено ${daysSince(d)} дн`, tone: 'danger' };
    if (d === addDays(1)) return { text: 'завтра', tone: 'neutral' };
    return { text: fmt(d), tone: 'neutral' };
};

export default function LeadsPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const { employee, user, can, canAll } = useAuth();
    const me = employee?.custom_id ?? null;
    // Доступи → «Ліди»: «лише свої» — де людина відповідальна
    const leadsAll = canAll('leads');
    const canAddLead = can('leads', 'add');
    const canEditLead = can('leads', 'edit');
    const [params, setParams] = useSearchParams();
    const view = params.get('v') === 'due' ? 'call' : GROUPS.some(g => g.key === params.get('v')) ? params.get('v') : null;
    const tab = params.get('t') === 'summary' ? 'summary' : 'work';
    const today = addDays(0);

    const [leads, setLeads] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [who, setWho] = useState('');             // '' — усі, інакше custom_id
    const [events, setEvents] = useState([]);       // журнал дзвінків
    const [journalOn, setJournalOn] = useState(false);
    const [openId, setOpenId] = useState(null);     // розгорнута заявка
    const [picking, setPicking] = useState(null);   // Set — розподіляємо вільні
    const [giveTo, setGiveTo] = useState('');
    const [limit, setLimit] = useState(60);

    const [form, setForm] = useState(null);       // відкрита картка ліда (новий або наявний)
    const [saving, setSaving] = useState(false);
    const [takingId, setTakingId] = useState(null);
    const [hasTaking, setHasTaking] = useState(false);
    const canTake = canEditLead && me != null;

    useEffect(() => { hasLeadTaking().then(setHasTaking); hasLeadEvents().then(setJournalOn); }, []);

    const loadEvents = useCallback(async () => {
        if (!await hasLeadEvents()) return;
        try { setEvents(await fetchAll(() => supabase.from('lead_events').select('*').order('id', { ascending: false }))); } catch { /* без журналу список працює */ }
    }, []);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [rows, em, cl] = await Promise.all([
                fetchAll(() => supabase.from('leads').select('*').order('created_at', { ascending: false })),
                supabase.from('employees').select('custom_id, name, role, access_blocked_at').order('name'),
                fetchAll(() => supabase.from('clients').select('custom_id, name, phone').order('custom_id')),
            ]);
            setLeads(rows);
            setEmployees(em.data || []);
            setClients(cl);
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => { load(); loadEvents(); }, [load, loadEvents]);

    const empName = useCallback((id) => employees.find(e => e.custom_id === Number(id))?.name || null, [employees]);

    // Вільні (ще ніхто не веде) бачать усі — щоб хтось їх узяв
    const mine = useMemo(() => leads.filter(l => leadsAll || l.responsible_emp_id == null || l.responsible_emp_id === me), [leads, leadsAll, me]);

    const searched = useMemo(() => {
        const q = search.trim().toLowerCase();
        const qPhone = phoneKey(search) || search.replace(/\D/g, '');
        return mine.filter(l => (!who || l.responsible_emp_id == null || String(l.responsible_emp_id) === who) && (!q
            || [l.contact_name, l.place, l.request, l.notes].some(v => (v || '').toLowerCase().includes(q))
            || (qPhone.length >= 4 && (l.phone || '').replace(/\D/g, '').includes(qPhone))));
    }, [mine, search, who]);

    const byGroup = useMemo(() => {
        const m = Object.fromEntries(GROUPS.map(g => [g.key, []]));
        searched.forEach(l => m[leadGroup(l, today)]?.push(l));
        const came = (l) => new Date(leadCameAt(l)).getTime();
        m.free.sort((a, b) => came(b) - came(a));              // свіжі першими: їм дзвонити найважливіше
        m.call.sort((a, b) => String(a.next_action_at || '').localeCompare(String(b.next_action_at || '')) || came(b) - came(a));
        m.later.sort((a, b) => String(a.next_action_at).localeCompare(String(b.next_action_at)));
        m.converted.sort((a, b) => new Date(b.converted_at || 0) - new Date(a.converted_at || 0));
        m.lost.sort((a, b) => new Date(b.lost_at || 0) - new Date(a.lost_at || 0));
        return m;
    }, [searched, today]);

    // Без фільтра — лише відкриті; під час пошуку — усе, щоб знайти й закриту
    const shown = view ? [view] : search.trim() ? GROUPS.map(g => g.key) : OPEN_GROUPS;

    const eventsOf = useMemo(() => {
        const m = new Map();
        events.forEach(e => { if (!m.has(e.lead_id)) m.set(e.lead_id, []); m.get(e.lead_id).push(e); });
        return m;
    }, [events]);
    // Хто працює із заявками — для вибору людини
    const workers = useMemo(() => employees.filter(e => leads.some(l => l.responsible_emp_id === e.custom_id)), [employees, leads]);

    /* --- Картка ліда --- */
    const openNew = () => { setForm(emptyLead(me)); };
    const openLead = (l) => {
        setForm({
            ...emptyLead(me), ...l,
            capacity_kw: l.capacity_kw ?? '', responsible_emp_id: l.responsible_emp_id ?? '',
            next_action_at: l.next_action_at || '', source: l.source || '', station_type: l.station_type || '',
        });
    };
    const setF = (patch) => setForm(f => ({ ...f, ...patch }));

    // Такий телефон уже є серед клієнтів чи лідів
    const dupes = useMemo(() => {
        const key = phoneKey(form?.phone);
        if (!key) return null;
        const c = clients.find(x => phoneKey(x.phone) === key);
        const l = leads.find(x => x.id !== form.id && phoneKey(x.phone) === key);
        return (c || l) ? { client: c, lead: l } : null;
    }, [form?.phone, form?.id, clients, leads]);

    // Хто і коли взяв у роботу: призначили людину (або іншу) — з цієї миті; зняли — лід знову вільний
    const takingOf = (f, resp) => {
        if (!hasTaking) return {};
        if (resp == null) return { taken_at: null, taken_by: null };
        const before = f.id ? leads.find(x => x.id === f.id) : null;
        return (before?.responsible_emp_id ?? null) !== resp || !f.taken_at
            ? { taken_at: new Date().toISOString(), taken_by: resp } : {};
    };

    const payloadOf = (f) => ({
        ...takingOf(f, f.responsible_emp_id === '' ? null : Number(f.responsible_emp_id)),
        contact_name: f.contact_name.trim(),
        phone: (f.phone || '').trim() || null,
        place: (f.place || '').trim() || null,
        source: f.source || null,
        request: (f.request || '').trim() || null,
        capacity_kw: f.capacity_kw === '' ? null : Number(f.capacity_kw),
        station_type: f.station_type || null,
        status: f.status,
        first_contact_at: f.first_contact_at || addDays(0),
        next_action_at: f.next_action_at || null,
        responsible_emp_id: f.responsible_emp_id === '' ? null : Number(f.responsible_emp_id),
        notes: (f.notes || '').trim() || null,
        lost_reason: f.status === 'lost' ? f.lost_reason : null,
        lost_comment: f.status === 'lost' ? ((f.lost_comment || '').trim() || null) : null,
        lost_at: f.status === 'lost' ? (f.lost_at || new Date().toISOString()) : null,
    });

    const save = async (f = form) => {
        if (!f.contact_name.trim()) { toast('Вкажіть, хто звернувся', 'error'); return null; }
        if (f.status === 'lost' && !f.lost_reason) { toast('Оберіть причину відмови', 'error'); return null; }
        setSaving(true);
        try {
            const payload = payloadOf(f);
            const { data, error } = f.id
                ? await supabase.from('leads').update(payload).eq('id', f.id).select().single()
                : await supabase.from('leads').insert({ ...payload, created_by: employee?.id || null }).select().single();
            if (error) throw error;
            setLeads(prev => (f.id ? prev.map(l => (l.id === data.id ? data : l)) : [data, ...prev]));
            return data;
        } catch (e) {
            toast(humanError(e), 'error');
            return null;
        } finally {
            setSaving(false);
        }
    };

    const saveAndClose = async () => {
        const saved = await save();
        if (saved) { toast(form.id ? 'Лід збережено' : 'Лід додано'); setForm(null); }
    };

    const putLead = (row) => setLeads(prev => prev.map(x => (x.id === row.id ? row : x)));

    const convert = async (l) => {
        const client = clients.find(x => phoneKey(x.phone) && phoneKey(x.phone) === phoneKey(l.phone));
        const ok = await confirm({
            title: 'Створити об\'єкт?',
            message: `«${l.contact_name}» стане клієнтом, і для нього з'явиться об'єкт на етапі «Заміри».${client ? ` Телефон уже є в клієнта «${client.name}», тож об'єкт буде в нього.` : ''}`,
            confirmLabel: 'Створити',
        });
        if (!ok) return;
        setSaving(true);
        try {
            // Вільний лід, з якого роблять об'єкт, бере той, хто робить
            if (l.responsible_emp_id == null && me != null) {
                const { error } = await supabase.from('leads').update({ responsible_emp_id: me, ...(hasTaking ? { taken_at: new Date().toISOString(), taken_by: me } : {}) }).eq('id', l.id);
                if (error) throw error;
            }
            const { data: instId, error } = await supabase.rpc('convert_lead', { p_lead_id: l.id, p_client_id: null, p_creator_email: user?.email || null });
            if (error) throw error;
            // Сервер документів одразу переносить папку ліда (фото, документи) в папку об'єкта
            fetch(`${WORKFLOW_UPLOADER_URL}/documents/${instId}`).catch(() => { });
            toast(`Створено об'єкт СЕС-${instId}`, 'success', { label: 'Відкрити', onClick: () => navigate(`/project/${instId}`) });
            load();
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setSaving(false);
        }
    };

    /** Відмова з причиною; quiet — повідомлення покаже той, хто викликав. Повертає оновлений рядок або null */
    const closeLost = async (l, { reason, comment }, quiet = false) => {
        const { data, error } = await supabase.from('leads')
            .update({ status: 'lost', lost_reason: reason, lost_comment: (comment || '').trim() || null, lost_at: new Date().toISOString() })
            .eq('id', l.id).select().single();
        if (error) { if (quiet) throw error; toast(humanError(error), 'error'); return null; }
        putLead(data);
        if (!quiet) toast('Заявку закрито');
        return data;
    };

    const reopen = async (l) => {
        const { data, error } = await supabase.from('leads')
            .update({ status: 'contacted', lost_reason: null, lost_comment: null, lost_at: null, next_action_at: today })
            .eq('id', l.id).select().single();
        if (error) { toast(humanError(error), 'error'); return; }
        putLead(data);
        toast('Заявка знову в роботі');
    };

    /* --- Розподілити вільні --- */
    const give = async () => {
        const to = leadsAll ? Number(giveTo) : me;
        if (!to || !picking?.size) return;
        setSaving(true);
        const { data, error } = await supabase.from('leads')
            .update({ responsible_emp_id: to, ...(hasTaking ? { taken_at: new Date().toISOString(), taken_by: to } : {}) })
            .in('id', [...picking]).is('responsible_emp_id', null).select();
        setSaving(false);
        if (error) { toast(humanError(error), 'error'); return; }
        const got = new Map((data || []).map(r => [r.id, r]));
        setLeads(prev => prev.map(l => got.get(l.id) || l));
        setPicking(null);
        toast(`${to === me ? 'Взято' : `Передано: ${empName(to)}`} · ${got.size}`);
    };

    /* --- Взяти в роботу: хто перший — того й лід --- */
    const take = async (l) => {
        if (!canTake) return;
        setTakingId(l.id);
        try {
            const patch = { responsible_emp_id: me, ...(hasTaking ? { taken_at: new Date().toISOString(), taken_by: me } : {}) };
            const { data, error } = await supabase.from('leads').update(patch)
                .eq('id', l.id).is('responsible_emp_id', null).select();
            if (error) throw error;
            let row = data?.[0];
            if (!row) {
                const { data: fresh } = await supabase.from('leads').select('*').eq('id', l.id).maybeSingle();
                row = fresh;
                toast(fresh?.responsible_emp_id ? `Цей лід уже в роботі: ${empName(fresh.responsible_emp_id) || 'інший працівник'}` : 'Лід не знайдено — оновіть сторінку', 'warning');
            } else {
                toast('Лід у вас у роботі');
            }
            if (!row) return;
            setLeads(prev => prev.map(x => (x.id === row.id ? row : x)));
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setTakingId(null);
        }
    };

    // Посилання зі сповіщення: /leads?lead=12 — одразу відкрити цей лід
    const leadParam = params.get('lead');
    useEffect(() => {
        if (!leadParam || loading) return;
        const l = leads.find(x => String(x.id) === leadParam);
        if (l) { setOpenId(l.id); setTimeout(() => document.getElementById(`lead-${l.id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); }
        setParams(p => { const n = new URLSearchParams(p); n.delete('lead'); if (l) n.delete('v'); return n; }, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [leadParam, loading]);

    const savedLead = form?.id ? leads.find(x => x.id === form.id) : null;

    const setParam = (key, value) => setParams(p => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); return n; }, { replace: true });
    const toggleGroup = (key) => { setParam('v', view === key ? null : key); setPicking(null); setLimit(60); };
    const togglePick = (id) => setPicking(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

    const renderLead = (l, group) => {
        const open = openId === l.id;
        const st = getLeadStatus(l.status);
        const nx = group === 'call' || group === 'later' ? nextLabel(l.next_action_at) || { text: 'без дати', tone: 'warn' } : null;
        const owner = empName(l.responsible_emp_id);
        const calls = (eventsOf.get(l.id) || []).filter(e => e.result);
        const last = calls[0];
        const waits = daysSince(leadCameAt(l));
        const checked = picking?.has(l.id);
        const wants = [l.capacity_kw ? `${Number(l.capacity_kw)} кВт` : null, l.station_type, l.request].filter(Boolean).join(' · ');
        return (
            <li key={l.id} id={`lead-${l.id}`} className={`scroll-mt-20 ${open ? 'bg-white shadow-[inset_3px_0_0_0_#4f46e5]' : ''}`}>
                <div className={`px-4 py-3 flex flex-col md:flex-row md:items-center gap-x-4 gap-y-2.5 ${checked ? 'bg-indigo-50/60' : ''}`}>
                    <button type="button" onClick={() => (picking && group === 'free' ? togglePick(l.id) : setOpenId(open ? null : l.id))} aria-expanded={open}
                        className="min-w-0 flex-1 flex items-start gap-3 text-left">
                        {picking && group === 'free'
                            ? <span className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 text-[10px] ${checked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'}`}>{checked ? '✓' : ''}</span>
                            : <FaChevronDown size={11} className={`mt-1.5 text-slate-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />}
                        <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-[14.5px] font-semibold text-slate-900 break-words">{l.contact_name}</span>
                                {l.status !== 'new' && !['converted', 'lost'].includes(l.status) && <Chip tone={st.tone}>{st.label}</Chip>}
                            </span>
                            <span className="block text-[13px] text-slate-600 break-words">{[l.place, wants].filter(Boolean).join(' · ') || 'що хоче — не записано'}</span>
                            <span className="block text-[12.5px] text-slate-500">
                                {group === 'lost' ? `${getLostReasonLabel(l.lost_reason)}${l.lost_comment ? `: ${l.lost_comment}` : ''} · ${fmt(l.lost_at)}`
                                    : group === 'converted' ? `СЕС-${l.installation_custom_id} · ${fmt(l.converted_at)}`
                                        : <>
                                            прийшла {waits === 0 ? 'сьогодні' : `${dayText(leadCameAt(l))}, ${waits} дн тому`}
                                            {calls.length > 0 && <> · дзвінків {calls.length}, останній {fmt(last.created_at)}: {getContactResult(last.result).label.toLowerCase()}</>}
                                        </>}
                            </span>
                        </span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2 pl-6 md:pl-0 md:justify-end">
                        {nx && <Chip tone={nx.tone}>{nx.text}</Chip>}
                        {owner && <Person name={owner} />}
                        <CallLink phone={l.phone} who="Заявка" name={l.contact_name} />
                        {group === 'free' && canTake && !picking && !open && (
                            <Btn icon={FaUserCheck} disabled={takingId === l.id} onClick={() => take(l)}>{takingId === l.id ? 'Беру…' : 'Взяти'}</Btn>
                        )}
                        {group === 'converted' && l.installation_custom_id && <Btn icon={FaArrowRight} onClick={() => navigate(`/project/${l.installation_custom_id}`)}>Об'єкт</Btn>}
                        {group === 'lost' && canEditLead && <Btn onClick={() => reopen(l)}>Повернути</Btn>}
                    </div>
                </div>
                {open && (
                    <LeadWork lead={l} events={eventsOf.get(l.id) || []} me={me} canEdit={canEditLead} canConvert={canEditLead && can('objects', 'add')} journalOn={journalOn}
                        empName={empName} busy={saving || takingId === l.id}
                        onLogged={(row) => { putLead(row); loadEvents(); }} onLost={closeLost} onTake={canTake ? take : null} onEdit={openLead} onConvert={convert} />
                )}
            </li>
        );
    };

    return (
        <Layout>
            <div className="max-w-[1400px] mx-auto p-3 sm:p-6 space-y-4 text-slate-800">

                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Ліди</h1>
                    <Segmented options={[{ value: 'work', label: 'Робота' }, { value: 'summary', label: 'Підсумок' }]} value={tab} onChange={v => setParam('t', v === 'summary' ? v : null)} />
                    <span className="hidden sm:block flex-1" />
                    {canAddLead && <Btn variant="accent" icon={FaPlus} onClick={openNew} className="ml-auto sm:ml-0">Новий лід</Btn>}
                </div>

                {tab === 'summary' ? (loading ? <Skeleton rows={6} /> : <LeadSummary leads={mine} events={events} empName={empName} />) : <>
                    {/* Скільки чого — і водночас фільтр */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                        {GROUPS.map(g => {
                            const n = byGroup[g.key].length;
                            const on = view === g.key;
                            return (
                                <button key={g.key} type="button" onClick={() => toggleGroup(g.key)} aria-pressed={on}
                                    className={`text-left px-4 py-3 rounded-xl border bg-white transition-colors ${on ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200 hover:border-slate-300'}`}>
                                    <span className="block text-[13px] font-semibold text-slate-600">{g.label}</span>
                                    <span className={`block mt-0.5 text-[24px] leading-tight font-bold tabular-nums ${n ? TILE_TONE[g.tone] : 'text-slate-400'}`}>{loading ? '…' : n}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <SearchInput value={search} onChange={setSearch} placeholder="Ім'я, телефон, місто…" className="w-full sm:w-72" />
                        {leadsAll && workers.length > 0 && (
                            <select aria-label="Хто веде" className={`${T.select} !w-full sm:!w-auto`} value={who} onChange={e => setWho(e.target.value)}>
                                <option value="">Хто веде: усі</option>
                                {me != null && <option value={String(me)}>Лише мої</option>}
                                {workers.filter(e => e.custom_id !== me).map(e => <option key={e.custom_id} value={String(e.custom_id)}>{e.name}</option>)}
                            </select>
                        )}
                        {view && <Btn variant="ghost" onClick={() => toggleGroup(view)}>Показати всі відкриті</Btn>}
                    </div>

                    {loading ? <div className={T.card}><Skeleton rows={6} /></div> : shown.every(k => !byGroup[k].length) ? (
                        <div className={T.card}>
                            <EmptyState icon={FaFunnelDollar} title={leads.length ? 'Тут порожньо' : 'Заявок ще немає'}
                                hint={leads.length ? null : 'Заявки з сайту з\'являться самі. Дзвінки й звернення в месенджер додавайте вручну.'}>
                                {!leads.length && canAddLead && <Btn variant="accent" icon={FaPlus} onClick={openNew}>Новий лід</Btn>}
                            </EmptyState>
                        </div>
                    ) : shown.filter(k => byGroup[k].length).map(k => {
                        const g = GROUPS.find(x => x.key === k);
                        const list = byGroup[k];
                        return (
                            <section key={k} className={`${T.card} overflow-hidden`}>
                                <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-2 min-h-[52px]">
                                    <h2 className="text-[15px] font-bold text-slate-900">{g.label} <span className="ml-1 font-semibold text-slate-400 tabular-nums">{list.length}</span></h2>
                                    <span className="flex-1" />
                                    {k === 'free' && canTake && list.length > 1 && (!picking ? (
                                        <Btn onClick={() => { setPicking(new Set()); setOpenId(null); }}>{leadsAll ? 'Розподілити' : 'Взяти кілька'}</Btn>
                                    ) : (
                                        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
                                            <Btn variant="ghost" onClick={() => setPicking(picking.size === list.length ? new Set() : new Set(list.map(l => l.id)))}>
                                                {picking.size === list.length ? 'Зняти всі' : 'Вибрати всі'}
                                            </Btn>
                                            {leadsAll && (
                                                <select aria-label="Кому віддати" className={`${T.select} !w-auto`} value={giveTo} onChange={e => setGiveTo(e.target.value)}>
                                                    <option value="">Кому…</option>
                                                    {me != null && <option value={String(me)}>Собі</option>}
                                                    {employees.filter(e => ['office', 'super_admin'].includes(e.role) && !e.access_blocked_at && e.custom_id !== me).map(e => <option key={e.custom_id} value={String(e.custom_id)}>{e.name}</option>)}
                                                </select>
                                            )}
                                            <Btn variant="accent" onClick={give} disabled={saving || !picking.size || (leadsAll && !giveTo)}>{leadsAll ? 'Віддати' : 'Взяти'} {picking.size || ''}</Btn>
                                            <Btn onClick={() => setPicking(null)}>Скасувати</Btn>
                                        </div>
                                    ))}
                                </div>
                                <ul className="divide-y divide-slate-100">{list.slice(0, limit).map(l => renderLead(l, k))}</ul>
                                {list.length > limit && <div className="p-3 text-center border-t border-slate-100"><Btn variant="soft" onClick={() => setLimit(x => x + 60)}>Показати ще {Math.min(60, list.length - limit)}</Btn></div>}
                            </section>
                        );
                    })}
                </>}
            </div>

            {/* Картка ліда */}
            <Drawer
                isOpen={!!form}
                onClose={() => setForm(null)}
                title={form?.id ? form.contact_name || 'Лід' : 'Новий лід'}
                subtitle={form?.id ? `Перший контакт ${fmt(form.first_contact_at)} · ${getLeadSourceLabel(form.source)}` : null}
                size="md"
                onSubmit={() => { if (!saving && (form?.id ? canEditLead : canAddLead)) saveAndClose(); }}
                submitHint="зберегти"
                footer={form && <>
                    <Btn variant="outline" onClick={() => setForm(null)}>{(form.id ? canEditLead : canAddLead) ? 'Скасувати' : 'Закрити'}</Btn>
                    {(form.id ? canEditLead : canAddLead) && (
                        <Btn variant="accent" onClick={saveAndClose} disabled={saving}>{saving ? 'Збереження…' : 'Зберегти'}</Btn>
                    )}
                </>}
            >
                {form && (
                    <div className="space-y-4">
                        {form.status === 'converted' && form.installation_custom_id && (
                            <a href={`#/project/${form.installation_custom_id}`}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[13.5px] font-semibold text-emerald-800">
                                Став об'єктом СЕС-{form.installation_custom_id} <FaExternalLinkAlt size={11} />
                            </a>
                        )}

                        {form.source === 'site' && form.site_info && (
                            <div className="text-[12.5px] text-slate-500">
                                {[
                                    `Заявка з сайту ${fmtTime(form.site_info.received_at || form.created_at)}`,
                                    leadAdLabel(form) ? `реклама: ${leadAdLabel(form)}` : null,
                                    form.site_info.repeats ? `повторних: ${form.site_info.repeats}` : null,
                                ].filter(Boolean).join(' · ')}
                            </div>
                        )}

                        {isLeadActive(form.status) && (
                            <div>
                                <span className={`${T.label} block mb-1.5`}>Стан</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {LEAD_STATUSES.filter(s => ACTIVE_LEAD_STATUSES.includes(s.key)).map(s => (
                                        <button key={s.key} type="button" onClick={() => setF({ status: s.key })}
                                            className={`px-3 h-9 rounded-lg text-[13px] font-semibold border transition-colors
                                                ${form.status === s.key ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'}`}>
                                            {s.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <Field label="Хто звернувся" required>
                            <input className={T.input} value={form.contact_name} onChange={e => setF({ contact_name: e.target.value })} placeholder="Ім'я або компанія" />
                        </Field>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Field label="Телефон">
                                <input type="tel" className={T.input} value={form.phone || ''} onChange={e => setF({ phone: e.target.value })} placeholder="+380…" />
                            </Field>
                            <Field label="Населений пункт">
                                <input className={T.input} value={form.place || ''} onChange={e => setF({ place: e.target.value })} />
                            </Field>
                        </div>
                        {dupes && (
                            <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[12.5px] text-amber-900">
                                Такий телефон уже є:
                                {dupes.client && <> клієнт <a className="font-semibold underline" href={`#/clients/${dupes.client.custom_id}`}>{dupes.client.name}</a></>}
                                {dupes.client && dupes.lead && ','}
                                {dupes.lead && <> лід «{dupes.lead.contact_name}» ({getLeadStatus(dupes.lead.status).label.toLowerCase()})</>}
                            </div>
                        )}

                        <div>
                            <span className={`${T.label} block mb-1.5`}>Звідки дізнався</span>
                            <div className="flex flex-wrap gap-1.5">
                                {LEAD_SOURCES.map(s => (
                                    <button key={s.key} type="button" onClick={() => setF({ source: form.source === s.key ? '' : s.key })}
                                        className={`px-2.5 h-8 rounded-lg text-[12.5px] font-semibold border transition-colors
                                            ${form.source === s.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <Field label="Що хоче">
                            <textarea rows="2" className={`${T.input} h-auto py-2 resize-y`} value={form.request || ''} onChange={e => setF({ request: e.target.value })}
                                placeholder="Напр. станція на дах приватного будинку, резерв на випадок відключень" />
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Потужність, кВт">
                                <input type="number" min="0" step="0.1" className={T.input} value={form.capacity_kw} onChange={e => setF({ capacity_kw: e.target.value })} />
                            </Field>
                            <Field label="Тип станції">
                                <select className={T.select} value={form.station_type || ''} onChange={e => setF({ station_type: e.target.value })}>
                                    <option value="">Ще невідомо</option>
                                    {STATIONS.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                            </Field>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Field label="Хто веде">
                                <Picker options={employees.map(e => ({ id: e.custom_id, label: e.name }))} value={form.responsible_emp_id}
                                    onChange={v => setF({ responsible_emp_id: v })} placeholder="Ніхто — лід вільний" searchPlaceholder="Пошук…" />
                                {form.taken_at && Number(form.responsible_emp_id) === Number(savedLead?.responsible_emp_id) && (
                                    <div className="mt-1 text-[11.5px] text-slate-500">У роботі з {fmtTime(form.taken_at)}</div>
                                )}
                            </Field>
                            <Field label="Перший контакт">
                                <input type="date" className={T.input} value={form.first_contact_at || ''} onChange={e => setF({ first_contact_at: e.target.value })} />
                            </Field>
                        </div>

                        {isLeadActive(form.status) && (
                            <div>
                                <span className={`${T.label} block mb-1.5`}>Наступний контакт</span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {[{ l: 'Сьогодні', d: 0 }, { l: 'Завтра', d: 1 }, { l: 'Через 3 дні', d: 3 }, { l: 'Через тиждень', d: 7 }].map(o => (
                                        <button key={o.l} type="button" onClick={() => setF({ next_action_at: addDays(o.d) })}
                                            className={`px-2.5 h-8 rounded-lg text-[12.5px] font-semibold border transition-colors
                                                ${form.next_action_at === addDays(o.d) ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                                            {o.l}
                                        </button>
                                    ))}
                                    <input type="date" className={`${T.input} w-auto h-8`} value={form.next_action_at || ''} onChange={e => setF({ next_action_at: e.target.value })} />
                                </div>
                            </div>
                        )}

                        <Field label="Нотатки">
                            <textarea rows="3" className={`${T.input} h-auto py-2 resize-y`} value={form.notes || ''} onChange={e => setF({ notes: e.target.value })} />
                        </Field>

                        {form.id && form.status !== 'converted' && (
                            <LeadFiles leadId={form.id} canEdit={canEditLead} uploadedBy={employee?.name} />
                        )}
                    </div>
                )}
            </Drawer>
        </Layout>
    );
}
