// =====================================================================
//  K-CORE · Етапи об'єкта — шлях від замірів до документів
//
//  Один список зверху вниз. У кожного етапу — відповідь одним рядком:
//  що вже відомо (з відміток, специфікації, складу, графіка, звітів).
//  Поточний етап розгорнутий: кроки, файли й одна головна кнопка, яка
//  каже, що сталося («Клієнт погодив»). Останній крок етапу сам
//  переводить об'єкт далі — це видно поруч із кнопкою, і можна повернути.
//
//  Порядок, кроки й кнопки — domain/stages.js, відповіді — domain/stageFacts.js.
//  openStage — який етап розгорнути (з картки об'єкта, ?s=…).
//  onChanged — перечитати картку об'єкта після зміни.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowRight, FaCheck, FaChevronDown, FaFileAlt, FaFilePdf, FaHistory, FaPaperclip, FaPlus, FaTimes, FaUserTie } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { T, TONE, Btn, Chip, Linkify, Picker, Skeleton, useConfirm, useToast, humanError } from '../../ui';
import {
    STAGE_GROUPS, getStageGroupLabel, groupProgress, isTaskClosed, isTaskDone, normalizeGroupKey, normalizeTaskStatus,
    stageAfter, stepActions, taskAutoDoneStatus, taskDefaultStatus, taskStatusMeta, tasksOfGroup,
} from '../../domain/stages';
import { stageAnswer, skippedSteps } from '../../domain/stageFacts';
import { resolveActorName } from '../../utils/workflowUpload';
import { saveStep, setObjectStage } from '../../utils/stepsData';
import { useSupply, isoDay } from '../../utils/supplyData';
import ManualSpecBuilder from '../ManualSpecBuilder';
import { DesignVariantInline, HistoryTimeline, PhotoViewerModal, SpecOcrMappingModal, driveThumbUrl, driveViewUrl, formatUkShort } from './parts';

const SPEC_TASKS = ['complectation', 'comp_protection'];
// Кроки, де файл — звичайна частина роботи: поле для файлів і запису одразу відкрите
const FILE_TASKS = ['tech_review', 'project_design', 'tech_project', 'commercial_proposal', 'complectation', 'comp_protection', 'documents'];
const ANY_FILE = ['tech_project', 'commercial_proposal', 'complectation', 'comp_protection', 'documents'];
// Службові записи: видно в історії, а біля кроку вони лише займають місце
const NOISE = /^(Changed active stage|(✅ ?)?Специфікацію (успішно|взято)|Позиції специфікації внесено)/;

const filesOf = (history) => history.flatMap(h => {
    const ids = (h.photo_file_ids || []).filter(Boolean);
    const links = (h.photos || []).filter(Boolean);
    return [
        ...ids.map((id, i) => ({ id, link: links[i] || driveViewUrl(id) })),
        ...links.slice(ids.length).map(link => ({ id: null, link })),
    ];
});

/* ------------------------------ Файли кроку ------------------------------ */

