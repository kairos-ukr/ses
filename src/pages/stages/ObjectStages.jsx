// =====================================================================
//  K-CORE · Етапи об'єкта — етап ліворуч, його задачі окремими картками
//
//  Кожна задача — своя картка: стан, ВІДПОВІДАЛЬНИЙ (завжди на видному
//  місці), остання зміна й запис. Натиснули — на місці розкривається
//  форма: статус, відповідальний, коментар, файли, «Зберегти», а поруч
//  історія. Нічого не змінюється, поки не натиснули «Зберегти».
//
//  Відповідальний — останній, кого вказали (domain/openSteps, те саме
//  правило, що й у «Моїх справах»). Призначену людину програма сама не
//  міняє; якщо нікого немає, пропонує того, хто робить крок, — це видно
//  в полі до збереження.
//
//  Останній крок етапу сам переводить об'єкт далі — це написано біля
//  «Зберегти», і можна повернути.
//
//  Порядок і кроки — domain/stages.js, рядок-відповідь — domain/stageFacts.js.
//  openStage — який етап відкрити (з картки об'єкта, ?s=…).
//  onChanged — перечитати картку об'єкта після зміни.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaArrowRight, FaCheck, FaCheckCircle, FaChevronDown, FaClipboardList, FaFilePdf, FaHistory, FaPaperclip,
    FaPlus, FaThumbtack, FaTimes, FaUserPlus, FaUserTie,
} from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { T, TONE, Btn, Chip, Dots, Picker, Skeleton, useConfirm, useToast, humanError } from '../../ui';
import {
    STAGE_GROUPS, getStageGroupLabel, groupProgress, isTaskClosed, normalizeGroupKey, normalizeTaskStatus,
    stageAfter, taskAutoDoneStatus, taskDefaultStatus, taskStatusMeta, taskStatusOptions, tasksOfGroup,
} from '../../domain/stages';
import { responsibleByStep, withPeople } from '../../domain/openSteps';
import { stageAnswer, skippedSteps } from '../../domain/stageFacts';
import { resolveActorName } from '../../utils/workflowUpload';
import { saveStep, setObjectStage } from '../../utils/stepsData';
import { useSupply, isoDay } from '../../utils/supplyData';
import ManualSpecBuilder from '../ManualSpecBuilder';
import { DesignVariantInline, HistoryTimeline, SpecOcrMappingModal, formatUkShort } from './parts';

const SPEC_TASKS = ['complectation', 'comp_protection'];
// Кроки, де файл — не лише фото
const ANY_FILE = ['tech_project', 'commercial_proposal', 'complectation', 'comp_protection', 'documents'];
// Службові записи: видно в історії, а на картці вони лише займають місце
const NOISE = /^(Changed active stage|(✅ ?)?Специфікацію (успішно|взято)|Позиції специфікації внесено)/;

const countFiles = (history) => history.reduce((n, h) => n + Math.max((h.photo_file_ids || []).filter(Boolean).length, (h.photos || []).filter(Boolean).length), 0);

/* ------------------------- Відповідальний на картці ------------------------- */

