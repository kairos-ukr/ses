// =====================================================================
//  K-CORE · «Задачі та етапи» → «Мої справи»
//
//  Усе, що чекає на мене, на одному екрані:
//   • справи за днями — мої нагадування (бачу я й ті, кому показав; у
//     вибраний час нагадує бот) і доручення мені;
//   • кроки об'єктів, де я відповідаю, — закриваються тут же;
//   • збоку — угоди без руху, вільні доручення, зроблене сьогодні.
//  Одне поле вгорі: справа собі або доручення комусь.
//  Усе оновлюється наживо.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    FaPlus, FaBell, FaUserFriends, FaTrash, FaCheck, FaChevronDown, FaHardHat, FaTimes, FaUndo, FaPen, FaUserTie,
} from '../ui/icons';
import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { Dots, T, Btn, Chip, Picker, Segmented, Skeleton, Linkify, useToast, useIsTouch, humanError } from '../ui';
import { fetchAll } from '../utils/fetchAll';
import { loadOpenSteps } from '../utils/stepsData';
import DealReviewCard from './DealReviewCard';
import StepList from './tasks/StepList';
import { objectOptionsOf } from './tasks/taskParts';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const TASK_ACTIVE = ['нове', 'в процесі'];

const dayLabel = (s) => {
    if (!s) return '';
    const today = ymd(new Date());
    if (s === today) return 'сьогодні';
    if (s === ymd(addDays(new Date(), 1))) return 'завтра';
    if (s === ymd(addDays(new Date(), -1))) return 'вчора';
    return new Date(`${s}T12:00:00`).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' });
};
const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) : '');

/** Дата + час (локальні) → ISO; без часу — null */
const toRemindAt = (date, time) => (date && time ? new Date(`${date}T${time}:00`).toISOString() : null);

/** Поле вводу підлаштовує висоту під текст */
const growArea = (el) => { if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };

