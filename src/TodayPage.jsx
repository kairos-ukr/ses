// =====================================================================
//  K-CORE · «Сьогодні» — робочий стіл офісу
//
//  Відповідає на одне питання: що горить і що мені з цим зробити.
//  Кожен бачить лише своє: свої об'єкти, борги, задачі, етапи. Керівництво
//  (auth.isLead) — усю компанію або одну людину на вибір (?m=…), 24.12.2026.
//   • Зверху короткі числа: активні об'єкти, дебіторка, задачі, без руху.
//   • «Графік» на всю ширину: хто де працює сьогодні чи завтра, звіти.
//   • «Потребує уваги» — кожен рядок має причину, вік і одну дію.
//     У списку всієї компанії мої рядки виділені.
//   • Що саме показувати, кожен вибирає сам («Що показувати»): які
//     нагадування про гроші, поріг «без руху», задачі, ліди. Окремий
//     рядок можна сховати на тиждень, місяць або назавжди. Вибір
//     зберігається в профілі (employees.ui_prefs) — однаково на всіх
//     пристроях.
//  Норми етапів прибрано (02.11.2026): «Сьогодні» не рахує «довше норми».
//  «Без руху» — з кнопкою «Робота йде» (05.11): позначили — об'єкт активний,
//  зникає зі списку; «Вартість не вноситься» — «Немає вартості» не нагадує.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    FaArrowRight, FaBoxes, FaTasks, FaSyncAlt, FaSlidersH, FaEyeSlash, FaEye, FaUndo, FaCheck, FaClock, FaWallet, FaTag,
    FaMoneyBillWave, FaPhone, FaShieldAlt, NavObjects,
} from './ui/icons';

import Layout from './Layout';
import MyStagesCard from './pages/MyStagesCard';
import TodaySchedule from './pages/TodaySchedule';
import CallLink from './ui/CallLink';
import { ReadyStrip } from './pages/planning/ObjectReady';
import { supabase } from './supabaseClient';
import { useAuth } from './AuthProvider';
import { Dots, T, pill, Btn, IconBtn, Chip, Tip, Skeleton, EmptyState, Person, useToast, humanError } from './ui';
import { StatStrip, PageHead } from './ui/page';
import { normalizeGroupKey, getStageGroupLabel, FIRST_AGREED_STAGE } from './domain/stages';
import { isObjectActive, formatMoney, DEFAULT_CURRENCY, canSeeMoney, isOwnObject } from './domain/objects';
import { stageIndex, costOf, paidOf, debtOf, isReceivable, loadActivity, kw, daysSince, confirmActivity } from './domain/pipeline';
import { fetchAll } from './utils/fetchAll';
import { hasPaymentSchedule, hasLeads } from './utils/features';
import { useUiPrefs } from './utils/prefs';

const PRE_DEAL = ['tech_review', 'project', 'proposal'];
const RANK = { crit: 3, warn: 2, info: 1 };
const SEV_TEXT = { crit: 'text-rose-700', warn: 'text-amber-700', info: 'text-indigo-600' };
const KIND_ICON = { moneyDone: FaWallet, moneyNoPay: FaMoneyBillWave, moneyNoCost: FaTag, stale: FaClock, supply: FaShieldAlt, tasks: FaTasks, leads: FaPhone };
const LIST_LIMIT = 12;

/* Що показувати — стандартно все; поріг «без руху» — місяць */
const TODAY_DEFAULTS = {
    show: { moneyDone: true, moneyNoPay: true, moneyNoCost: true, stale: true, tasks: true, leads: true, supply: true },
    staleDays: 30,
    hidden: {},        // ключ рядка → 'YYYY-MM-DD' (до цього дня включно) або 'always'
};
const STALE_OPTIONS = [14, 30, 60];
const MONEY_KINDS = [
    { key: 'moneyDone', label: 'Завершено, не доплачено' },
    { key: 'moneyNoPay', label: 'Монтаж іде, а оплат не було' },
    { key: 'moneyNoCost', label: 'Немає вартості угоди' },
];
const OTHER_KINDS = [
    { key: 'tasks', label: 'Прострочені задачі' },
    { key: 'leads', label: 'Ліди на сьогодні' },
    { key: 'supply', label: 'Забезпечення (електрозахист)' },
];

const todayISO = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const plusDays = (n) => {
    const d = new Date(); d.setDate(d.getDate() + n);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
// Дата без року, якщо цього року; інакше з роком — щоб «03.11» торішнє не плутали з завтрашнім
const fmtShort = (d) => {
    if (!d) return '';
    const x = new Date(d);
    return x.toLocaleDateString('uk-UA', x.getFullYear() === new Date().getFullYear()
        ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: '2-digit' });
};
const objTitle = (o) => o.name || o.client?.company_name || o.client?.name || `Об'єкт #${o.custom_id}`;

const plural = (n, one, few, many) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
};