function Files({ files }) {
    const [all, setAll] = useState(false);
    const [view, setView] = useState(null);
    const [bad, setBad] = useState({});
    if (!files.length) return null;
    const ids = files.filter(f => f.id).map(f => f.id);
    const shown = all ? files : files.slice(0, 8);
    return (
        <div className="flex flex-wrap gap-2">
            {shown.map((f, i) => (f.id && !bad[f.id] ? (
                <button key={f.id + i} type="button" onClick={() => setView(ids.indexOf(f.id))} aria-label="Відкрити файл"
                    className="w-16 h-16 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden hover:border-indigo-400">
                    <img src={driveThumbUrl(f.id, 160)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" onError={() => setBad(b => ({ ...b, [f.id]: true }))} />
                </button>
            ) : (
                <a key={(f.id || f.link) + i} href={f.link} target="_blank" rel="noreferrer" aria-label="Відкрити файл"
                    className="w-16 h-16 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 flex items-center justify-center hover:text-indigo-600 hover:border-indigo-300"><FaFileAlt size={18} /></a>
            )))}
            {files.length > shown.length && <button type="button" onClick={() => setAll(true)} className="w-16 h-16 rounded-lg border border-slate-200 bg-white text-[13px] font-bold text-slate-600 hover:border-slate-300">+{files.length - shown.length}</button>}
            <PhotoViewerModal isOpen={view != null} onClose={() => setView(null)} fileIds={ids} startIndex={view || 0} />
        </div>
    );
}

/* ------------------------------- Один крок ------------------------------- */

function Step({ task, canEdit, primary, people, me, current, statusOf, onSave, installationId, onSpec, onOffer }) {
    const { key, title } = task;
    const { status, history, responsibleId } = task;
    const meta = taskStatusMeta(key, status);
    const closed = isTaskClosed(key, status);
    const { main, also } = stepActions(key, status);
    const next = main && stageAfter(current, key, main.status, statusOf);

    const [writing, setWriting] = useState(false);      // відкрите поле для файлів і запису
    const [note, setNote] = useState('');
    const [files, setFiles] = useState([]);
    const [busy, setBusy] = useState(null);
    const [whoOpen, setWhoOpen] = useState(false);
    const [histOpen, setHistOpen] = useState(false);
    const [manual, setManual] = useState(false);
    const [pdf, setPdf] = useState(null);
    const input = useRef(null);
    const pdfInput = useRef(null);

    const isSpec = SPEC_TASKS.includes(key);
    const composer = canEdit && (writing || (!closed && FILE_TASKS.includes(key) && key !== 'project_approval'));
    const draft = !!(note.trim() || files.length);
    const responsible = people.find(p => String(p.custom_id) === String(responsibleId));
    const last = history.find(h => h.comment && !NOISE.test(h.comment));

    const save = async (newStatus, extra = {}) => {
        setBusy(newStatus);
        const ok = await onSave(key, {
            status: newStatus, comment: extra.comment ?? note.trim(), files: extra.files ?? files,
            // Хто зробив крок або додав файли, той за нього й відповідає; інакше лишаємо, хто був
            responsible: extra.responsible !== undefined ? extra.responsible : (files.length || newStatus !== status) && me ? me : responsibleId,
        });
        setBusy(null);
        if (ok) { setNote(''); setFiles([]); setWriting(false); }      // не вдалося — вписане лишається
        return ok;
    };

    const specButtons = (
        <>
            <Btn icon={FaPlus} onClick={() => setManual(true)}>{closed ? 'Змінити позиції' : 'Вписати позиції'}</Btn>
            <Btn icon={FaFilePdf} onClick={() => pdfInput.current?.click()}>Взяти з PDF</Btn>
        </>
    );
    const optionalIdle = task.optional && !closed;

    return (
        <div className="py-4 first:pt-1 last:pb-1 space-y-3">
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
                <div className="min-w-0 flex-1 basis-[220px]">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-slate-900">{title}</span>
                        <Chip tone={optionalIdle ? 'neutral' : meta.tone}>{optionalIdle ? 'за потреби' : meta.label}</Chip>
                    </div>
                    {last && <p className="mt-1 text-[13px] text-slate-600 whitespace-pre-line break-words"><Linkify>{last.comment}</Linkify></p>}
                </div>
                {!whoOpen && (canEdit || responsible) && (
                    <button type="button" disabled={!canEdit} onClick={() => setWhoOpen(true)}
                        className="min-h-[36px] -my-1 px-2 rounded-lg inline-flex items-center gap-2 text-[13px] text-slate-600 enabled:hover:bg-slate-100">
                        <FaUserTie size={11} className="text-slate-400" /> {responsible?.name || 'Хто відповідає?'}
                    </button>
                )}
            </div>

            {whoOpen && (
                <div className="flex flex-wrap items-center gap-2">
                    <Picker className="w-full sm:w-72" options={people.map(p => ({ id: p.custom_id, label: p.name }))} value={responsibleId || ''} placeholder="Хто відповідає" autoOpen onCancel={() => setWhoOpen(false)}
                        onChange={async v => { setWhoOpen(false); if (v && String(v) !== String(responsibleId)) await save(status || taskDefaultStatus(key), { responsible: Number(v), comment: '', files: [] }); }} />
                    <Btn variant="ghost" onClick={() => setWhoOpen(false)}>Скасувати</Btn>
                </div>
            )}

            <Files files={filesOf(history)} />

            {key === 'project_approval' && (
                <DesignVariantInline installationId={installationId} onApproved={(label) => save('selected', { comment: `Затверджено: ${label}`, files: [] })} />
            )}

            {canEdit && isSpec && (
                <div className={closed ? 'hidden' : 'flex flex-wrap gap-2'}>
                    {!closed && specButtons}
                    <input ref={pdfInput} type="file" accept=".pdf" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPdf(f); }} />
                </div>
            )}

            {composer && (
                <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                        <Btn icon={FaPaperclip} onClick={() => input.current?.click()} className="flex-shrink-0">Додати файли</Btn>
                        <input ref={input} type="file" multiple accept={ANY_FILE.includes(key) ? undefined : 'image/*,.pdf'} className="hidden"
                            onChange={e => { const list = [...(e.target.files || [])]; e.target.value = ''; setFiles(f => [...f, ...list]); }} />
                        <textarea rows={1} value={note} onChange={e => setNote(e.target.value)} placeholder="Запис, якщо треба" className={`${T.input} !h-auto min-h-[40px] py-2 resize-y`} />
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
                </div>
            )}

            {canEdit && key !== 'project_approval' && (
                <div className="flex flex-wrap items-center gap-2">
                    {main && <Btn variant={primary || draft ? 'accent' : 'softOk'} icon={FaCheck} disabled={!!busy} onClick={() => save(main.status)}>{busy === main.status ? 'Записую…' : main.label}</Btn>}
                    {composer && draft && (closed || !main) && <Btn variant="accent" icon={FaCheck} disabled={!!busy} onClick={() => save(status)}>{busy ? 'Записую…' : 'Записати'}</Btn>}
                    {composer && draft && !closed && meta.key !== 'todo' && <Btn disabled={!!busy} onClick={() => save(status || taskDefaultStatus(key))}>Лише записати</Btn>}
                    {(!closed || writing) && also.map(a => <Btn key={a.status} disabled={!!busy} onClick={() => save(a.status)}>{closed ? `Повернути: ${a.label.toLowerCase()}` : a.label}</Btn>)}
                    {onOffer && !isTaskDone(key, status) && <Btn icon={FaArrowRight} onClick={onOffer}>Скласти в програмі</Btn>}
                    {closed && isSpec && !writing && specButtons}
                    {!composer && <Btn variant="ghost" onClick={() => setWriting(true)}>{closed ? 'Додати або змінити' : 'Додати файл чи запис'}</Btn>}
                    {writing && <Btn variant="ghost" onClick={() => { setWriting(false); setNote(''); setFiles([]); }}>Скасувати</Btn>}
                    {next && <span className="basis-full sm:basis-auto text-[12.5px] text-slate-500 inline-flex items-center gap-1.5"><FaArrowRight size={9} /> далі об'єкт перейде на «{getStageGroupLabel(next)}»</span>}
                </div>
            )}

            {history.length > 0 && (
                <div>
                    <button type="button" onClick={() => setHistOpen(v => !v)} aria-expanded={histOpen} className="min-h-[32px] text-[12.5px] font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1.5">
                        <FaHistory size={10} /> {histOpen ? 'Сховати історію' : `Історія · ${history.length}, остання зміна ${history[0].date}, ${history[0].actor || 'невідомо хто'}`}
                    </button>
                    {histOpen && <div className="mt-2"><HistoryTimeline logs={history} task={{ id: key }} getEmployeeName={(id) => people.find(p => String(p.custom_id) === String(id))?.name || id} /></div>}
                </div>
            )}

            {manual && (
                <ManualSpecBuilder isOpen onClose={() => setManual(false)} installationId={installationId} taskId={key} title={title}
                    onSuccess={() => { onSpec(); if (!closed) save(taskAutoDoneStatus(key) || 'done', { comment: 'Позиції специфікації внесено', files: [] }); }} />
            )}
            {pdf && (
                <SpecOcrMappingModal file={pdf} installationId={installationId} taskId={key} nomenclatures={onSpec.nomenclatures} categories={onSpec.categories} employee={onSpec.employee} onClose={() => setPdf(null)}
                    onSuccess={() => { const f = pdf; setPdf(null); onSpec(); save(taskAutoDoneStatus(key) || 'done', { comment: 'Специфікацію взято з PDF і перевірено', files: [f, ...files] }); }} />
            )}
        </div>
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
    const [facts, setFacts] = useState({ specs: {}, panels: null, days: [] });
    const [dict, setDict] = useState({ nomenclatures: [], categories: [] });
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(() => new Set([openStage || (finished ? '' : known)]));
    const { supply, reload: reloadSupply } = useSupply(can('provisioning'));
    const today = isoDay();

    useEffect(() => { if (openStage) setOpen(new Set([openStage])); }, [openStage]);

    const load = useCallback(async () => {
        if (!id) return;
        const [st, ev] = await Promise.all([
            supabase.from('project_stages').select('stage_key, status, responsible_emp_custom_id, updated_at').eq('installation_custom_id', id),
            supabase.from('workflow_events').select('*').eq('installation_custom_id', id).order('created_at', { ascending: false }),
        ]);
        if (st.error || ev.error) toast(humanError(st.error || ev.error), 'error');
        setRows(Object.fromEntries((st.data || []).map(r => [r.stage_key, { status: r.status, responsibleId: r.responsible_emp_custom_id, updatedAt: r.updated_at }])));
        setEvents((ev.data || []).map(e => ({ ...e, date: formatUkShort(e.created_at) })));
        setLoading(false);
    }, [id, toast]);

    // Що знає програма: специфікація, панелі, дні в графіку. Не завантажилось — просто без цього рядка
    const loadFacts = useCallback(async () => {
        if (!id) return;
        const [sp, pn, dy] = await Promise.all([
            supabase.from('specifications').select('notes, version, items:specification_items(id)').eq('installation_custom_id', id).eq('status', 'confirmed').in('notes', SPEC_TASKS),
            supabase.from('v_object_panels').select('total, done').eq('installation_custom_id', id).maybeSingle(),
            supabase.from('installation_workers').select('work_date').eq('installation_custom_id', id),
        ]);
        const specs = {};
        (sp.data || []).forEach(s => { specs[s.notes] = (specs[s.notes] || 0) + (s.items?.length || 0); });
        setFacts({ specs, panels: pn.data || null, days: [...new Set((dy.data || []).map(r => r.work_date))].sort() });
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
        setOpen(new Set([key]));
    };

    const save = async (taskKey, { status, comment, files, responsible }) => {
        try {
            const { next, back, actor } = await saveStep({ id, task: taskKey, status, comment, files, responsible, user, employee, notify: toast });
            if (next) {
                setStage(next);
                setOpen(new Set([next]));
                toast(`Об'єкт перейшов на «${getStageGroupLabel(next)}»`, 'success', {
                    label: 'Повернути',
                    onClick: async () => {
                        try { await setGlobal(back, actor); onChanged?.(); toast(`Об'єкт знову на «${getStageGroupLabel(back)}»`); } catch (e) { toast(humanError(e), 'error'); }
                    },
                });
            } else toast('Записано', 'success');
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
    const toggle = (key) => setOpen(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });

    if (loading) return <div className={T.card}><Skeleton rows={8} /></div>;

    return (
        <ol className={`${T.card} max-w-[1080px] mx-auto px-3 sm:px-5 py-2`}>
            {STAGE_GROUPS.map((g, i) => {
                const { done, total, left } = groupProgress(g.key, statusOf);
                const passed = finished || i < currentIdx;
                const now = !finished && i === currentIdx;
                const full = total > 0 && done === total;
                const answer = answers[g.key];
                const skipped = passed && !finished && left.length && g.key !== 'equipment' ? skippedSteps(g.key, statusOf) : [];
                const isOpen = open.has(g.key);
                // Галочка — лише коли справді все: пройдений етап із браком чи невідміченим кроком лишається жовтим
                const ok = (full || (passed && (!finished || !!answer))) && !skipped.length && !(passed && answer?.tone === 'danger');
                const firstLeft = left[0]?.key;
                const tone = answer ? TONE[answer.tone].text : 'text-slate-500';
                return (
                    <li key={g.key} className="relative pl-11 sm:pl-14">
                        {i < STAGE_GROUPS.length - 1 && <span className={`absolute left-[15px] sm:left-[19px] top-9 bottom-[-12px] w-0.5 ${passed ? 'bg-emerald-300' : 'bg-slate-200'}`} />}
                        <span className={`absolute left-0 sm:left-1 top-3 w-8 h-8 rounded-full flex items-center justify-center border-2
                            ${ok ? 'bg-emerald-600 border-emerald-600 text-white' : now ? 'bg-white border-indigo-600 text-indigo-700' : passed ? 'bg-white border-amber-400 text-amber-700' : 'bg-white border-slate-200 text-slate-400'}`}>
                            {ok ? <FaCheck size={11} /> : <g.icon size={12} />}
                        </span>
                        <div className={i < STAGE_GROUPS.length - 1 ? 'border-b border-slate-200/80' : ''}>
                            <button type="button" onClick={() => toggle(g.key)} aria-expanded={isOpen} className="w-full py-3 min-h-[56px] flex items-center gap-3 text-left group">
                                <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4">
                                    <span className="sm:w-[150px] flex-shrink-0 flex items-center gap-2">
                                        <span className={`text-[15.5px] ${now ? 'font-bold text-slate-900' : passed || full ? 'font-semibold text-slate-800' : 'font-semibold text-slate-500'}`}>{g.label}</span>
                                        {now && <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[12px] font-semibold">зараз</span>}
                                    </span>
                                    <span className="block min-w-0 text-[13.5px] leading-snug">
                                        <span className={`break-words ${tone}`}>{answer?.text || (skipped.length ? '' : finished ? 'не відмічалось' : g.ask)}</span>
                                        {skipped.length > 0 && g.key !== 'complectation' && <span className="text-amber-700">{answer ? ' · ' : ''}не відмічено: {skipped.join(', ').toLowerCase()}</span>}
                                    </span>
                                </span>
                                <FaChevronDown size={12} className={`flex-shrink-0 text-slate-400 group-hover:text-slate-600 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {isOpen && (
                                <div className="pb-4 -ml-8 sm:ml-0">
                                    <div className={`relative rounded-xl border px-3 sm:px-4 divide-y divide-slate-200/70 ${now ? 'border-indigo-200 bg-white' : 'border-slate-200 bg-slate-50'} py-3`}>
                                        {tasksOfGroup(g.key).map(t => (
                                            <Step key={t.key} canEdit={canEdit} primary={t.key === firstLeft} people={people} me={me} current={finished ? null : stage} statusOf={statusOf} onSave={save} installationId={id} onSpec={onSpec} onOffer={t.key === 'commercial_proposal' ? onOffer : null}
                                                task={{ ...t, status: statusOf(t.key), responsibleId: rows[t.key]?.responsibleId ?? null, history: events.filter(e => e.stage_key === t.key && e.new_status !== 'active') }} />
                                        ))}
                                        {((onTab && ['complectation', 'equipment', 'installation'].includes(g.key)) || (canEdit && !now && !finished)) && (
                                            <div className="pt-3 flex flex-wrap items-center gap-2">
                                                {onTab && ['complectation', 'equipment'].includes(g.key) && can('provisioning') && <Btn icon={FaArrowRight} onClick={() => onTab('materials')}>{g.key === 'equipment' ? 'Що є і чого бракує' : 'Матеріали об\'єкта'}</Btn>}
                                                {onTab && g.key === 'installation' && <Btn icon={FaArrowRight} onClick={() => onTab('reports')}>Звіти бригади</Btn>}
                                                {canEdit && !now && !finished && <Btn variant="ghost" onClick={() => makeCurrent(g.key)}>Перевести об'єкт на цей етап</Btn>}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