export default function PlannerView({ onOpenTask }) {
    const { employee: me, user, can } = useAuth();
    const isOffice = can('objects');   // «Мої угоди на перегляд» — тим, кому відкриті об'єкти
    const toast = useToast();
    const isTouch = useIsTouch();   // на телефоні Enter — новий рядок, додає кнопка
    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState([]);       // мої + поділені зі мною, невиконані
    const [doneToday, setDoneToday] = useState([]);
    const [myTasks, setMyTasks] = useState([]);   // доручення мені
    const [freeTasks, setFreeTasks] = useState([]); // без виконавця
    const [people, setPeople] = useState([]);
    const [editing, setEditing] = useState(null); // id нагадування, яке редагують на місці

    // Швидке додавання
    const [text, setText] = useState('');
    const [date, setDate] = useState(() => ymd(new Date()));
    const [time, setTime] = useState('');
    const [share, setShare] = useState([]);
    const [showShare, setShowShare] = useState(false);
    const [mode, setMode] = useState('me');       // собі або доручити
    const [toWhom, setToWhom] = useState('');
    const [objectId, setObjectId] = useState('');
    const [objects, setObjects] = useState([]);
    const [adding, setAdding] = useState(false);
    const inputRef = useRef(null);

    // Кроки об'єктів, де я відповідаю
    const [steps, setSteps] = useState(null);
    const [showPassed, setShowPassed] = useState(false);
    const loadSteps = useCallback(async () => {
        if (!me?.custom_id) { setSteps([]); return; }
        try { setSteps(await loadOpenSteps(me.custom_id)); } catch (e) { toast(humanError(e), 'error'); setSteps(x => x || []); }
    }, [me?.custom_id, toast]);
    useEffect(() => { loadSteps(); }, [loadSteps]);
    useEffect(() => {
        if (mode !== 'other' || objects.length) return;
        fetchAll(() => supabase.from('installations').select('id, custom_id, name, status, client:clients(name, populated_place)').order('custom_id', { ascending: false }))
            .then(setObjects).catch(() => { /* об'єкт не обов'язковий */ });
    }, [mode, objects.length]);

    const load = useCallback(async () => {
        if (!me?.id) { setLoading(false); return; }
        try {
            const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
            const [mine, done, assigned, free, emps] = await Promise.all([
                // Нотатки з «Нотатника» (is_note) тут не показуємо — лише справи дня
                supabase.from('personal_reminders').select('*').eq('is_note', false)
                    .or(`owner_id.eq.${me.id},shared_with.cs.{${me.id}}`).is('done_at', null)
                    .order('plan_date', { ascending: true, nullsFirst: false }).order('remind_at', { ascending: true }),
                supabase.from('personal_reminders').select('*').eq('is_note', false)
                    .or(`owner_id.eq.${me.id},shared_with.cs.{${me.id}}`).gte('done_at', startToday.toISOString())
                    .order('done_at', { ascending: false }).limit(30),
                me.custom_id
                    ? supabase.from('microtasks').select('custom_id, task_text, due_date, status, installation_id, creator_email, installations(name, custom_id)')
                        .eq('assigned_to', me.custom_id).in('status', TASK_ACTIVE)
                    : Promise.resolve({ data: [] }),
                supabase.from('microtasks').select('custom_id, task_text, due_date, status, installation_id, creator_email, installations(name, custom_id)')
                    .is('assigned_to', null).in('status', TASK_ACTIVE).order('created_at', { ascending: false }).limit(30),
                supabase.from('employees').select('id, custom_id, name, email, hidden_from_list, access_blocked_at').order('name'),
            ]);
            const err = mine.error || done.error || assigned.error || free.error;
            if (err) throw err;
            setItems(mine.data || []);
            setDoneToday(done.data || []);
            setMyTasks(assigned.data || []);
            setFreeTasks(free.data || []);
            setPeople((emps.data || []).filter(e => !e.hidden_from_list && !e.access_blocked_at));
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setLoading(false);
        }
    }, [me?.id, me?.custom_id, toast]);

    useEffect(() => { load(); }, [load]);

    // Наживо: поділились нагадуванням, хтось узяв вільну задачу
    const loadRef = useRef(load);
    useEffect(() => { loadRef.current = load; }, [load]);
    const stepsRef = useRef(loadSteps);
    useEffect(() => { stepsRef.current = loadSteps; }, [loadSteps]);
    useEffect(() => {
        let t, ts;
        const bump = () => { clearTimeout(t); t = setTimeout(() => loadRef.current(), 400); };
        const bumpSteps = () => { clearTimeout(ts); ts = setTimeout(() => stepsRef.current(), 700); };
        const ch = supabase.channel('kcore-planner')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'personal_reminders' }, bump)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'microtasks' }, bump)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'workflow_events' }, bumpSteps)
            .subscribe();
        return () => { clearTimeout(t); clearTimeout(ts); supabase.removeChannel(ch); };
    }, []);

    // Щохвилини перемальовуємо — щоб «час!» з'являвся вчасно
    const [, setTick] = useState(0);
    useEffect(() => { const i = setInterval(() => setTick(x => x + 1), 60 * 1000); return () => clearInterval(i); }, []);

    const nameOf = useCallback((id) => people.find(p => p.id === id)?.name || 'колега', [people]);
    const creatorName = useCallback((email) => people.find(p => p.email && email && p.email.toLowerCase() === email.toLowerCase())?.name, [people]);

    /* --- Дії з нагадуваннями --- */
    const add = async (e) => {
        e?.preventDefault();
        const t = text.trim();
        if (!t || adding) return;
        const other = mode === 'other';
        if (!other && !me?.id) return;
        setAdding(true);
        const { error } = other
            ? await supabase.from('microtasks').insert({ task_text: t, due_date: date || null, assigned_to: toWhom || null, installation_id: objectId || null, status: 'нове', creator_email: user?.email })
            : await supabase.from('personal_reminders').insert({ owner_id: me.id, text: t, plan_date: date || null, remind_at: toRemindAt(date, time), shared_with: share });
        setAdding(false);
        if (error) { toast(humanError(error), 'error'); return; }
        if (other) toast(toWhom ? `Доручено: ${people.find(p => p.custom_id === toWhom)?.name || 'колезі'}` : 'Доручення додано, його може взяти будь-хто');
        setText(''); setTime(''); setShare([]); setShowShare(false); setObjectId('');
        if (inputRef.current) { inputRef.current.style.height = ''; inputRef.current.focus(); }
        load();
    };

    const patch = async (id, p) => {
        setItems(prev => prev.map(x => (x.id === id ? { ...x, ...p } : x)));
        const { error } = await supabase.from('personal_reminders').update(p).eq('id', id);
        if (error) toast(humanError(error), 'error');
        load();
    };
    const complete = (r) => patch(r.id, { done_at: new Date().toISOString() });
    const reopen = (r) => patch(r.id, { done_at: null });
    const remove = async (r) => {
        setItems(prev => prev.filter(x => x.id !== r.id));
        const { error } = await supabase.from('personal_reminders').delete().eq('id', r.id);
        if (error) { toast(humanError(error), 'error'); load(); }
    };

    /* --- Доручення --- */
    const takeTask = async (task) => {
        if (!me?.custom_id) return;
        const { error } = await supabase.from('microtasks').update({ assigned_to: me.custom_id, status: 'в процесі' }).eq('custom_id', task.custom_id);
        if (error) { toast(humanError(error), 'error'); return; }
        toast('Доручення тепер на вас');
        load();
    };
    const finishTask = async (task) => {
        const { error } = await supabase.from('microtasks').update({ status: 'виконано', data_complete: new Date().toISOString() }).eq('custom_id', task.custom_id);
        if (error) { toast(humanError(error), 'error'); return; }
        load();
    };

    /* --- Розкладка по днях --- */
    const groups = useMemo(() => {
        const today = ymd(new Date());
        const tomorrow = ymd(addDays(new Date(), 1));
        const g = { overdue: [], today: [], tomorrow: [], later: [], nodate: [] };
        const place = (key, entry) => g[key].push(entry);
        const bucket = (day) => (!day ? 'nodate' : day < today ? 'overdue' : day === today ? 'today' : day === tomorrow ? 'tomorrow' : 'later');
        items.forEach(r => place(bucket(r.plan_date || (r.remind_at ? ymd(new Date(r.remind_at)) : null)), { kind: 'rem', r }));
        myTasks.forEach(t => place(bucket(t.due_date), { kind: 'task', t }));
        // У дні — спочатку ті, що з часом, за часом
        Object.values(g).forEach(list => list.sort((a, b) => {
            const ta = a.kind === 'rem' && a.r.remind_at ? new Date(a.r.remind_at).getTime() : Infinity;
            const tb = b.kind === 'rem' && b.r.remind_at ? new Date(b.r.remind_at).getTime() : Infinity;
            return ta - tb;
        }));
        return g;
    }, [items, myTasks]);

    const SECTIONS = [
        { key: 'overdue', label: 'Прострочено', tone: 'text-rose-700' },
        { key: 'today', label: 'Сьогодні', tone: 'text-slate-900' },
        { key: 'tomorrow', label: 'Завтра', tone: 'text-slate-900' },
        { key: 'later', label: 'Далі', tone: 'text-slate-900' },
        { key: 'nodate', label: 'Без дати', tone: 'text-slate-500' },
    ];

    const quickDates = [
        { v: ymd(new Date()), l: 'Сьогодні' },
        { v: ymd(addDays(new Date(), 1)), l: 'Завтра' },
        { v: '', l: 'Без дати' },
    ];

    if (loading) return <div className={T.card}><Skeleton rows={8} /></div>;

    const nowSteps = (steps || []).filter(x => !x.passed);
    const passedSteps = (steps || []).filter(x => x.passed);
    const stepPeople = people.map(p => ({ id: p.custom_id, label: p.name }));
    const afterStep = () => loadSteps();
    const pill = (on) => `min-h-[36px] px-3 rounded-lg border text-[13px] font-semibold transition-colors ${on ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'}`;
    const small = 'h-9 px-2 rounded-lg border border-slate-300 text-[13px] text-slate-700 bg-white';

    return (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
            <div className="space-y-4 min-w-0">
                <form onSubmit={add} className={`${T.card} p-3 sm:p-4 space-y-3`}>
                    {/* Поле росте разом з текстом; Enter — додати, Shift+Enter — новий рядок */}
                    <textarea ref={inputRef} value={text} rows={1} aria-label="Нова справа"
                        onChange={e => { setText(e.target.value); growArea(e.target); }}
                        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !isTouch && !e.nativeEvent.isComposing) add(e); }}
                        placeholder={mode === 'other' ? 'Що доручити?' : 'Що треба зробити?'}
                        className={`${T.input} h-auto min-h-[44px] max-h-[320px] py-2.5 resize-none text-[14px] leading-relaxed`} />
                    {mode === 'other' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <Picker options={stepPeople} value={toWhom} onChange={setToWhom} placeholder="Кому" searchPlaceholder="Пошук людини…" icon={FaUserTie} />
                            <Picker options={objectOptionsOf(objects)} value={objectId} onChange={setObjectId} placeholder="Об'єкт, якщо треба" searchPlaceholder="Номер, назва, місто…" icon={FaHardHat} />
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                        {can('tasks', 'add') && <Segmented value={mode} onChange={setMode} options={[{ value: 'me', label: 'Собі' }, { value: 'other', label: 'Доручити' }]} />}
                        {quickDates.map(q => <button key={q.l} type="button" aria-pressed={date === q.v} onClick={() => setDate(q.v)} className={pill(date === q.v)}>{q.l}</button>)}
                        <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Інший день" className={small} />
                        {mode === 'me' && <>
                            <label className="inline-flex items-center gap-1.5 text-[13px] text-slate-700">
                                <FaBell size={11} className={time ? 'text-amber-500' : 'text-slate-400'} /> <span>нагадати о</span>
                                <input type="time" value={time} onChange={e => setTime(e.target.value)} disabled={!date} className={`${small} disabled:opacity-40`} />
                            </label>
                            <Btn size="sm" variant={share.length ? 'soft' : 'ghost'} icon={FaUserFriends} onClick={() => setShowShare(v => !v)} aria-expanded={showShare}>{share.length ? `Бачать ще: ${share.length}` : 'Показати комусь'}</Btn>
                        </>}
                        <Btn type="submit" variant="accent" icon={FaPlus} disabled={!text.trim() || adding} className="ml-auto">{mode === 'other' ? 'Доручити' : 'Додати'}</Btn>
                    </div>
                    {mode === 'me' && showShare && <SharePicker people={people.filter(p => p.id !== me?.id)} value={share} onChange={setShare} />}
                </form>

                {/* Справи за днями: одна картка, дні — підзаголовками */}
                <section className={`${T.card} overflow-hidden`}>
                    {SECTIONS.map(s => {
                        const list = groups[s.key];
                        if (!list.length && s.key !== 'today') return null;
                        return (
                            <div key={s.key} className="border-b border-slate-200/80 last:border-0">
                                <h2 className={`px-4 sm:px-5 pt-3.5 pb-1 text-[14px] font-bold ${s.tone}`}>{s.label} {list.length > 0 && <span className="font-semibold text-slate-500 tabular-nums">{list.length}</span>}</h2>
                                {list.length === 0 ? <p className="px-4 sm:px-5 pb-4 text-[13.5px] text-slate-600">Нічого не заплановано</p> : (
                                    <ul className="divide-y divide-slate-200/70">
                                        {list.map(entry => (entry.kind === 'rem' ? (
                                            <ReminderRow key={`r${entry.r.id}`} r={entry.r} me={me} nameOf={nameOf}
                                                editing={editing === entry.r.id} onEdit={() => setEditing(entry.r.id)} onCloseEdit={() => setEditing(null)}
                                                people={people} onComplete={complete} onRemove={remove} onPatch={patch} />
                                        ) : (
                                            <li key={`t${entry.t.custom_id}`} className="px-4 sm:px-5 py-2.5 flex items-start gap-3">
                                                <DoneButton onClick={() => finishTask(entry.t)} />
                                                <div role="button" tabIndex={0} onClick={() => onOpenTask?.(entry.t)}
                                                    onKeyDown={e => { if (e.key === 'Enter') onOpenTask?.(entry.t); }}
                                                    className="min-w-0 flex-1 text-left cursor-pointer">
                                                    <div className="text-[14.5px] font-semibold text-slate-900 leading-snug break-words whitespace-pre-wrap"><Linkify>{entry.t.task_text}</Linkify></div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
                                                        <Chip tone="accent">{creatorName(entry.t.creator_email) ? `доручення від ${creatorName(entry.t.creator_email)}` : 'доручення'}</Chip>
                                                        {entry.t.due_date && s.key !== 'today' && <span>до {dayLabel(entry.t.due_date)}</span>}
                                                        {entry.t.installations && <span className="break-words">{entry.t.installations.name}</span>}
                                                    </div>
                                                </div>
                                            </li>
                                        )))}
                                    </ul>
                                )}
                            </div>
                        );
                    })}
                </section>

                {/* Кроки об'єктів */}
                <section className={`${T.card} overflow-hidden`}>
                    <h2 className="px-4 sm:px-5 pt-3.5 pb-1 text-[16px] font-bold tracking-[-0.015em] text-slate-900">Кроки об'єктів, де ви відповідаєте {nowSteps.length > 0 && <span className="font-semibold text-slate-500 tabular-nums">{nowSteps.length}</span>}</h2>
                    {steps === null ? <Skeleton rows={3} /> : nowSteps.length === 0 ? <p className="px-4 sm:px-5 pb-4 text-[13.5px] text-slate-600">Відкритих кроків немає</p>
                        : <StepList steps={nowSteps} people={stepPeople} onDone={afterStep} />}
                    {passedSteps.length > 0 && (
                        <>
                            <button type="button" onClick={() => setShowPassed(v => !v)} aria-expanded={showPassed}
                                className="w-full min-h-[44px] px-4 sm:px-5 border-t border-slate-200/80 flex items-center justify-between gap-3 text-left text-[13px] font-semibold text-slate-600 hover:bg-slate-50">
                                <span>Об'єкт пішов далі, а крок не відмічено · {passedSteps.length}</span>
                                <FaChevronDown size={10} className={`text-slate-400 transition-transform ${showPassed ? 'rotate-180' : ''}`} />
                            </button>
                            {showPassed && <StepList steps={passedSteps} people={stepPeople} onDone={afterStep} />}
                        </>
                    )}
                </section>
            </div>

            {/* Збоку: угоди без руху, вільні доручення, зроблене сьогодні */}
            <aside className="space-y-4">
                {isOffice && <DealReviewCard />}
                {freeTasks.length > 0 && (
                    <section className={`${T.card} overflow-hidden`}>
                        <h2 className="px-4 pt-3.5 pb-1 text-[16px] font-bold tracking-[-0.015em] text-slate-900">Можна взяти собі <span className="font-semibold text-slate-500 tabular-nums">{freeTasks.length}</span></h2>
                        <ul className="divide-y divide-slate-200/70">
                            {freeTasks.map(t => (
                                <li key={t.custom_id} className="px-4 py-2.5">
                                    <div className="text-[13.5px] font-semibold text-slate-900 leading-snug break-words whitespace-pre-wrap"><Linkify>{t.task_text}</Linkify></div>
                                    <div className="mt-1 flex items-center gap-2">
                                        <span className="text-[12.5px] text-slate-600 flex-1 min-w-0 break-words">
                                            <Dots items={[creatorName(t.creator_email) && `від ${creatorName(t.creator_email)}`, t.due_date && `до ${dayLabel(t.due_date)}`, t.installations?.name]} />
                                        </span>
                                        {me?.custom_id && <Btn size="sm" onClick={() => takeTask(t)}>Взяти</Btn>}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {doneToday.length > 0 && (
                    <section className={`${T.card} overflow-hidden`}>
                        <h2 className="px-4 pt-3.5 pb-1 text-[16px] font-bold tracking-[-0.015em] text-slate-900">Зроблено сьогодні <span className="font-semibold text-slate-500 tabular-nums">{doneToday.length}</span></h2>
                        <ul className="divide-y divide-slate-200/70">
                            {doneToday.map(r => (
                                <li key={r.id} className="px-4 py-2 flex items-center gap-2">
                                    <span className="text-[13.5px] text-slate-600 flex-1 min-w-0 break-words"><Linkify>{r.text}</Linkify></span>
                                    {r.owner_id === me?.id && (
                                        <button type="button" onClick={() => reopen(r)} aria-label="Повернути" title="Повернути"
                                            className="w-9 h-9 rounded-md flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-50"><FaUndo size={11} /></button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </aside>
        </div>
    );
}

/** Кружечок «виконано»: сам невеликий, а влучити легко й пальцем */
const DoneButton = ({ onClick }) => (
    <button type="button" onClick={onClick} aria-label="Виконано" title="Виконано" className="group -m-2 p-2 flex-shrink-0">
        <span className="w-7 h-7 rounded-full border-2 border-slate-300 group-hover:border-emerald-500 group-hover:bg-emerald-50 flex items-center justify-center">
            <FaCheck size={10} className="text-emerald-600 opacity-0 group-hover:opacity-100" />
        </span>
    </button>
);

/* ---------------------------------------------------------------------
 *  Рядок нагадування; редагування — тут же, без окремого вікна
 * ------------------------------------------------------------------- */

function ReminderRow({ r, me, nameOf, editing, onEdit, onCloseEdit, people, onComplete, onRemove, onPatch }) {
    const mine = r.owner_id === me?.id;
    const due = r.remind_at && new Date(r.remind_at) <= new Date();
    const [draft, setDraft] = useState(null);

    useEffect(() => {
        if (editing) {
            const at = r.remind_at ? new Date(r.remind_at) : null;
            setDraft({ text: r.text, note: r.note || '', date: r.plan_date || (at ? ymd(at) : ''), time: at ? `${pad(at.getHours())}:${pad(at.getMinutes())}` : '', share: r.shared_with || [] });
        }
    }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = () => {
        if (!draft.text.trim()) return;
        onPatch(r.id, { text: draft.text.trim(), note: draft.note.trim() || null, plan_date: draft.date || null, remind_at: toRemindAt(draft.date, draft.time), shared_with: draft.share });
        onCloseEdit();
    };

    return (
        <li className={`px-4 sm:px-5 py-2.5 ${due ? 'bg-amber-50/60' : ''}`}>
            <div className="flex items-start gap-3">
                <DoneButton onClick={() => onComplete(r)} />
                <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-semibold text-slate-900 leading-snug break-words whitespace-pre-wrap"><Linkify>{r.text}</Linkify></div>
                    {r.note && <div className="text-[12.5px] text-slate-500 whitespace-pre-wrap break-words"><Linkify>{r.note}</Linkify></div>}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px]">
                        {r.remind_at && (
                            <span className={`inline-flex items-center gap-1 h-5 px-1.5 rounded font-semibold ${due ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                                <FaBell size={10} className="flex-shrink-0" /> {due ? 'час! ' : ''}{timeOf(r.remind_at)}{r.plan_date && r.plan_date !== ymd(new Date()) ? `, ${dayLabel(r.plan_date).toLowerCase()}` : ''}
                            </span>
                        )}
                        {!mine && <span className="inline-flex items-center gap-1 h-5 px-1.5 rounded bg-sky-50 text-sky-800 font-semibold"><FaUserFriends size={9} /> від {nameOf(r.owner_id)}</span>}
                        {mine && (r.shared_with || []).length > 0 && (
                            <span className="inline-flex items-center gap-1 text-sky-700"><FaUserFriends size={9} /> бачать: {(r.shared_with || []).map(nameOf).join(', ')}</span>
                        )}
                    </div>
                </div>
                {mine && !editing && (
                    <span className="flex items-center flex-shrink-0">
                        <button type="button" onClick={onEdit} aria-label="Змінити" className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-slate-50"><FaPen size={10} /></button>
                        <button type="button" onClick={() => onRemove(r)} aria-label="Видалити" className="w-8 h-8 rounded-md flex items-center justify-center text-slate-300 hover:text-rose-600 hover:bg-rose-50"><FaTrash size={10} /></button>
                    </span>
                )}
            </div>

            {editing && draft && (
                <div className="mt-2 ml-9 p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <textarea rows={2} value={draft.text} onChange={e => { setDraft(d => ({ ...d, text: e.target.value })); growArea(e.target); }}
                        ref={growArea} className={`${T.input} h-auto py-2 resize-none text-[14px]`} />
                    <textarea rows={2} value={draft.note} onChange={e => setDraft(d => ({ ...d, note: e.target.value }))} placeholder="Деталі (необов'язково)" className={`${T.input} h-auto py-2 resize-none`} />
                    <div className="flex flex-wrap items-center gap-1.5">
                        <input type="date" value={draft.date} onChange={e => setDraft(d => ({ ...d, date: e.target.value }))} className="h-8 px-2 rounded-lg border border-slate-200 text-[12.5px] bg-white" />
                        <input type="time" value={draft.time} disabled={!draft.date} onChange={e => setDraft(d => ({ ...d, time: e.target.value }))} className="h-8 px-2 rounded-lg border border-slate-200 text-[12.5px] bg-white disabled:opacity-40" />
                        {draft.date && <button type="button" onClick={() => setDraft(d => ({ ...d, date: '', time: '' }))} className="h-8 px-2 text-[12px] text-slate-500 hover:text-slate-800">без дати</button>}
                    </div>
                    <SharePicker people={people.filter(p => p.id !== me?.id)} value={draft.share} onChange={(v) => setDraft(d => ({ ...d, share: v }))} />
                    <div className="flex justify-end gap-1.5">
                        <Btn size="sm" variant="ghost" icon={FaTimes} onClick={onCloseEdit}>Скасувати</Btn>
                        <Btn size="sm" variant="accent" icon={FaCheck} onClick={save}>Зберегти</Btn>
                    </div>
                </div>
            )}
        </li>
    );
}

/** Кому показати: позначаємо людей, решта не бачить (і в «Нотатнику») */
export function SharePicker({ people, value, onChange }) {
    const [q, setQ] = useState('');
    const list = people.filter(p => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()));
    const toggle = (id) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-2">
            <div className="flex items-center gap-2">
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Кому показати — пошук" className="flex-1 h-8 px-2.5 rounded-md border border-slate-200 text-[12.5px] outline-none focus:border-indigo-400" />
                {value.length > 0 && <button type="button" onClick={() => onChange([])} className="text-[12px] font-semibold text-slate-500 hover:text-slate-800">тільки я</button>}
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {list.map(p => (
                    <button key={p.id} type="button" onClick={() => toggle(p.id)}
                        className={`h-7 px-2.5 rounded-full border text-[12px] font-semibold ${value.includes(p.id) ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                        {p.name}
                    </button>
                ))}
            </div>
        </div>
    );
}
