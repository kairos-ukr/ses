// =====================================================================
//  K-CORE · Нагадування забезпечення (електрозахист)
//
//  Працюють, лише якщо їх увімкнули в «Автоматиці». Сама нічого не
//  замовляє — нагадує відповідальному (бот пише йому особисто).
//  Хук тримає список і дії, render(a, inObject) — один рядок.
// =====================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaClipboardList, FaShieldAlt, FaClock, FaTimes, FaExternalLinkAlt, FaUserTie, FaTelegramPlane } from '../../ui/icons';
import { useAuth } from '../../AuthProvider';
import { hasSupplyAlerts } from '../../utils/features';
import { ALERT_KIND, alertText, dueInfo, loadSupplyAlerts, loadAssignees, assignAlert, snoozeAlert, dismissAlert } from '../../utils/supplyAlerts';
import { T, Btn, IconBtn, Chip, useToast, useConfirm, humanError } from '../../ui';

/** onOpen(id) — відкрити об'єкт; onSpec(id) — скласти специфікацію захисту */
export default function useSupplyAlerts({ onOpen, onSpec }) {
    const { employee, can } = useAuth();
    const canProv = can('provisioning', 'edit');
    const toast = useToast();
    const confirm = useConfirm();
    const navigate = useNavigate();

    const [alertsTick, setAlertsTick] = useState(1);
    const [alerts, setAlerts] = useState([]);
    const [alertBusy, setAlertBusy] = useState(null);
    const [assignees, setAssignees] = useState([]);
    const [snoozeDraft, setSnoozeDraft] = useState(null); // { id, days, to }
    const assigneesLoaded = useRef(false);

    useEffect(() => {
        if (!alertsTick) return undefined;
        let alive = true;
        (async () => {
            if (!(await hasSupplyAlerts())) return;
            const list = await loadSupplyAlerts();
            if (!alive) return;
            setAlerts(list);
            if (!assigneesLoaded.current && list.length && 'assigned_to' in list[0]) {
                assigneesLoaded.current = true;
                const people = await loadAssignees();
                if (alive) setAssignees(people);
            }
        })();
        return () => { alive = false; };
    }, [alertsTick]);

    const alertsByObject = useMemo(() => {
        const m = new Map();
        alerts.forEach(a => m.set(a.installation_custom_id, [...(m.get(a.installation_custom_id) || []), a]));
        return m;
    }, [alerts]);

    /** Доручити нагадування іншій людині — бот писатиме вже їй */
    const reassign = async (a, employeeId) => {
        const id = employeeId ? Number(employeeId) : null;
        setAlertBusy(a.id);
        try {
            await assignAlert(a.id, id);
            const person = assignees.find(p => p.id === id);
            setAlerts(prev => prev.map(x => (x.id === a.id
                ? { ...x, assigned_to: id, assigned_manually: !!id, assignee_name: person?.name || null, assignee_has_telegram: !!person?.telegram_user_id }
                : x)));
            toast(id ? `Доручено: ${person?.name || 'працівник'}` : 'Відповідального визначатиме система', 'info');
            if (!id) setAlertsTick(t => t + 1);
        } catch (e) {
            toast(humanError(e), 'error');
        } finally { setAlertBusy(null); }
    };

    const SNOOZE_DAYS = [{ d: 1, l: 'Завтра' }, { d: 3, l: 'Через 3 дні' }, { d: 7, l: 'Через тиждень' }];
    const openSnooze = (a) => setSnoozeDraft(s => (s?.id === a.id ? null : { id: a.id, days: 3, to: a.assigned_to ?? employee?.id ?? '' }));

    /** Сховати до вибраного дня; тоді бот нагадає саме вибраній людині */
    const saveSnooze = async (a) => {
        const d = snoozeDraft;
        setAlertBusy(a.id);
        try {
            const to = d.to ? Number(d.to) : null;
            if (String(to ?? '') !== String(a.assigned_to ?? '')) await assignAlert(a.id, to);
            await snoozeAlert(a.id, d.days);
            setAlerts(prev => prev.filter(x => x.id !== a.id));
            const who = to ? (assignees.find(p => p.id === to)?.name || 'вибраній людині') : 'відповідальному за етапом';
            const when = SNOOZE_DAYS.find(x => x.d === d.days)?.l.toLowerCase() || `через ${d.days} дн`;
            toast(`Нагадаємо ${when} — ${who}`, 'info');
            setSnoozeDraft(null);
        } catch (e) { toast(humanError(e), 'error'); }
        finally { setAlertBusy(null); }
    };

    const dismiss = async (a) => {
        const ok = await confirm({
            title: 'Нагадування не потрібне?', tone: 'danger', confirmLabel: 'Не потрібно',
            message: `${ALERT_KIND[a.kind]?.title || 'Нагадування'} · СЕС-${a.installation_custom_id} ${a.installation_name || ''}`,
            details: ['Наприклад, клієнт купує захист сам або його роблять поза системою.', 'Для цього обʼєкта таке нагадування більше не відкриється.'],
        });
        if (!ok) return;
        try {
            await dismissAlert(a.id, employee?.id);
            setAlerts(prev => prev.filter(x => x.id !== a.id));
            toast('Нагадування закрито');
        } catch (e) { toast(humanError(e), 'error'); }
    };

    /** inObject — усередині об'єкта: назву не повторюємо, дія — на місці */
    const renderAlert = (a, inObject = false) => {
        const kind = ALERT_KIND[a.kind] || { title: a.kind };
        const due = dueInfo(a.due_date);
        const busyHere = alertBusy === a.id;
        return (
            <div key={a.id} className="px-3 py-2.5 flex items-start gap-2.5 flex-wrap sm:flex-nowrap">
                <FaShieldAlt size={13} className={`flex-shrink-0 mt-0.5 ${a.is_overdue ? 'text-rose-500' : 'text-amber-500'}`} />
                <div className="min-w-0 flex-1 basis-[calc(100%-28px)] sm:basis-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[12.5px] font-bold text-slate-900">{kind.title}</span>
                        {due && <Chip tone={due.tone} icon={FaClock}>{due.label}</Chip>}
                    </div>
                    {!inObject && (
                        <div className="text-[12px] text-slate-700 mt-0.5 break-words">
                            <span className={T.mono}>СЕС-{a.installation_custom_id}</span>{' '}
                            <b className="font-semibold">{a.installation_name}</b>
                            <span className="block text-slate-500">{a.company_name || a.client_name || 'клієнт не вказаний'}</span>
                        </div>
                    )}
                    <div className="text-[12px] text-slate-500 mt-0.5 leading-snug">{alertText(a)}</div>
                    {'assigned_to' in a && (
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                            <FaUserTie className="text-slate-400 flex-shrink-0" size={10} />
                            <select
                                className="h-7 max-w-[220px] px-2 bg-white border border-slate-200 rounded-md text-[12px] font-semibold text-slate-700 outline-none focus:border-indigo-400 cursor-pointer disabled:opacity-50"
                                value={a.assigned_to ?? ''} disabled={busyHere || !canProv} title="Кому доручено нагадування"
                                onChange={e => reassign(a, e.target.value)}>
                                <option value="">Автоматично — за етапом чи обʼєктом</option>
                                {a.assigned_to && !assignees.some(p => p.id === a.assigned_to) && (
                                    <option value={a.assigned_to}>{a.assignee_name || `Працівник #${a.assigned_to}`}</option>
                                )}
                                {assignees.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                            {!a.assigned_to && <Chip tone="danger">не призначено</Chip>}
                            {a.assigned_to && a.assigned_manually && <Chip tone="neutral">вручну</Chip>}
                            {a.assigned_to && (a.assignee_has_telegram
                                ? <Chip tone="info" icon={FaTelegramPlane}>бот напише</Chip>
                                : <Chip tone="warn" icon={FaTelegramPlane}>без Telegram</Chip>)}
                        </div>
                    )}
                </div>
                <div className="flex items-center justify-end gap-1 flex-shrink-0 w-full sm:w-auto ml-auto">
                    {a.kind === 'protection_spec' && canProv && (
                        <Btn size="sm" variant="accent" icon={FaClipboardList} onClick={() => onSpec(a.installation_custom_id)}>Скласти</Btn>
                    )}
                    {a.kind === 'protection_supply' && !inObject && (
                        <Btn size="sm" variant="outline" onClick={() => onOpen(a.installation_custom_id)}>Відкрити</Btn>
                    )}
                    <IconBtn variant="ghost" icon={FaExternalLinkAlt} label="Картка обʼєкта" onClick={() => navigate(`/project/${a.installation_custom_id}`)} />
                    {canProv && <IconBtn variant={snoozeDraft?.id === a.id ? 'soft' : 'ghost'} icon={FaClock} label="Нагадати пізніше" onClick={() => openSnooze(a)} />}
                    {canProv && <IconBtn variant="ghost" icon={FaTimes} label="Не потрібно" onClick={() => dismiss(a)} />}
                </div>
                {snoozeDraft?.id === a.id && (
                    <div className="basis-full sm:ml-6 mt-1 p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-semibold text-slate-500">Нагадати</span>
                        {SNOOZE_DAYS.map(x => (
                            <button key={x.d} type="button" onClick={() => setSnoozeDraft(s => ({ ...s, days: x.d }))}
                                className={`h-8 px-2.5 rounded-lg border text-[12px] font-semibold ${snoozeDraft.days === x.d ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                                {x.l}
                            </button>
                        ))}
                        <span className="text-[12px] font-semibold text-slate-500 ml-1">кому</span>
                        <select className="h-8 max-w-[240px] px-2 bg-white border border-slate-200 rounded-lg text-[12px] font-semibold text-slate-700 outline-none focus:border-indigo-400"
                            value={snoozeDraft.to ?? ''} onChange={e => setSnoozeDraft(s => ({ ...s, to: e.target.value }))}>
                            <option value="">Відповідальному за етапом</option>
                            {employee?.id && <option value={employee.id}>Мені ({employee.name})</option>}
                            {assignees.filter(p => p.id !== employee?.id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <span className="flex gap-1.5 ml-auto">
                            <Btn size="sm" variant="ghost" onClick={() => setSnoozeDraft(null)}>Скасувати</Btn>
                            <Btn size="sm" variant="accent" icon={FaClock} disabled={busyHere} onClick={() => saveSnooze(a)}>Відкласти</Btn>
                        </span>
                    </div>
                )}
            </div>
        );
    };


    return { alerts, byObject: alertsByObject, overdue: alerts.filter(a => a.is_overdue).length, render: renderAlert, reload: () => setAlertsTick(t => t + 1) };
}
