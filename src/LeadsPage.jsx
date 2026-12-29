// =====================================================================
//  K-CORE · Ліди — таблиця всіх заявок (власник 25.12.2026)
//
//  Вкладки: Усі · Нові · Мої · Давні · Архів. Список поділено за тим, що
//  зробити: подзвонити, створити об'єкт, взяти в роботу, заплановано
//  (domain/leads → WORK_GROUPS). Цифри за період — лише в «Підсумку»:
//  планку показників угорі власник прибрав 25.12.
//  Натиснули рядок — екран клієнта /leads/:id (pages/leads/LeadPage).
//
//  «Давні» — ніхто не взяв понад 7 днів: не заважають свіжим, їх можна
//  роздати людям або закрити кілька одразу з причиною.
//  Хто бачить: свої та вільні — кожен; усіх — «Доступи» → «Ліди: усі».
//  Заявки з сайту приходять самі (db/2026-10_site_leads.sql).
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { FaArrowLeft, FaCalendarAlt, FaChartBar, FaCheck, FaFunnelDollar, FaHardHat, FaPhoneAlt, FaPlus, FaTimes, FaUserCheck } from './ui/icons';

import Layout from './Layout';
import useNewParam from './ui/useNewParam';
import { phoneText } from './ui/CallLink';
import { supabase } from './supabaseClient';
import { useAuth } from './AuthProvider';
import { Dots, T, Btn, Drawer, IconBtn, Person, SearchInput, Skeleton, EmptyState, useToast, humanError } from './ui';
import { WORK_GROUPS, getLeadStatus, inView, isLeadActive, lastVersion, leadNow, leadStep, leadWants, phoneKey, sortLeads, waitText, workGroup } from './domain/leads';
import { formatMoney, getLostReasonLabel } from './domain/objects';
import { daysSince } from './domain/pipeline';
import { fetchAll } from './utils/fetchAll';
import { hasLeadDetails } from './utils/features';
import LostReasonPicker from './LostReasonPicker';
import LeadSummary from './pages/leads/LeadSummary';
import LeadFields, { formOf } from './pages/leads/LeadFields';
import { PathMini } from './pages/leads/LeadPath';
import { addDays, allEvents, allLeads, canSeeLead, closeLeads, giveLeads, loadPeople, rememberOrder, saveLead, takeLead } from './pages/leads/leadsData';
import { offersBrief } from './pages/offers/kpApi';

const VIEWS = [
    { key: 'all', label: 'Усі' },
    { key: 'new', label: 'Нові' },
    { key: 'mine', label: 'Мої' },
    { key: 'old', label: 'Давні', tip: 'Ніхто не взяв понад 7 днів' },
    { key: 'archive', label: 'Архів' },
];
// Відкриваються посиланнями із «Сьогодні»
const EXTRA = [{ key: 'free', label: 'Вільні' }, { key: 'call', label: 'Подзвонити сьогодні' }];
const OLD_LINKS = { due: 'call', later: 'all', converted: 'archive', lost: 'archive' };
const GROUPED = ['all', 'mine'];
const GROUP_ICON = { call: FaPhoneAlt, ready: FaHardHat, take: FaUserCheck, plan: FaCalendarAlt };
const COLS = 'xl:grid-cols-[minmax(0,1fr)_132px_124px_104px_minmax(0,150px)_148px]';
const TEXT = { danger: 'font-semibold text-rose-700', warn: 'font-semibold text-amber-700', ok: 'font-semibold text-emerald-700' };

const fmt = (d) => (d ? new Date(d).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }) : '');

/** Коли дзвонити або чим закінчилось */
const nextOf = (l, group, today) => {
    if (l.status === 'converted') return { text: fmt(l.converted_at) };
    if (l.status === 'lost') return { text: [getLostReasonLabel(l.lost_reason).toLowerCase(), fmt(l.lost_at)].filter(Boolean).join(', ') };
    if (group === 'ready') return { text: "створити об'єкт", tone: 'ok' };
    const d = l.next_action_at;
    if (!d) return { text: 'вказати дзвінок', tone: 'warn' };
    if (d < today) return { text: `прострочено ${waitText(daysSince(`${d}T00:00:00`) * 24)}`, tone: 'danger' };
    if (d === today) return { text: 'сьогодні', tone: 'warn', call: true };
    return { text: d === addDays(1) ? 'завтра' : fmt(`${d}T12:00:00`), call: true };
};