/** Суми в різних валютах окремо, основна валюта першою: [«$48 200», «₴120 000»] */
const moneyByCurrency = (map) => {
    const parts = Object.entries(map)
        .filter(([, v]) => v > 0)
        .sort(([a], [b]) => (a === DEFAULT_CURRENCY ? -1 : b === DEFAULT_CURRENCY ? 1 : 0))
        .map(([c, v]) => formatMoney(Math.round(v), c));
    return parts.length ? parts : [formatMoney(0)];
};

/** Рядок сховано вручну і строк ще не минув */
const isHidden = (hidden, key) => {
    const v = hidden?.[key];
    return v === 'always' || (!!v && v >= todayISO());
};

/* ---------------------------------------------------------------------
 *  ПРИЧИНИ «ПОТРЕБУЄ УВАГИ»
 *  Кожна причина має вид (kind) — за ним людина вмикає й вимикає її
 *  у «Що показувати».
 * ------------------------------------------------------------------- */

function buildAttention({ objects, activity, alerts, tasks, empName, leads, show, staleDays, canSee = () => true }) {
    const byObj = new Map();
    const add = (o, r) => {
        if (show[r.kind] === false) return;
        if (!byObj.has(o.custom_id)) byObj.set(o.custom_id, { o, reasons: [] });
        byObj.get(o.custom_id).reasons.push(r);
    };
    const objById = new Map(objects.map(o => [o.custom_id, o]));

    objects.forEach(o => {
        const act = activity[o.custom_id];
        const stage = normalizeGroupKey(o.workflow_stage);
        const cur = o.currency || DEFAULT_CURRENCY;
        const idle = act?.idleDays ?? null;

        // Гроші — лише тим, хто бачить фінанси цього об'єкта
        const money = canSee(o);
        if (money && o.status === 'completed' && isReceivable(o)) {
            add(o, {
                kind: 'moneyDone', sev: 'crit', age: idle,
                why: `Об'єкт завершено, борг ${formatMoney(debtOf(o), cur)}`,
                detail: paidOf(o) > 0 ? `сплачено ${formatMoney(paidOf(o), cur)} з ${formatMoney(costOf(o), cur)}` : 'оплат ще не було',
                action: 'open',
            });
        }
        if (!isObjectActive(o.status) || o.status === 'on_hold') return;

        if (money && costOf(o) > 0 && paidOf(o) === 0 && stageIndex(stage) >= stageIndex('installation')) {
            add(o, { kind: 'moneyNoPay', sev: 'warn', age: act?.stageDays ?? null, why: 'Монтаж іде, а оплат не було', detail: `вартість ${formatMoney(costOf(o), cur)}`, action: 'open' });
        }
        // «Вартість не вноситься» (закрита угода, підряд) — не нагадуємо
        if (money && !o.no_cost && costOf(o) <= 0 && stageIndex(stage) >= stageIndex(FIRST_AGREED_STAGE)) {
            add(o, { kind: 'moneyNoCost', sev: 'warn', age: null, why: 'Немає вартості угоди', detail: `етап «${getStageGroupLabel(stage)}»`, action: 'open' });
        }

        // Без руху довше за вибраний поріг
        if (idle != null && idle > staleDays) {
            add(o, {
                kind: 'stale', sev: idle > staleDays * 2 ? 'crit' : 'warn', age: idle,
                why: stage === 'proposal' ? 'КП без руху — чекаємо рішення клієнта' : `Без руху на етапі «${getStageGroupLabel(stage)}»`,
                detail: `остання дія ${fmtShort(act.lastActivityAt)} · на етапі ${act.stageDays} дн`,
                action: PRE_DEAL.includes(stage) && o.client?.phone ? 'call' : 'open',
            });
        }
    });

    // Електрозахист: немає специфікації або бракує позицій
    alerts.forEach(a => {
        const o = objById.get(a.installation_custom_id);
        if (!o || !isObjectActive(o.status)) return;
        const late = a.due_date ? daysSince(a.due_date) : null;
        if (a.kind === 'protection_supply') {
            const d = a.details || {};
            add(o, {
                kind: 'supply', sev: late && late > 0 ? 'warn' : 'info', age: late,
                why: 'Бракує електрозахисту',
                detail: d.positions ? `немає ${d.missing ?? '?'} з ${d.positions} позицій` : 'не всі позиції є',
                action: 'supply',
            });
        } else if (a.kind === 'protection_spec') {
            add(o, { kind: 'supply', sev: 'info', age: late, why: 'Немає специфікації електрозахисту', detail: a.due_date ? `потрібна до ${fmtShort(a.due_date)}` : '', action: 'supply' });
        }
    });

    const rows = [...byObj.values()].map(({ o, reasons }) => {
        const sorted = reasons.slice().sort((a, b) => RANK[b.sev] - RANK[a.sev] || (b.age ?? 0) - (a.age ?? 0));
        return { key: `o-${o.custom_id}`, o, top: sorted[0], more: sorted.slice(1), ownerId: o.responsible_emp_id };
    });

    const today = todayISO();
    if (show.tasks !== false) {
        tasks.filter(t => t.due_date && t.due_date < today).forEach(t => {
            const o = t.installation_id ? objById.get(t.installation_id) : null;
            rows.push({
                key: `t-${t.custom_id}`, o, task: t,
                top: { kind: 'tasks', sev: 'warn', age: daysSince(t.due_date), why: 'Прострочена задача', detail: t.task_text, action: 'tasks' },
                more: [], ownerId: t.assigned_to, ownerName: empName(t.assigned_to),
            });
        });
    }

    // Ліди: сьогодні треба зв'язатись або контакт прострочено
    if (show.leads !== false) {
        const due = leads.filter(l => l.next_action_at && l.next_action_at <= today);
        // Вільні заявки — одним рядком: десятки однакових рядків ховали б решту справ
        const free = due.filter(l => l.responsible_emp_id == null);
        if (free.length) {
            const oldest = Math.max(...free.map(l => daysSince(l.next_action_at) || 0));
            rows.push({
                key: 'l-free', o: null, freeLeads: free.length,
                top: { kind: 'leads', sev: oldest > 0 ? 'crit' : 'warn', age: oldest || null, why: 'Ще ніхто не взяв у роботу', detail: oldest > 0 ? `найстаріша чекає ${oldest} дн` : 'прийшли сьогодні', action: 'freeLeads' },
                more: [], ownerId: null,
            });
        }
        due.filter(l => l.responsible_emp_id != null).forEach(l => {
            const late = daysSince(l.next_action_at);
            rows.push({
                key: `l-${l.id}`, o: null, lead: l,
                top: {
                    kind: 'leads', sev: late > 2 ? 'crit' : 'warn', age: late || null,
                    why: late ? 'Прострочено контакт з лідом' : `Зв'язатись з лідом сьогодні`,
                    detail: [l.request, l.capacity_kw ? `${Number(l.capacity_kw)} кВт` : null].filter(Boolean).join(' · ') || 'новий лід',
                    action: l.phone ? 'callLead' : 'leads',
                },
                more: [], ownerId: l.responsible_emp_id, ownerName: empName(l.responsible_emp_id),
            });
        });
    }

    return rows.sort((a, b) => RANK[b.top.sev] - RANK[a.top.sev] || (b.top.age ?? 0) - (a.top.age ?? 0));
}