function Responsible({ name, done }) {
    const empty = !name;
    return (
        <span className="flex items-center gap-2.5 min-w-0">
            <span className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0
                ${empty ? `border border-dashed ${done ? 'border-slate-300 text-slate-400' : 'border-amber-400 bg-amber-50 text-amber-700'}` : 'bg-indigo-50 text-indigo-700'}`}>
                {empty ? <FaUserPlus size={14} /> : <FaUserTie size={14} />}
            </span>
            <span className="min-w-0">
                <span className="block text-[12px] leading-tight text-slate-500">Відповідальний</span>
                <span className={`block text-[14px] leading-snug break-words ${empty ? `font-medium ${done ? 'text-slate-500' : 'text-amber-700'}` : 'font-semibold text-slate-900'}`}>{name || 'Не призначено'}</span>
            </span>
        </span>
    );
}

/* ------------------------------- Форма задачі ------------------------------- */

function TaskForm({ task, canEdit, people, me, current, statusOf, spec, onSave, installationId, onSpec, onOffer }) {
    const { key, title, status, history, responsibleId } = task;
    const [picked, setPicked] = useState(status);
    const [who, setWho] = useState(null);           // null — у полі ще нікого не вибирали
    const [note, setNote] = useState('');
    const [files, setFiles] = useState([]);
    const [busy, setBusy] = useState(false);
    const [manual, setManual] = useState(false);
    const [pdf, setPdf] = useState(null);
    const input = useRef(null);
    const pdfInput = useRef(null);
    useEffect(() => { setPicked(status); }, [status]);
    useEffect(() => { setWho(null); }, [responsibleId]);

    const isSpec = SPEC_TASKS.includes(key);
    const isApproval = key === 'project_approval';
    const closed = isTaskClosed(key, status);

    // Додали файл, а статус не чіпали — задачу зроблено; видно в кнопках ще до збереження
    const next = picked === status && files.length && !closed && taskAutoDoneStatus(key) ? taskAutoDoneStatus(key) : picked;
    const working = next !== status || files.length > 0;
    const person = who ?? responsibleId ?? (working ? me : null);
    const changed = working || !!note.trim() || String(person ?? '') !== String(responsibleId ?? '');
    const moves = changed && stageAfter(current, key, next, statusOf);

    const options = people.filter(p => !p.access_blocked_at || String(p.custom_id) === String(person)).map(p => ({ id: p.custom_id, label: p.name }));
    const nameOf = (id) => people.find(p => String(p.custom_id) === String(id))?.name || id;

    const save = async (over = {}) => {
        if (busy) return;
        setBusy(true);
        const ok = await onSave(key, {
            status: next || taskDefaultStatus(key), comment: note.trim(), files,
            // Лише коли людина справді інша: інакше їй щоразу йшло б «Вас призначено відповідальним»
            responsible: String(person ?? '') === String(responsibleId ?? '') ? null : person, ...over,
        });
        setBusy(false);
        if (ok) { setNote(''); setFiles([]); setWho(null); setPicked(over.status || next); }      // не вдалося — вписане лишається
    };
    const mine = responsibleId ? null : me;

    return (
        <div data-hold-update={changed ? '' : undefined} className="border-t border-slate-200 bg-slate-50/70 px-3 sm:px-4 py-4"
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && canEdit && changed && !isApproval) save(); }}>
            {isApproval && (
                <div className="mb-4"><DesignVariantInline installationId={installationId} onApproved={(label) => onSave(key, { status: 'selected', comment: `Затверджено: ${label}`, files: [], responsible: mine })} /></div>
            )}
            <div className={`grid gap-5 ${canEdit ? 'xl:grid-cols-[minmax(0,1fr)_minmax(0,.85fr)]' : ''}`}>
                {canEdit && (
                    <div className="space-y-4 min-w-0">
                        {!isApproval && (
                            <div>
                                <div className={`${T.label} mb-1.5`}>Статус</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {taskStatusOptions(key).map(o => {
                                        const on = next === o.key;
                                        return (
                                            <button key={o.key} type="button" aria-pressed={on} onClick={() => setPicked(o.key)}
                                                className={`min-h-[40px] px-3 rounded-lg border text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors
                                                    ${on ? o.color : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-slate-800'}`}>
                                                {on && <FaCheck size={11} />}{o.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                        <div>
                            <div className={`${T.label} mb-1.5`}>Відповідальний</div>
                            <Picker options={options} value={person ?? ''} onChange={v => setWho(Number(v))} placeholder="Оберіть людину…" searchPlaceholder="Пошук людини…" icon={FaUserTie} />
                        </div>
                        {isSpec && (
                            <div>
                                <div className={`${T.label} mb-1.5`}>Специфікація</div>
                                {spec && (
                                    <div className="mb-2 flex items-center gap-2 text-[13px] text-slate-700">
                                        <FaClipboardList size={13} className="text-indigo-600 flex-shrink-0" />
                                        <Dots items={[`позицій: ${spec.count}`, `версія ${spec.version}`, spec.at && new Date(spec.at).toLocaleDateString('uk-UA')]} />
                                    </div>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    <Btn icon={FaFilePdf} onClick={() => pdfInput.current?.click()}>Взяти з PDF</Btn>
                                    <Btn icon={FaPlus} onClick={() => setManual(true)}>{spec ? 'Змінити позиції' : 'Внести вручну'}</Btn>
                                    <input ref={pdfInput} type="file" accept=".pdf" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPdf(f); }} />
                                </div>
                            </div>
                        )}
                        <div>
                            <div className={`${T.label} mb-1.5`}>Коментар</div>
                            <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Що зроблено, що важливо знати…" className={`${T.input} !h-auto py-2 resize-y`} />
                        </div>
                        {files.length > 0 && (
                            <ul className="flex flex-wrap gap-1.5">
                                {files.map((f, i) => (
                                    <li key={f.name + i} className="max-w-full inline-flex items-center gap-1 pl-2.5 rounded-lg bg-indigo-50 border border-indigo-100 text-[12.5px] font-semibold text-indigo-800">
                                        <span className="break-all py-1">{f.name}</span>
                                        <button type="button" aria-label={`Прибрати ${f.name}`} onClick={() => setFiles(x => x.filter((_, j) => j !== i))} className="w-8 h-8 flex items-center justify-center hover:text-rose-600"><FaTimes size={11} /></button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                            <Btn variant="accent" icon={FaCheck} disabled={busy || !changed} onClick={() => save()}>{busy ? 'Зберігаю…' : 'Зберегти'}</Btn>
                            <Btn icon={FaPaperclip} disabled={busy} onClick={() => input.current?.click()}>Додати файли</Btn>
                            <input ref={input} type="file" multiple accept={ANY_FILE.includes(key) ? undefined : 'image/*,.pdf'} className="hidden"
                                onChange={e => { const list = [...(e.target.files || [])]; e.target.value = ''; setFiles(f => [...f, ...list]); }} />
                            {onOffer && !closed && <Btn icon={FaArrowRight} onClick={onOffer}>Скласти КП у програмі</Btn>}
                            {changed && !busy && (
                                <span className="basis-full text-[12.5px] text-amber-700">
                                    Ще не збережено{moves ? <span className="text-slate-600">. Після збереження об'єкт перейде на «{getStageGroupLabel(moves)}»</span> : null}
                                </span>
                            )}
                        </div>
                    </div>
                )}
                <div className="min-w-0">
                    <div className={`${T.label} mb-1.5 flex items-center gap-1.5`}><FaHistory size={11} /> Історія{history.length > 0 && <span className="tabular-nums text-slate-400">{history.length}</span>}</div>
                    <div className="xl:max-h-[440px] xl:overflow-y-auto custom-scrollbar">
                        <HistoryTimeline logs={history} task={{ id: key }} getEmployeeName={nameOf} />
                    </div>
                </div>
            </div>

            {manual && (
                <ManualSpecBuilder isOpen onClose={() => setManual(false)} installationId={installationId} taskId={key} title={title}
                    onSuccess={() => { onSpec(); if (!closed) onSave(key, { status: taskAutoDoneStatus(key) || 'done', comment: 'Позиції специфікації внесено', files: [], responsible: mine }); }} />
            )}
            {pdf && (
                <SpecOcrMappingModal file={pdf} installationId={installationId} taskId={key} nomenclatures={onSpec.nomenclatures} categories={onSpec.categories} employee={onSpec.employee} onClose={() => setPdf(null)}
                    onSuccess={() => { const f = pdf; setPdf(null); onSpec(); save({ status: taskAutoDoneStatus(key) || 'done', comment: note.trim() || 'Специфікацію взято з PDF і перевірено', files: [f, ...files], responsible: who && String(who) !== String(responsibleId ?? '') ? who : mine }); }} />
            )}
        </div>
    );
}

/* ------------------------------- Картка задачі ------------------------------- */

function TaskCard({ task, open, onToggle, people, ...form }) {
    const { key, title, status, history, responsibleId } = task;
    const meta = taskStatusMeta(key, status);
    const closed = isTaskClosed(key, status);
    const idle = meta.tone === 'neutral';
    const optional = task.optional && !closed;
    const last = history[0];
    const note = history.find(h => h.comment && !NOISE.test(h.comment))?.comment;
    const files = countFiles(history);
    const name = responsibleId ? people.find(p => String(p.custom_id) === String(responsibleId))?.name || `Працівник ${responsibleId}` : null;

    return (
        <li className={`${T.card} transition-colors ${open ? 'border-indigo-300' : 'hover:border-slate-300'}`}>
            <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-3 sm:px-4 py-3.5 flex items-start gap-3 text-left rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
                <span className={`mt-px w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0
                    ${closed ? 'bg-emerald-600 text-white' : idle || optional ? 'border-2 border-slate-300 bg-white' : 'border-2 border-indigo-500 bg-white'}`}>
                    {closed ? <FaCheck size={12} /> : !idle && !optional && <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />}
                </span>
                <span className="min-w-0 flex-1 md:flex md:items-start md:gap-5">
                    <span className="block min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-[15.5px] font-semibold leading-snug text-slate-900">{title}</span>
                            <Chip tone={optional ? 'neutral' : meta.tone}>{optional ? 'за потреби' : meta.label}</Chip>
                        </span>
                        {(last || files > 0) && (
                            <span className="mt-1 block text-[12.5px] leading-snug text-slate-500"><Dots items={[last && `${last.date}, ${last.actor || 'невідомо хто'}`, files > 0 && `файлів: ${files}`]} /></span>
                        )}
                        {!open && note && <span className="mt-1 block text-[13px] leading-snug text-slate-600 whitespace-pre-line break-words line-clamp-3">{note}</span>}
                    </span>
                    <span className="mt-3 md:mt-0 block md:w-[210px] flex-shrink-0 md:border-l md:border-slate-200 md:pl-4"><Responsible name={name} done={closed || optional} /></span>
                </span>
                <FaChevronDown size={12} className={`mt-2.5 flex-shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && <TaskForm key={key} task={task} people={people} {...form} />}
        </li>
    );
}

/* ---------------------- Етапи: список ліворуч або смуга ---------------------- */

function StageRail({ items, view, onSelect }) {
    const strip = useRef(null);
    useEffect(() => {
        const box = strip.current;
        const el = box?.querySelector('[data-active]');
        if (box && el && box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
    }, [view]);

    return (
        <>
            <div ref={strip} className="lg:hidden -mx-3 px-3 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar relative">
                <div className="flex gap-1.5 min-w-max pb-1">
                    {items.map(({ g, ok, now, done, total }) => (
                        <button key={g.key} type="button" data-active={view === g.key || undefined} aria-pressed={view === g.key} onClick={() => onSelect(g.key)}
                            className={`h-11 px-3 rounded-lg border text-[13.5px] font-semibold inline-flex items-center gap-2 whitespace-nowrap
                                ${view === g.key ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-slate-200 text-slate-700'}`}>
                            {ok ? <FaCheckCircle size={13} className="text-emerald-600" /> : now ? <span className="w-2 h-2 rounded-full bg-indigo-600" /> : null}
                            {g.label}
                            {(!ok || done === total) && <span className="text-[12px] font-medium tabular-nums text-slate-500">{done}/{total}</span>}
                        </button>
                    ))}
                </div>
            </div>

            <nav aria-label="Етапи об'єкта" className={`hidden lg:block ${T.card} p-1.5 lg:sticky lg:top-3`}>
                {items.map(({ g, ok, now, passed, done, total }) => {
                    const on = view === g.key;
                    return (
                        <button key={g.key} type="button" aria-pressed={on} onClick={() => onSelect(g.key)}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${on ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
                            <span className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2
                                ${ok ? 'bg-emerald-600 border-emerald-600 text-white' : now ? 'bg-white border-indigo-600 text-indigo-700' : passed ? 'bg-white border-amber-400 text-amber-700' : 'bg-white border-slate-200 text-slate-400'}`}>
                                {ok ? <FaCheck size={11} /> : <g.icon size={12} />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className={`block text-[14px] leading-tight ${on ? 'font-semibold text-indigo-700' : 'font-medium text-slate-800'}`}>{g.label}</span>
                                <span className={`block mt-0.5 text-[12px] tabular-nums ${now ? 'font-semibold text-indigo-600' : passed && !ok ? 'text-amber-700' : 'text-slate-500'}`}>{ok && done < total ? 'пройдено' : `${now ? 'зараз, ' : ''}${done} з ${total}`}</span>
                            </span>
                        </button>
                    );
                })}
            </nav>
        </>
    );
}

/* --------------------------------- Екран --------------------------------- */

export default function ObjectStages({ project, openStage = null, onChanged, onTab }) {
    const { user, employee, can, role, tier } = useAuth();
    const toast = useToast();
    const confirm = useConfirm();
    const navigate = useNavigate();
    const id = project?.custom_id;
    const canEdit = can('objects', 'edit') || (role === 'installer' && tier === 1);
    const me = employee?.custom_id || null;

    const [stage, setStage] = useState(normalizeGroupKey(project?.workflow_stage || 'tech_review'));
    useEffect(() => { setStage(normalizeGroupKey(project?.workflow_stage || 'tech_review')); }, [project?.workflow_stage]);
    const known = STAGE_GROUPS.some(g => g.key === stage) ? stage : 'installation';     // стара «Мережа» — показуємо на «Монтажі»
    const currentIdx = STAGE_GROUPS.findIndex(g => g.key === known);
    const finished = project?.status === 'completed';

    const [rows, setRows] = useState({});             // крок → { status, responsibleId, updatedAt }
    const [events, setEvents] = useState([]);
    const [people, setPeople] = useState([]);
    const [facts, setFacts] = useState({ specs: {}, specOf: {}, panels: null, days: [] });
    const [dict, setDict] = useState({ nomenclatures: [], categories: [] });
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState(openStage ? normalizeGroupKey(openStage) : known);      // який етап показуємо
    const [openTask, setOpenTask] = useState(null);
    const { supply, reload: reloadSupply } = useSupply(can('provisioning'));
    const today = isoDay();

    useEffect(() => { if (openStage) setView(normalizeGroupKey(openStage)); }, [openStage]);
    // Етап з однією задачею — одразу розгорнутий
    useEffect(() => {
        const list = tasksOfGroup(view);
        setOpenTask(list.length === 1 ? list[0].key : null);
    }, [view]);

    const load = useCallback(async () => {
        if (!id) return;
        const [st, ev] = await Promise.all([
            supabase.from('project_stages').select('stage_key, status, responsible_emp_custom_id, updated_at').eq('installation_custom_id', id),
            supabase.from('workflow_events').select('*').eq('installation_custom_id', id).order('created_at', { ascending: false }),
        ]);
        if (st.error || ev.error) toast(humanError(st.error || ev.error), 'error');
        const who = responsibleByStep(ev.data, Object.fromEntries((st.data || []).map(r => [r.stage_key, r.responsible_emp_custom_id])));
        const known = Object.fromEntries((st.data || []).map(r => [r.stage_key, { status: r.status, updatedAt: r.updated_at }]));
        setRows(Object.fromEntries([...new Set([...Object.keys(known), ...Object.keys(who)])].map(k => [k, { ...known[k], responsibleId: who[k] ?? null }])));
        setEvents(withPeople(ev.data).map(e => ({ ...e, date: formatUkShort(e.created_at) })));
        setLoading(false);
    }, [id, toast]);

    // Що знає програма: специфікація, панелі, дні в графіку. Не завантажилось — просто без цього рядка
    const loadFacts = useCallback(async () => {
        if (!id) return;
        const [sp, pn, dy] = await Promise.all([
            supabase.from('specifications').select('notes, version, created_at, items:specification_items(id)').eq('installation_custom_id', id).eq('status', 'confirmed').in('notes', SPEC_TASKS),
            supabase.from('v_object_panels').select('total, done').eq('installation_custom_id', id).maybeSingle(),
            supabase.from('installation_workers').select('work_date').eq('installation_custom_id', id),
        ]);
        const specs = {}, specOf = {};
        (sp.data || []).forEach(s => {
            specs[s.notes] = (specs[s.notes] || 0) + (s.items?.length || 0);
            if (!specOf[s.notes] || s.version > specOf[s.notes].version) specOf[s.notes] = { version: s.version, at: s.created_at };
        });
        Object.keys(specOf).forEach(k => { specOf[k].count = specs[k]; });
        setFacts({ specs, specOf, panels: pn.data || null, days: [...new Set((dy.data || []).map(r => r.work_date))].sort() });
    }, [id]);

    useEffect(() => { load(); loadFacts(); }, [load, loadFacts]);
    useEffect(() => {
        Promise.all([
            supabase.from('employees').select('id, custom_id, name, access_blocked_at').order('name').limit(500),
            supabase.from('nomenclature').select('id, name, sku, brand, model, category_id, unit:units(name)').eq('is_active', true),
            supabase.from('categories').select('id, name, parent_id'),
        ]).then(([e, n, c]) => {
            setPeople(e.data || []);
            setDict({ nomenclatures: (n.data || []).map(x => ({ ...x, fullName: x.name })), categories: c.data || [] });
        });
    }, []);

    const statusOf = useCallback((k) => (rows[k]?.status ? normalizeTaskStatus(k, rows[k].status) : taskDefaultStatus(k)), [rows]);
    const doneAt = useCallback((k) => {
        const now = statusOf(k);
        // Коли крок уперше став нинішнім (пізніші файли й записи дату не зсувають)
        const list = events.filter(e => e.stage_key === k);
        let at = null;
        for (const e of list) { if (normalizeTaskStatus(k, e.new_status) !== now) break; at = e.created_at; }
        return at || rows[k]?.updatedAt || null;
    }, [events, rows, statusOf]);

    const answers = useMemo(() => {
        const ctx = { today, statusOf, doneAt, finished, ...facts, supply: supply?.byId.get(Number(id)) || null };
        return Object.fromEntries(STAGE_GROUPS.map(g => [g.key, stageAnswer(g.key, ctx)]));
    }, [today, statusOf, doneAt, facts, supply, id, finished]);

    const setGlobal = async (key, actor) => {
        await setObjectStage(id, key, actor);
        setStage(key);
        setView(key);
    };

    const save = async (taskKey, { status, comment, files, responsible }) => {
        try {
            const { next, back, actor } = await saveStep({ id, task: taskKey, status, comment, files, responsible, user, employee, notify: toast });
            if (next) {
                setStage(next);
                setView(next);
                toast(`Об'єкт перейшов на «${getStageGroupLabel(next)}»`, 'success', {
                    label: 'Повернути',
                    onClick: async () => {
                        try { await setGlobal(back, actor); onChanged?.(); toast(`Об'єкт знову на «${getStageGroupLabel(back)}»`); } catch (e) { toast(humanError(e), 'error'); }
                    },
                });
            } else toast(responsible ? `Збережено. Відповідальний: ${people.find(p => String(p.custom_id) === String(responsible))?.name || responsible}` : 'Збережено', 'success');
            await load();
            onChanged?.();
            return true;
        } catch (e) {
            toast(humanError(e), 'error');
            return false;
        }
    };

    const makeCurrent = async (key) => {
        const ok = await confirm({ title: `Перевести на «${getStageGroupLabel(key)}»?`, message: `СЕС-${id} стане на цей етап для всієї команди.`, confirmLabel: 'Перевести' });
        if (!ok) return;
        try { await setGlobal(key, await resolveActorName({ user, employee })); await load(); onChanged?.(); } catch (e) { toast(humanError(e), 'error'); }
    };

    const onSpec = useMemo(() => Object.assign(() => { loadFacts(); reloadSupply(); }, { ...dict, employee }), [loadFacts, reloadSupply, dict, employee]);
    const clientId = project?.client?.custom_id;
    const onOffer = can('offers', 'add') && clientId ? () => navigate(`/offers/new?client=${clientId}&object=${id}`) : null;

    if (loading) return <div className={T.card}><Skeleton rows={8} /></div>;

    const items = STAGE_GROUPS.map((g, i) => {
        const { done, total, left } = groupProgress(g.key, statusOf);
        const passed = finished || i < currentIdx;
        const answer = answers[g.key];
        const skipped = passed && !finished && left.length && g.key !== 'equipment' ? skippedSteps(g.key, statusOf) : [];
        // Галочка — лише коли справді все: пройдений етап із браком чи невідміченим кроком лишається жовтим
        const ok = ((total > 0 && done === total) || (passed && (!finished || !!answer))) && !skipped.length && !(passed && answer?.tone === 'danger');
        return { g, done, total, passed, now: !finished && i === currentIdx, answer, skipped, ok };
    });
    const it = items.find(x => x.g.key === view) || items[currentIdx];
    const { g, now, answer, skipped } = it;
    const links = [
        onTab && ['complectation', 'equipment'].includes(g.key) && can('provisioning') && { label: g.key === 'equipment' ? 'Що є і чого бракує' : "Матеріали об'єкта", tab: 'materials' },
        onTab && g.key === 'installation' && { label: 'Звіти бригади', tab: 'reports' },
    ].filter(Boolean);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1fr)] gap-3 lg:gap-4 items-start">
            <StageRail items={items} view={g.key} onSelect={setView} />

            <div className="min-w-0 space-y-3">
                <div className={`${T.card} px-3 sm:px-4 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-3`}>
                    <div className="min-w-0 flex-1 basis-[240px]">
                        <h2 className="flex flex-wrap items-center gap-2 text-[18px] font-bold leading-tight text-slate-900">
                            {g.label}{now && <Chip tone="accent">поточний етап</Chip>}
                        </h2>
                        <p className="mt-1 text-[13.5px] leading-snug break-words">
                            <span className={answer ? TONE[answer.tone].text : 'text-slate-500'}>{answer?.text || (skipped.length ? '' : finished ? 'Не відмічалось' : g.ask)}</span>
                            {skipped.length > 0 && g.key !== 'complectation' && <span className="text-amber-700">{answer ? '. Не' : 'Не'} відмічено: {skipped.join(', ').toLowerCase()}</span>}
                        </p>
                    </div>
                    {(links.length > 0 || (canEdit && !now && !finished)) && (
                        <div className="flex flex-wrap items-center gap-2">
                            {links.map(l => <Btn key={l.tab} icon={FaArrowRight} onClick={() => onTab(l.tab)}>{l.label}</Btn>)}
                            {canEdit && !now && !finished && <Btn icon={FaThumbtack} onClick={() => makeCurrent(g.key)}>Зробити поточним</Btn>}
                        </div>
                    )}
                </div>

                <ul className="space-y-3">
                    {tasksOfGroup(g.key).map(t => (
                        <TaskCard key={t.key} open={openTask === t.key} onToggle={() => setOpenTask(k => (k === t.key ? null : t.key))}
                            canEdit={canEdit} people={people} me={me} current={finished ? null : stage} statusOf={statusOf} spec={facts.specOf?.[t.key]}
                            onSave={save} installationId={id} onSpec={onSpec} onOffer={t.key === 'commercial_proposal' ? onOffer : null}
                            task={{ ...t, status: statusOf(t.key), responsibleId: rows[t.key]?.responsibleId ?? null, history: events.filter(e => e.stage_key === t.key && e.new_status !== 'active') }} />
                    ))}
                </ul>
            </div>
        </div>
    );
}