export default function LeadsPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const { employee, can, canAll } = useAuth();
    const me = employee?.custom_id ?? null;
    const leadsAll = canAll('leads');       // Доступи → «Ліди»: усі чи лише свої
    const canEdit = can('leads', 'edit');
    const canTake = canEdit && me != null;
    const showMoney = can('offers');
    const [params, setParams] = useSearchParams();
    const asked = OLD_LINKS[params.get('v')] || params.get('v');
    const view = [...VIEWS, ...EXTRA].some(x => x.key === asked) ? asked : 'all';
    const tab = params.get('t') === 'summary' ? 'summary' : 'work';
    const who = params.get('who') || '';
    const search = params.get('q') || '';
    const today = addDays(0);

    const [leads, setLeads] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [events, setEvents] = useState([]);
    const [offers, setOffers] = useState({ versions: new Map(), drafts: new Set() });
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [withDetails, setWithDetails] = useState(false);

    const [form, setForm] = useState(null);         // новий лід
    const [busy, setBusy] = useState(false);
    const [picking, setPicking] = useState(null);   // Set — вибираємо кілька вільних
    const [giveTo, setGiveTo] = useState('');
    const [closing, setClosing] = useState(null);   // { reason, comment } — закрити вибрані
    const [limit, setLimit] = useState(60);
    useNewParam(() => setForm(formOf(null, me)), { ready: !loading, allowed: can('leads', 'add') });

    const load = useCallback(async () => {
        try {
            const [rows, people, ev, of] = await Promise.all([allLeads(), loadPeople(), allEvents().catch(() => []), offersBrief().catch(() => null)]);
            setLeads(rows); setEmployees(people); setEvents(ev);
            if (of) setOffers(of);
        } catch (e) { toast(humanError(e), 'error'); } finally { setLoading(false); }
    }, [toast]);
    useEffect(() => { load(); hasLeadDetails().then(setWithDetails); }, [load]);

    // Для «такий телефон уже є» — лише коли додають нового
    const adding = !!form;
    useEffect(() => {
        if (adding && !clients.length) fetchAll(() => supabase.from('clients').select('custom_id, name, phone').order('custom_id')).then(setClients).catch(() => { });
    }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps

    const empName = useCallback((id) => employees.find(e => e.custom_id === Number(id))?.name || null, [employees]);
    const visible = useMemo(() => leads.filter(l => canSeeLead(l, { leadsAll, me })), [leads, leadsAll, me]);
    const versionsOf = useCallback((id) => offers.versions.get(Number(id)) || [], [offers]);
    const callsOf = useMemo(() => {
        const m = new Map();
        events.forEach(e => { if (!m.has(e.lead_id)) m.set(e.lead_id, []); m.get(e.lead_id).push(e); });
        return (id) => m.get(id) || [];
    }, [events]);

    const ctx = useMemo(() => ({ me, today }), [me, today]);
    const byWho = useMemo(() => visible.filter(l => !who || String(l.responsible_emp_id) === who), [visible, who]);
    const counts = useMemo(() => Object.fromEntries([...VIEWS, ...EXTRA].map(x => [x.key, byWho.filter(l => inView(l, x.key, ctx)).length])), [byWho, ctx]);

    // Пошук дивиться всюди — і в давніх, і в архіві
    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        const digits = search.replace(/\D/g, '');
        const list = q
            ? byWho.filter(l => [l.contact_name, l.place, l.request, l.notes].some(v => (v || '').toLowerCase().includes(q)) || (digits.length >= 4 && (l.phone || '').replace(/\D/g, '').includes(digits.slice(-9))))
            : byWho.filter(l => inView(l, view, ctx));
        return sortLeads(list, { today, versionsOf });
    }, [byWho, search, view, ctx, today, versionsOf]);

    const setParam = useCallback((patch) => {
        setParams(p => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n; }, { replace: true });
    }, [setParams]);
    const show = (key) => { setParam({ v: key === 'all' ? null : key, q: null }); setPicking(null); setClosing(null); setLimit(60); };

    // Хто веде заявки — для вибору людини
    const workers = useMemo(() => employees.filter(e => e.custom_id !== me && leads.some(l => l.responsible_emp_id === e.custom_id && isLeadActive(l.status))), [employees, leads, me]);

    const open = (l) => {
        rememberOrder(rows.map(x => x.id), params.toString());
        navigate(`/leads/${l.id}`);
    };
    const putRows = (list) => { const m = new Map(list.map(r => [r.id, r])); setLeads(prev => prev.map(l => m.get(l.id) || l)); };

    const take = async (l) => {
        setBusy(true);
        try {
            const { row, taken } = await takeLead(l.id, me);
            if (!row) { toast('Заявку не знайдено, оновіть сторінку', 'warning'); return; }
            putRows([row]);
            if (taken) { toast('Заявка у вас у роботі'); open(row); }
            else toast(`Цю заявку вже веде ${empName(row.responsible_emp_id) || 'інший менеджер'}`, 'warning');
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };

    /* --- Кілька вільних одразу: віддати людині або закрити --- */
    const canPick = canTake && !search.trim() && ['new', 'old', 'free'].includes(view) && rows.length > 1;
    const togglePick = (id) => setPicking(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const bulk = async (fn, done) => {
        setBusy(true);
        try { const list = await fn(); putRows(list); setPicking(null); setClosing(null); toast(done(list.length)); }
        catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };
    const give = () => {
        const to = leadsAll ? Number(giveTo) : me;
        return bulk(() => giveLeads([...picking], to), n => `${to === me ? 'Взято' : `Передано: ${empName(to)}`} · ${n}`);
    };
    const closePicked = () => {
        if (!closing.reason) { setClosing(c => ({ ...c, error: 'Оберіть причину' })); return undefined; }
        return bulk(() => closeLeads([...picking], closing), n => `Закрито заявок: ${n}`);
    };

    /* --- Новий лід --- */
    const dupes = useMemo(() => {
        const key = phoneKey(form?.phone);
        if (!key) return null;
        const c = clients.find(x => phoneKey(x.phone) === key), l = leads.find(x => phoneKey(x.phone) === key);
        return c || l ? { c, l } : null;
    }, [form?.phone, clients, leads]);
    const saveNew = async () => {
        if (!form.contact_name.trim()) { toast('Вкажіть, хто звернувся', 'error'); return; }
        setBusy(true);
        try {
            const row = await saveLead(null, form, withDetails, employee?.id);
            setLeads(prev => [row, ...prev]); setForm(null); toast('Лід додано'); navigate(`/leads/${row.id}`);
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };

    // Посилання зі сповіщень і «Сьогодні»: /leads?lead=12
    const leadParam = params.get('lead');
    if (leadParam && /^\d+$/.test(leadParam)) return <Navigate to={`/leads/${leadParam}`} replace />;

    const grouped = GROUPED.includes(view) && !search.trim();
    const groupOf = (l) => workGroup(l, { today, versions: versionsOf(l.id) });

    const renderRow = (l) => {
        const versions = versionsOf(l.id), calls = callsOf(l.id);
        const now = leadNow(l, { calls, versions });
        const nx = nextOf(l, groupOf(l), today);
        const last = versions.find(v => v.acceptedAt) || lastVersion(versions);
        const hasOffer = !!last || offers.drafts.has(l.id);
        const free = isLeadActive(l.status) && l.responsible_emp_id == null;
        const owner = empName(l.responsible_emp_id);
        const checked = picking?.has(l.id);
        const act = () => (picking && free ? togglePick(l.id) : open(l));
        const wants = leadWants(l);
        return (
            <li key={l.id} className={checked ? 'bg-indigo-50' : ''}>
                <div role="link" tabIndex={0} onClick={act} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) act(); }}
                    className={`group grid grid-cols-[minmax(0,1fr)_auto] ${COLS} gap-x-4 gap-y-1.5 items-center px-4 sm:px-5 py-3 cursor-pointer transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:-outline-offset-2`}>
                    <div className="order-1 xl:order-none min-w-0 flex items-start gap-3">
                        {picking && free && <span className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 text-[12px] ${checked ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'border-slate-300 bg-white'}`}>{checked && <FaCheck size={11} />}</span>}
                        <span className="min-w-0">
                            <span className="block text-[15.5px] leading-snug font-semibold text-slate-900 break-words group-hover:text-indigo-700 transition-colors">{l.contact_name}</span>
                            {wants && <span className="block text-[13px] leading-snug text-slate-600 break-words"><Dots text={wants} /></span>}
                        </span>
                    </div>
                    <div className={`order-3 xl:order-none ${hasOffer ? '' : 'col-span-2 xl:col-span-1'}`}>
                        {l.phone && (
                            <a href={`tel:${String(l.phone).replace(/[^\d+]/g, '')}`} onClick={e => e.stopPropagation()} aria-label={`Подзвонити: ${l.contact_name}, ${phoneText(l.phone)}`}
                                className="inline-flex items-center gap-2 min-h-[36px] xl:min-h-[28px] text-[14px] xl:text-[13.5px] font-medium text-slate-800 hover:text-indigo-700 hover:underline underline-offset-2 tabular-nums whitespace-nowrap">
                                <FaPhoneAlt size={11} className="text-slate-400" />{phoneText(l.phone)}
                            </a>
                        )}
                    </div>
                    <div className={`order-5 xl:order-none flex flex-wrap xl:flex-col items-center xl:items-start gap-x-2.5 gap-y-1 ${owner ? '' : 'col-span-2 xl:col-span-1'}`}>
                        <PathMini step={leadStep(l, { calls, versions })} lost={l.status === 'lost'} />
                        <span className={`text-[13px] leading-tight ${free && TEXT[now.tone] ? TEXT[now.tone] : 'text-slate-700'}`}>{now.text}</span>
                    </div>
                    <div className={`order-4 xl:order-none text-[14px] leading-tight text-right xl:text-left tabular-nums ${hasOffer ? '' : 'hidden xl:block'}`}>
                        {last ? (showMoney
                            ? <><b className="text-slate-900">{formatMoney(last.total, last.currency)}</b>{versions.length > 1 && <span className="block text-[12px] text-slate-500">варіант {last.no}</span>}</>
                            : <span className="text-[13px] text-slate-600">варіант {last.no}</span>)
                            : hasOffer && <span className="text-[13px] text-slate-600">КП готується</span>}
                    </div>
                    <div className={`order-6 xl:order-none text-right xl:text-left ${owner ? '' : 'hidden xl:block'}`}>{owner && <Person name={owner} />}</div>
                    <div className="order-2 xl:order-none min-w-0 max-w-[150px] self-start xl:self-center text-right xl:text-left" onClick={e => { if (free && canTake && !picking) e.stopPropagation(); }}>
                        {free ? (canTake && !picking && <Btn icon={FaUserCheck} disabled={busy} onClick={() => take(l)}>Взяти</Btn>)
                            : <span className={`text-[13.5px] leading-snug ${TEXT[nx.tone] || 'text-slate-700'}`}>{nx.call && !grouped && <span className="xl:hidden">дзвінок </span>}{nx.text}</span>}
                    </div>
                </div>
            </li>
        );
    };

    const extra = EXTRA.find(x => x.key === view);
    const shown = rows.slice(0, limit);
    const sections = grouped
        ? WORK_GROUPS.map(g => ({ ...g, total: rows.filter(l => groupOf(l) === g.key).length, rows: shown.filter(l => groupOf(l) === g.key) })).filter(g => g.rows.length)
        : [{ key: 'list', label: search.trim() ? 'Знайдено' : extra?.label, total: rows.length, rows: shown }];
    const cols = ['Телефон', 'Де зараз', 'КП', 'Веде', view === 'archive' ? 'Чим закінчилось' : 'Дзвінок'];

    return (
        <Layout>
            <div className="max-w-[1400px] mx-auto p-3 sm:px-7 sm:py-6 space-y-4 text-slate-800">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-[24px] sm:text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em] mr-auto">{tab === 'summary' ? 'Підсумок по лідах' : 'Ліди'}</h1>
                    {tab === 'summary' ? <Btn icon={FaArrowLeft} onClick={() => setParam({ t: null })}>До списку</Btn> : <>
                        <SearchInput value={search} onChange={v => setParam({ q: v || null })} placeholder="Ім'я, телефон, місто…" className="order-last sm:order-none w-full sm:w-64" />
                        <Btn icon={FaChartBar} onClick={() => setParam({ t: 'summary' })}>Підсумок</Btn>
                        {can('leads', 'add') && <Btn variant="accent" icon={FaPlus} onClick={() => setForm(formOf(null, me))}>Новий лід</Btn>}
                    </>}
                </div>

                {tab === 'summary' ? (loading ? <Skeleton rows={6} /> : <LeadSummary leads={visible} events={events} versionsOf={versionsOf} showMoney={showMoney} empName={empName} />) : (
                    <section className={`${T.card} overflow-hidden`}>
                        <div className="flex flex-wrap items-center gap-x-4 px-2 border-b border-slate-200">
                            <div className="grid grid-cols-5 sm:flex w-full sm:w-auto" role="group" aria-label="Кого показати">
                                {VIEWS.map(x => {
                                    const on = view === x.key && !search.trim();
                                    return (
                                        <button key={x.key} type="button" title={x.tip} onClick={() => show(x.key)} aria-pressed={on}
                                            className={`relative flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 min-h-[52px] sm:px-3 text-[13px] sm:text-[14px] font-semibold transition-colors ${on ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>
                                            <span>{x.label}</span>
                                            <span className={`tabular-nums ${on ? 'text-indigo-700' : 'text-slate-500 font-medium'}`}>{loading ? '…' : counts[x.key]}</span>
                                            {on && <span aria-hidden="true" className="absolute inset-x-2 sm:inset-x-3 bottom-0 h-[3px] rounded-t bg-indigo-600" />}
                                        </button>
                                    );
                                })}
                            </div>
                            {((canPick && !picking) || (leadsAll && workers.length > 0)) && (
                                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto px-2 py-2 border-t border-slate-200/80 sm:border-0">
                                    {canPick && !picking && <Btn onClick={() => setPicking(new Set())}>{leadsAll ? 'Розподілити або закрити' : 'Вибрати кілька'}</Btn>}
                                    {leadsAll && workers.length > 0 && (
                                        <select aria-label="Хто веде" className={`${T.select} !w-auto flex-1 sm:flex-none`} value={who} onChange={e => setParam({ who: e.target.value || null })}>
                                            <option value="">Веде: усі</option>
                                            {me != null && <option value={String(me)}>Лише мої</option>}
                                            {workers.map(e => <option key={e.custom_id} value={String(e.custom_id)}>{e.name}</option>)}
                                        </select>
                                    )}
                                </div>
                            )}
                        </div>
                        {canPick && picking && (
                            <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-2">
                                <Btn variant="ghost" onClick={() => setPicking(picking.size === rows.length ? new Set() : new Set(rows.map(l => l.id)))}>{picking.size === rows.length ? 'Зняти всі' : 'Вибрати всі'}</Btn>
                                {leadsAll && (
                                    <select aria-label="Кому віддати" className={`${T.select} !w-auto`} value={giveTo} onChange={e => setGiveTo(e.target.value)}>
                                        <option value="">Кому…</option>
                                        {me != null && <option value={String(me)}>Собі</option>}
                                        {employees.filter(e => ['office', 'super_admin'].includes(e.role) && !e.access_blocked_at && e.custom_id !== me).map(e => <option key={e.custom_id} value={String(e.custom_id)}>{e.name}</option>)}
                                    </select>
                                )}
                                <Btn variant="accent" onClick={give} disabled={busy || !picking.size || (leadsAll && !giveTo)}>{leadsAll ? 'Віддати' : 'Взяти'} {picking.size || ''}</Btn>
                                <Btn onClick={() => setClosing(c => (c ? null : { reason: '', comment: '' }))} disabled={!picking.size} aria-expanded={!!closing}>Закрити з причиною</Btn>
                                <Btn variant="ghost" onClick={() => { setPicking(null); setClosing(null); }}>Скасувати</Btn>
                                {closing && (
                                    <div className="w-full pt-2 pb-1 space-y-3">
                                        <LostReasonPicker reason={closing.reason} comment={closing.comment} error={closing.error} onChange={d => setClosing(d)} />
                                        <Btn variant="danger" onClick={closePicked} disabled={busy || !picking.size}>Закрити заявок: {picking.size}</Btn>
                                    </div>
                                )}
                            </div>
                        )}
                        {loading ? <Skeleton rows={6} /> : !rows.length ? (
                            <EmptyState icon={FaFunnelDollar} title={!leads.length ? 'Заявок ще немає' : search.trim() ? 'Нікого не знайдено' : view === 'call' ? 'Усім подзвонили' : view === 'new' ? 'Нових заявок немає' : 'Тут порожньо'}
                                hint={leads.length ? null : 'Заявки з сайту з\'являться самі. Дзвінки й звернення в месенджер додавайте вручну.'} />
                        ) : <>
                            <div className={`${T.head} hidden xl:grid ${COLS} gap-x-4`}>
                                {['Клієнт', ...cols].map(c => <span key={c}>{c}</span>)}
                            </div>
                            {sections.map((g, i) => {
                                const Icon = GROUP_ICON[g.key];
                                return (
                                    <div key={g.key}>
                                        {g.label && (
                                            <h2 className={`${T.band} ${i ? 'border-t' : ''} flex items-center gap-2 min-h-[42px]`}>
                                                {Icon && <Icon size={13} className="text-indigo-600" />}{g.label}
                                                <span className="font-medium text-slate-500 tabular-nums">{g.total}</span>
                                                {extra && !search.trim() && <IconBtn icon={FaTimes} label="Показати всіх" onClick={() => show('all')} />}
                                            </h2>
                                        )}
                                        <ul className="divide-y divide-slate-200/70">{g.rows.map(renderRow)}</ul>
                                    </div>
                                );
                            })}
                        </>}
                        {rows.length > limit && <div className="p-3 text-center border-t border-slate-200/80"><Btn variant="soft" onClick={() => setLimit(x => x + 60)}>Показати ще {Math.min(60, rows.length - limit)}</Btn></div>}
                    </section>
                )}
            </div>

            <Drawer isOpen={!!form} onClose={() => setForm(null)} title="Новий лід" size="md" onSubmit={() => { if (!busy) saveNew(); }} submitHint="зберегти"
                footer={<>
                    <Btn variant="outline" onClick={() => setForm(null)}>Скасувати</Btn>
                    <Btn variant="accent" onClick={saveNew} disabled={busy}>{busy ? 'Збереження…' : 'Додати'}</Btn>
                </>}>
                {form && (
                    <LeadFields f={form} set={p => setForm(f => ({ ...f, ...p }))} employees={employees} withDetails={withDetails}
                        dupes={dupes && (
                            <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[12.5px] text-amber-900">
                                Такий телефон уже є:
                                {dupes.c && <> клієнт <a className="font-semibold underline" href={`#/clients/${dupes.c.custom_id}`}>{dupes.c.name}</a></>}
                                {dupes.c && dupes.l && ','}
                                {dupes.l && (canSeeLead(dupes.l, { leadsAll, me })
                                    ? <> лід <a className="font-semibold underline" href={`#/leads/${dupes.l.id}`}>{dupes.l.contact_name}</a> ({getLeadStatus(dupes.l.status).label.toLowerCase()})</>
                                    : <> лід, який веде {empName(dupes.l.responsible_emp_id) || 'інший менеджер'}</>)}
                            </div>
                        )} />
                )}
            </Drawer>
        </Layout>
    );
}