/* ---------------------------------------------------------------------
 *  «Що показувати» — на місці, під заголовком
 * ------------------------------------------------------------------- */

const toggleCls = (on) => pill(on);

function PrefsPanel({ prefs, onChange, seeMoney, hiddenCount, onClose }) {
    const setShow = (key) => onChange({ ...prefs, show: { ...prefs.show, [key]: !prefs.show[key] } });
    const staleValue = prefs.show.stale === false ? 'off' : prefs.staleDays;
    const setStale = (v) => onChange(v === 'off'
        ? { ...prefs, show: { ...prefs.show, stale: false } }
        : { ...prefs, staleDays: v, show: { ...prefs.show, stale: true } });

    return (
        <div className={`${T.card} p-4 space-y-3.5`}>
            <div className="flex items-center gap-2">
                <h2 className={`${T.h2} mr-auto`}>Що показувати в «Потребує уваги»</h2>
                <Btn size="sm" variant="soft" onClick={onClose}>Готово</Btn>
            </div>
            {seeMoney && (
                <div className="space-y-1.5">
                    <div className="text-[12.5px] font-semibold text-slate-500">Гроші</div>
                    <div className="flex flex-wrap gap-1.5">
                        {MONEY_KINDS.map(k => (
                            <button key={k.key} type="button" aria-pressed={!!prefs.show[k.key]} onClick={() => setShow(k.key)} className={toggleCls(!!prefs.show[k.key])}>
                                {k.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className="space-y-1.5">
                <div className="text-[12.5px] font-semibold text-slate-500">Без руху довше за</div>
                <div className="flex flex-wrap gap-1.5">
                    {STALE_OPTIONS.map(d => (
                        <button key={d} type="button" aria-pressed={staleValue === d} onClick={() => setStale(d)} className={toggleCls(staleValue === d)}>
                            {d} днів
                        </button>
                    ))}
                    <button type="button" aria-pressed={staleValue === 'off'} onClick={() => setStale('off')} className={toggleCls(staleValue === 'off')}>
                        Не показувати
                    </button>
                </div>
            </div>
            <div className="space-y-1.5">
                <div className="text-[12.5px] font-semibold text-slate-500">Інше</div>
                <div className="flex flex-wrap gap-1.5">
                    {OTHER_KINDS.map(k => (
                        <button key={k.key} type="button" aria-pressed={!!prefs.show[k.key]} onClick={() => setShow(k.key)} className={toggleCls(!!prefs.show[k.key])}>
                            {k.label}
                        </button>
                    ))}
                </div>
            </div>
            {hiddenCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[12.5px] text-slate-500">
                    <FaEyeSlash size={11} /> Сховано вручну: {hiddenCount}
                    <Btn size="sm" variant="soft" icon={FaUndo} onClick={() => onChange({ ...prefs, hidden: {} })}>Показати всі знову</Btn>
                </div>
            )}
        </div>
    );
}

/* ---------------------------------------------------------------------
 *  ЗАДАЧІ — усі відкриті, найближчий строк зверху
 * ------------------------------------------------------------------- */

function TasksCard({ rows, isMe, loading, objects, nameOf }) {
    const navigate = useNavigate();
    const [all, setAll] = useState(false);
    const today = todayISO();
    const title = (id) => { const o = id ? objects.find(x => x.custom_id === id) : null; return o ? objTitle(o) : null; };
    return (
        <div className={T.card}>
            <div className="px-5 min-h-[58px] flex items-center justify-between gap-3">
                <h2 className={T.h2}>{isMe ? 'Мої задачі' : 'Задачі'} {!loading && <span className="ml-1 text-[13px] font-semibold text-slate-500 tabular-nums">{rows.length}</span>}</h2>
                <button type="button" onClick={() => navigate('/tasks?tab=team')} className={T.link}>До списку <FaArrowRight size={11} /></button>
            </div>
            {loading ? <Skeleton rows={2} /> : rows.length === 0 ? (
                <div className="px-5 pb-6 pt-1 text-[13px] text-slate-500">Відкритих задач немає</div>
            ) : (
                <ul className="px-5 pb-2">
                    {(all ? rows : rows.slice(0, 5)).map(t => {
                        const late = !!t.due_date && t.due_date < today;
                        return (
                            <li key={t.custom_id} className="border-t border-slate-200/80">
                                <button type="button" onClick={() => navigate(`/tasks?tab=team&edit=${String(t.custom_id).trim()}`)} className="group w-full text-left py-3 flex items-start gap-3">
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[14px] font-medium leading-snug text-slate-800 break-words line-clamp-3 group-hover:text-indigo-700">{t.task_text}</span>
                                        <span className="block mt-0.5 text-[12.5px] text-slate-500 break-words"><Dots items={[title(t.installation_id), nameOf?.(t.assigned_to)]} /></span>
                                    </span>
                                    {t.due_date && <Chip tone={late ? 'danger' : t.due_date === today ? 'warn' : 'neutral'}>{t.due_date === today ? 'сьогодні' : `до ${fmtShort(t.due_date)}`}</Chip>}
                                </button>
                            </li>
                        );
                    })}
                    {rows.length > 5 && (
                        <li className="border-t border-slate-200/80"><button type="button" onClick={() => setAll(v => !v)} className="w-full py-2.5 text-[13px] font-medium text-indigo-600 hover:underline">{all ? 'Згорнути' : `Усі ${rows.length}`}</button></li>
                    )}
                </ul>
            )}
        </div>
    );
}

/* =====================================================================
 *  СТОРІНКА
 * ===================================================================== */

export default function TodayPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const auth = useAuth();
    const { employee, financeAll, isLead } = auth;
    const myId = employee?.custom_id ?? null;
    // Чия це сторінка: person — custom_id людини; null — уся компанія (лише керівництво)
    const [params, setParams] = useSearchParams();
    const person = isLead ? Number(params.get('m')) || null : myId ?? -1;
    const isMe = person != null && person === myId;
    const pickPerson = (v) => { setShowAll(false); setShowHidden(false); setParams(v ? { m: v } : {}, { replace: true }); };
    // Гроші: усі — лише тим, хто бачить фінанси компанії; іншим — їхні об'єкти
    const canSee = useCallback((o) => canSeeMoney(auth, o), [auth]);
    const seeMoney = !!auth.can?.('money');

    const [prefs, savePrefs] = useUiPrefs('today', TODAY_DEFAULTS);
    const [prefsOpen, setPrefsOpen] = useState(false);

    const [loading, setLoading] = useState(true);
    const [objects, setObjects] = useState([]);
    const [activity, setActivity] = useState({});
    const [alerts, setAlerts] = useState([]);
    const [tasks, setTasks] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [receivables, setReceivables] = useState([]);
    const [leads, setLeads] = useState([]);              // ліди, з якими сьогодні треба зв'язатись
    const [showAll, setShowAll] = useState(false);
    const [showHidden, setShowHidden] = useState(false);
    const [hiding, setHiding] = useState(null);   // ключ рядка, який зараз ховають

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [objs, act, al, tk, em] = await Promise.all([
                fetchAll(() => supabase.from('installations')
                    .select('custom_id, name, status, workflow_stage, capacity_kw, total_cost, paid_amount, currency, no_cost, responsible_emp_id, brigadier_emp_id, created_at, client:clients(name, company_name, phone, populated_place)')
                    .or('is_subcontract.eq.false,is_subcontract.is.null')
                    .in('status', ['planning', 'in_progress', 'on_hold', 'completed'])
                    .order('custom_id')),
                loadActivity(),
                // Через перегляд: вимкнені в «Забезпечення → Автоматика» нагадування сюди не потрапляють
                supabase.from('v_supply_alerts').select('installation_custom_id, kind, due_date, details'),
                supabase.from('microtasks').select('custom_id, due_date, task_text, installation_id, assigned_to').eq('status', 'нове'),
                supabase.from('employees').select('custom_id, name'),
            ]);
            const rec = await hasPaymentSchedule()
                ? await fetchAll(() => supabase.from('v_receivables')
                    .select('installation_custom_id, currency, debt')
                    .order('installation_custom_id'))
                : [];
            setReceivables(rec);
            if (await hasLeads()) {
                const { data: due } = await supabase.from('leads')
                    .select('id, contact_name, phone, place, request, capacity_kw, next_action_at, responsible_emp_id, source')
                    .in('status', ['new', 'contacted', 'measure'])
                    .lte('next_action_at', todayISO());
                setLeads(due || []);
            }
            setObjects(objs);
            setActivity(act);
            setAlerts(al.data || []);
            setTasks(tk.data || []);
            setEmployees(em.data || []);
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => { load(); }, [load]);

    const empById = useMemo(() => new Map(employees.map(e => [e.custom_id, e.name])), [employees]);
    const empName = useCallback((id) => (id != null ? empById.get(Number(id)) || null : null), [empById]);

    const activeAll = useMemo(() => objects.filter(o => isObjectActive(o.status)), [objects]);
    const staleDays = prefs.staleDays || 30;

    /** Об'єкт людини — вона на ньому менеджер або бригадир */
    const active = useMemo(() => (person == null ? activeAll : activeAll.filter(o => isOwnObject(o, person))), [activeAll, person]);
    const myTasks = useMemo(() => (person == null ? tasks : tasks.filter(t => Number(t.assigned_to) === person))
        .slice().sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999'))), [tasks, person]);

    // Для вибору людини: хто веде об'єкти або має доручення
    const people = useMemo(() => {
        if (!isLead) return [];
        const n = new Map();
        activeAll.forEach(o => { if (o.responsible_emp_id != null) n.set(Number(o.responsible_emp_id), (n.get(Number(o.responsible_emp_id)) || 0) + 1); });
        tasks.forEach(t => { if (t.assigned_to != null && !n.has(Number(t.assigned_to))) n.set(Number(t.assigned_to), 0); });
        if (person != null && !n.has(person)) n.set(person, 0);
        return [...n].filter(([id]) => id !== myId && empById.has(id)).map(([id, count]) => ({ id, count, name: empById.get(id) }))
            .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
    }, [isLead, activeAll, tasks, empById, person, myId]);

    /* --- Показники --- */
    const kpi = useMemo(() => {
        const monthAgo = Date.now() - 30 * 86400000;
        const stale = active.filter(o => o.status !== 'on_hold' && (activity[o.custom_id]?.idleDays ?? 0) > staleDays);
        const receivable = objects.filter(o => canSee(o) && isReceivable(o) && (person == null || Number(o.responsible_emp_id) === person));
        const debtSum = {};
        receivable.forEach(o => { const c = o.currency || DEFAULT_CURRENCY; debtSum[c] = (debtSum[c] || 0) + debtOf(o); });
        const today = todayISO();
        return {
            active: active.length,
            fresh: active.filter(o => new Date(o.created_at).getTime() > monthAgo).length,
            stale: stale.length,
            debt: moneyByCurrency(debtSum),
            debtCount: receivable.length,
            tasks: myTasks.length,
            overdue: myTasks.filter(t => t.due_date && t.due_date < today).length,
        };
    }, [active, objects, activity, myTasks, canSee, staleDays, person]);

    /* --- Потребує уваги --- */
    const attentionAll = useMemo(
        () => buildAttention({ objects, activity, alerts, tasks, empName, leads, canSee, show: prefs.show, staleDays }),
        [objects, activity, alerts, tasks, empName, leads, canSee, prefs.show, staleDays]
    );
    const hiddenRows = useMemo(() => attentionAll.filter(r => isHidden(prefs.hidden, r.key)), [attentionAll, prefs.hidden]);
    const attention = useMemo(() => attentionAll.filter(r => !isHidden(prefs.hidden, r.key)), [attentionAll, prefs.hidden]);

    /** Рядок людини: вона менеджер чи бригадир об'єкта, їй доручено задачу, її лід */
    const rowOf = useCallback((r, id) => id != null && (r.task ? Number(r.ownerId) === id : isOwnObject(r.o, id) || (r.ownerId != null && Number(r.ownerId) === id)), []);
    const isMine = useCallback((r) => rowOf(r, myId), [rowOf, myId]);

    // Мої — ще й вільні ліди: поки ніхто не взяв, вони спільні для всіх, хто веде ліди
    const takesLeads = !!auth.can?.('leads', 'edit');
    const inScope = useCallback((r) => person == null || rowOf(r, person) || (isMe && takesLeads && !!r.freeLeads), [person, rowOf, isMe, takesLeads]);
    const shown = useMemo(() => attention.filter(inScope), [attention, inScope]);
    const shownHidden = useMemo(() => hiddenRows.filter(inScope), [hiddenRows, inScope]);
    const list = showHidden ? shownHidden : shown;

    /* --- Сховати / повернути рядок --- */
    const hideRow = (key, until) => {
        const today = todayISO();
        // Прибираємо прострочені позначки, щоб профіль не ріс без кінця
        const hidden = Object.fromEntries(Object.entries(prefs.hidden || {}).filter(([, v]) => v === 'always' || v >= today));
        hidden[key] = until;
        savePrefs({ ...prefs, hidden });
        setHiding(null);
        toast(until === 'always' ? 'Сховано назавжди — повернути можна в «Що показувати»' : `Сховано до ${fmtShort(until)}`, 'info');
    };
    const unhideRow = (key) => {
        const hidden = { ...(prefs.hidden || {}) };
        delete hidden[key];
        savePrefs({ ...prefs, hidden });
        if (shownHidden.length <= 1) setShowHidden(false);
    };

    const dateLine = new Date().toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });

    /* --- «Робота йде»: об'єкт активний — прибрати з «Без руху» --- */
    const canConfirm = !!auth.can?.('objects', 'edit');
    const isStaleRow = (r) => !!r.o && (r.top.kind === 'stale' || r.more.some(m => m.kind === 'stale'));
    const workGoes = async (o) => {
        try {
            await confirmActivity(o.custom_id, auth.employee?.id);
            const now = new Date().toISOString();
            setActivity(a => ({ ...a, [o.custom_id]: { ...(a[o.custom_id] || {}), lastActivityAt: now, idleDays: 0 } }));
            toast(`${objTitle(o)}: робота йде — прибрано з «Без руху»`, 'success');
        } catch (e) {
            toast(humanError(e), 'error');
        }
    };

    /* --- Дія рядка --- */
    const renderAction = (r) => {
        const { action } = r.top;
        if (action === 'callLead') {
            return <CallLink phone={r.lead.phone} who="Заявка" name={r.lead.contact_name} />;
        }
        if (action === 'freeLeads') {
            return <Btn size="sm" variant="accent" icon={FaArrowRight} onClick={(e) => { e.stopPropagation(); navigate('/leads?v=free'); }}>Розібрати</Btn>;
        }
        if (action === 'leads') {
            return <Btn size="sm" icon={FaArrowRight} onClick={(e) => { e.stopPropagation(); navigate('/leads?v=due'); }}>Ліди</Btn>;
        }
        if (action === 'call' && r.o?.client?.phone) {
            return <CallLink phone={r.o.client.phone} who="Клієнт" name={r.o.client.name} />;
        }
        if (action === 'supply') {
            return <Btn size="sm" icon={FaBoxes} onClick={(e) => { e.stopPropagation(); navigate(`/provisioning?obj=${r.o.custom_id}`); }}>Матеріали</Btn>;
        }
        if (action === 'tasks') {
            return <Btn size="sm" icon={FaTasks} onClick={(e) => { e.stopPropagation(); navigate('/tasks?tab=team'); }}>Задачі</Btn>;
        }
        return <Btn size="sm" icon={FaArrowRight} onClick={(e) => { e.stopPropagation(); navigate(`/project/${r.o.custom_id}`); }}>Відкрити</Btn>;
    };

    // Хто об'єктів не веде (комірник, закупівля), тому нулі про об'єкти й борги ні до чого
    const leads0 = person != null && !kpi.active && !kpi.debtCount;
    const stats = [
        !leads0 && { icon: NavObjects, label: isMe ? "Мої об'єкти" : "Активні об'єкти", value: kpi.active, sub: kpi.fresh ? `+${kpi.fresh} за 30 днів` : null, to: isMe ? '/installations?v=mine' : '/installations' },
        seeMoney && !leads0 && (financeAll || person == null || isMe) && {
            icon: FaWallet, label: financeAll && !isMe ? 'Дебіторка' : 'Дебіторка по моїх',
            value: kpi.debt[0],
            sub: [...kpi.debt.slice(1).map(s => `+ ${s}`), `${kpi.debtCount} ${plural(kpi.debtCount, "об'єкт", "об'єкти", "об'єктів")}`].join(' · '),
            to: receivables.length ? `/payments${financeAll && person != null ? `?m=${person}` : ''}` : '/installations?view=table&v=debt',
        },
        { icon: FaTasks, label: isMe ? 'Мої задачі' : 'Відкриті задачі', value: kpi.tasks, sub: kpi.overdue ? `${kpi.overdue} прострочено` : null, subTone: kpi.overdue ? 'danger' : undefined, to: '/tasks?tab=team' },
        prefs.show.stale !== false && !leads0 && { icon: FaClock, label: `Без руху ${staleDays}+\u00a0дн`, value: kpi.stale, to: person == null ? '/installations?view=table&v=stale' : null },
    ].filter(Boolean);

    return (
        <Layout>
            <div className="max-w-[1580px] mx-auto p-3 sm:px-7 sm:py-6 space-y-4 text-slate-800">

                {/* Заголовок */}
                <PageHead title="Сьогодні" note={<>
                    <Dots items={[<span className="inline-block first-letter:uppercase">{dateLine}</span>, !loading && `${shown.length} ${plural(shown.length, 'справа потребує', 'справи потребують', 'справ потребують')} уваги`]} />
                </>}>
                        {isLead && (
                            <select value={person ?? ''} onChange={e => pickPerson(e.target.value)} aria-label="Чия робота" className={`${T.select} !w-auto flex-1 sm:flex-none min-w-[130px] max-w-full`}>
                                <option value="">Уся компанія</option>
                                {myId != null && <option value={myId}>Лише моє</option>}
                                {people.map(p => <option key={p.id} value={p.id}>{p.name}{p.count ? ` · ${p.count}` : ''}</option>)}
                            </select>
                        )}
                        <Btn icon={FaSlidersH} variant={prefsOpen ? 'on' : 'outline'} onClick={() => setPrefsOpen(v => !v)}>Що показувати</Btn>
                        <IconBtn variant="outline" icon={FaSyncAlt} label="Оновити" onClick={load} disabled={loading} className="!w-10 !h-10" />
                </PageHead>

                {prefsOpen && (
                    <PrefsPanel prefs={prefs} onChange={savePrefs} seeMoney={seeMoney}
                        hiddenCount={Object.keys(prefs.hidden || {}).filter(k => isHidden(prefs.hidden, k)).length}
                        onClose={() => setPrefsOpen(false)} />
                )}

                {/* Короткі числа */}
                <StatStrip items={stats} loading={loading} />

                {/* Графік: хто де працює */}
                <TodaySchedule />

                {/* Завдання менеджера: довести свої об'єкти до «можна їхати» */}
                {auth.can?.('objects') && <ReadyStrip empId={person ?? 'all'} />}

                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.85fr)_minmax(320px,1fr)] gap-4 items-start">

                    {/* Потребує уваги */}
                    <div className={T.card}>
                        <div className="px-5 min-h-[58px] flex flex-wrap items-center gap-2">
                            <h2 className={T.h2}>{showHidden ? 'Сховані вручну' : 'Потребує уваги'}</h2>
                            {!loading && <span className="text-[13px] font-semibold text-slate-500 tabular-nums">{list.length}</span>}
                        </div>

                        {loading ? <Skeleton rows={6} /> : list.length === 0 ? (
                            <EmptyState title="Нічого не горить" hint={isMe ? 'У вашій роботі все рухається.' : 'Усе рухається.'} />
                        ) : (
                            <ul>
                                {(showAll || showHidden ? list : list.slice(0, LIST_LIMIT)).map(r => {
                                    const owner = r.ownerName || empName(r.ownerId);
                                    const tone = r.top.sev === 'crit' ? 'danger' : r.top.sev === 'warn' ? 'warn' : 'neutral';
                                    const clickable = !!r.o || !!r.lead || !!r.freeLeads;
                                    const my = person == null && isMine(r);      // виділяємо лише серед чужих
                                    const Icon = KIND_ICON[r.top.kind] || FaClock;
                                    return (
                                        <li key={r.key} className={`relative mx-5 border-t border-slate-200/80 ${showHidden ? 'opacity-70' : ''}`}>
                                            <div
                                                onClick={() => (r.o ? navigate(`/project/${r.o.custom_id}`) : r.lead ? navigate(`/leads?lead=${r.lead.id}`) : r.freeLeads ? navigate('/leads?v=free') : null)}
                                                className={`group py-3.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-x-4 ${clickable ? 'cursor-pointer' : ''}`}>
                                                <div className={`flex items-start gap-3 min-w-0 sm:w-[30%] flex-shrink-0 ${showHidden ? '' : 'pr-9 sm:pr-0'}`}>
                                                    <span className={`mt-0.5 w-7 h-7 flex items-center justify-center flex-shrink-0 ${SEV_TEXT[r.top.sev]}`}><Icon size={15} /></span>
                                                    <div className="min-w-0">
                                                        {r.o ? <>
                                                            <div className={`text-[14px] font-semibold leading-snug text-slate-800 break-words ${clickable ? 'group-hover:text-indigo-700' : ''}`}>{objTitle(r.o)}</div>
                                                            <div className="mt-0.5 text-[12.5px] text-slate-500 break-words">
                                                                <Dots items={[`СЕС-${r.o.custom_id}`, kw(r.o.capacity_kw), r.o.client?.populated_place]} />
                                                            </div>
                                                        </> : r.lead ? <>
                                                            <div className="text-[14px] font-semibold leading-snug text-slate-800 break-words group-hover:text-indigo-700">{r.lead.contact_name}</div>
                                                            <div className="mt-0.5 text-[12.5px] text-slate-500 break-words"><Dots items={['Лід', r.lead.phone, r.lead.place]} /></div>
                                                        </> : r.freeLeads ? (
                                                            <div className="text-[14px] font-semibold text-slate-800 group-hover:text-indigo-700">{r.freeLeads} {plural(r.freeLeads, 'вільна заявка', 'вільні заявки', 'вільних заявок')}</div>
                                                        ) : (
                                                            <div className="text-[14px] font-semibold text-slate-800">Задача #{r.task?.custom_id}</div>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="min-w-0 flex-1 sm:basis-[230px] pl-10 sm:pl-0">
                                                    <div className="text-[13.5px] font-medium text-slate-800 flex items-center gap-1.5 flex-wrap">
                                                        {r.top.why}
                                                        {my && <Chip tone="accent">мій</Chip>}
                                                        {r.more.length > 0 && (
                                                            <Tip text={r.more.map(m => m.why).join(' · ')}>
                                                                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 rounded px-1.5">+{r.more.length}</span>
                                                            </Tip>
                                                        )}
                                                    </div>
                                                    {r.top.detail && <div className="mt-0.5 text-[12.5px] text-slate-500 break-words"><Dots text={r.top.detail} /></div>}
                                                </div>
                                                <div className="flex items-center gap-2 pl-10 sm:pl-0 sm:ml-auto flex-wrap" onClick={e => e.stopPropagation()}>
                                                    <span className="w-full sm:w-auto inline-flex items-center gap-3 empty:hidden">
                                                    {r.top.age != null && <span className={`text-[12.5px] font-medium tabular-nums whitespace-nowrap ${tone === 'neutral' ? 'text-slate-500' : SEV_TEXT[r.top.sev]}`}>{r.top.age} дн</span>}
                                                    {owner && person == null && !my && <Person name={owner} />}
                                                    </span>
                                                    {showHidden ? (
                                                        <Btn size="sm" variant="soft" icon={FaEye} onClick={() => unhideRow(r.key)}>Показувати</Btn>
                                                    ) : <>
                                                        {canConfirm && isStaleRow(r) && (
                                                            <Btn size="sm" variant="softOk" icon={FaCheck} onClick={() => workGoes(r.o)}>Робота йде</Btn>
                                                        )}
                                                        {renderAction(r)}
                                                        <IconBtn icon={FaEyeSlash} label="Сховати з «Сьогодні»" variant={hiding === r.key ? 'soft' : 'ghost'} className="absolute top-2.5 -right-2 sm:static"
                                                            onClick={() => setHiding(h => (h === r.key ? null : r.key))} />
                                                    </>}
                                                </div>
                                            </div>
                                            {hiding === r.key && (
                                                <div className="pb-3.5 -mt-1 flex flex-wrap items-center gap-1.5 pl-10">
                                                    <span className="text-[12.5px] font-semibold text-slate-500 mr-1">Сховати</span>
                                                    <Btn size="sm" variant="outline" onClick={() => hideRow(r.key, plusDays(7))}>на тиждень</Btn>
                                                    <Btn size="sm" variant="outline" onClick={() => hideRow(r.key, plusDays(30))}>на місяць</Btn>
                                                    <Btn size="sm" variant="outline" onClick={() => hideRow(r.key, 'always')}>назавжди</Btn>
                                                    <Btn size="sm" variant="ghost" onClick={() => setHiding(null)}>Скасувати</Btn>
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        {!loading && (list.length > LIST_LIMIT || shownHidden.length > 0 || showHidden) && (
                            <div className="mx-5 py-3 border-t border-slate-200/80 flex flex-wrap items-center justify-center gap-2">
                                {!showHidden && list.length > LIST_LIMIT && (
                                    <Btn variant="soft" onClick={() => setShowAll(v => !v)}>
                                        {showAll ? 'Згорнути' : `Показати всі ${list.length}`}
                                    </Btn>
                                )}
                                {(shownHidden.length > 0 || showHidden) && (
                                    <Btn variant="ghost" icon={showHidden ? FaUndo : FaEyeSlash} onClick={() => setShowHidden(v => !v)}>
                                        {showHidden ? 'Назад до списку' : `Сховані вручну · ${shownHidden.length}`}
                                    </Btn>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Задачі й етапи людини (для всієї компанії — усі відкриті задачі) */}
                    <div className="space-y-4">
                        <TasksCard rows={myTasks} isMe={isMe} loading={loading} objects={objects} nameOf={person == null ? empName : null} />
                        {person != null && <MyStagesCard empId={person} />}
                    </div>
                </div>
            </div>
        </Layout>
    );
}
