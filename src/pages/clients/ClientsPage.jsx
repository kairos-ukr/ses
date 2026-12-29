// =====================================================================
//  K-CORE · «Клієнти» — таблиця
//
//  Усі клієнти одним списком: хто, телефон, звідки, що з об'єктами.
//  Пошук і вкладки рахуються тут же, тож телефон знаходиться в будь-якому
//  записі. Вкладка, пошук і фільтри — в адресі.
//  Якщо один номер записано на кількох, це видно біля клієнта, а
//  об'єднати картки можна в картці клієнта (SameNumber).
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaPhoneAlt, FaPlus, FaTimes, FaUsers } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import Layout from '../../Layout';
import useNewParam from '../../ui/useNewParam';
import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, EmptyState, IconBtn, SearchInput, Skeleton, useToast, humanError } from '../../ui';
import { phoneText } from '../../ui/CallLink';
import StagePath from '../../ui/StagePath';
import { COMPANIES, getCompany, getObjectStatus, isObjectActive } from '../../domain/objects';
import { getStageGroupLabel } from '../../domain/stages';
import { OBJECT_TYPES, clientMatches, clientPlace, clientState, clientTitle, mainObject, phoneKey, sharedNumbers, typeShort } from '../../domain/clients';
import { fetchAll } from '../../utils/fetchAll';
import ClientForm from './ClientForm';

const VIEWS = [
    { key: 'all', label: 'Усі' },
    { key: 'work', label: 'В роботі' },
    { key: 'done', label: 'Завершені' },
    { key: 'none', label: "Без об'єкта" },
];
const COLS = 'lg:grid-cols-[minmax(0,1.7fr)_minmax(150px,0.8fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(110px,0.6fr)]';
const PAGE = 60;

/** Що з об'єктами клієнта — одним рядком */
function Objects({ list }) {
    const o = mainObject(list);
    if (!o) return <span className="text-[13px] text-slate-500">об'єкта ще немає</span>;
    const active = isObjectActive(o.status);
    const off = !active && o.status !== 'completed';
    return (
        <span className="flex flex-wrap lg:flex-col items-center lg:items-start gap-x-2.5 gap-y-1">
            <StagePath stage={o.workflow_stage} finished={o.status === 'completed'} off={off} />
            <span className="text-[13px] leading-tight text-slate-700">
                <Dots items={[active && o.status !== 'on_hold' ? getStageGroupLabel(o.workflow_stage) : getObjectStatus(o.status).label, list.length > 1 && <span className="text-slate-500">об'єктів {list.length}</span>]} />
            </span>
        </span>
    );
}

export default function ClientsPage() {
    const { can } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const view = VIEWS.some(v => v.key === params.get('v')) ? params.get('v') : 'all';
    const company = params.get('c') || '';
    const type = params.get('type') || '';
    const same = params.get('same') === '1';
    const search = params.get('q') || '';
    const [limit, setLimit] = useState(PAGE);
    const setParam = (patch) => { setLimit(PAGE); setParams(prev => { const p = new URLSearchParams(prev); Object.entries(patch).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k))); return p; }, { replace: true }); };

    const [clients, setClients] = useState(null);
    const [objects, setObjects] = useState(new Map());
    const [adding, setAdding] = useState(false);
    useNewParam(() => setAdding(true), { allowed: can('clients', 'add') });

    const load = useCallback(async () => {
        try {
            const [rows, objs] = await Promise.all([
                fetchAll(() => supabase.from('clients').select('id, custom_id, name, company_name, phone, oblast, populated_place, object_type, working_company, is_subcontract, contractor_company, notes, created_at')
                    .order('created_at', { ascending: false }).order('id', { ascending: false })),
                fetchAll(() => supabase.from('installations').select('custom_id, client_id, name, status, workflow_stage').not('client_id', 'is', null).order('custom_id')),
            ]);
            const by = new Map();
            objs.forEach(o => { if (!by.has(o.client_id)) by.set(o.client_id, []); by.get(o.client_id).push(o); });
            setObjects(by); setClients(rows);
        } catch (e) { toast(humanError(e), 'error'); setClients(prev => prev || []); }
    }, [toast]);
    useEffect(() => { load(); }, [load]);

    const shared = useMemo(() => sharedNumbers(clients), [clients]);
    const objectsOf = useCallback((c) => objects.get(c.custom_id) || [], [objects]);

    const filtered = useMemo(() => (clients || []).filter(c =>
        (!company || c.working_company === company)
        && (!type || (type === 'sub' ? c.is_subcontract : c.object_type === type))
        && clientMatches(c, objectsOf(c), search)), [clients, company, type, search, objectsOf]);
    const counts = useMemo(() => {
        const n = { all: filtered.length, work: 0, done: 0, none: 0 };
        filtered.forEach(c => { n[clientState(objectsOf(c))] += 1; });
        return n;
    }, [filtered, objectsOf]);
    const rows = useMemo(() => {
        if (same) {
            // Збіги поруч: клієнти з одним номером ідуть підряд
            const list = filtered.filter(c => shared.has(phoneKey(c.phone)));
            const order = [...shared.keys()];
            return list.sort((a, b) => order.indexOf(phoneKey(a.phone)) - order.indexOf(phoneKey(b.phone)));
        }
        return view === 'all' ? filtered : filtered.filter(c => clientState(objectsOf(c)) === view);
    }, [filtered, view, objectsOf, same, shared]);

    const loading = clients === null;

    const renderRow = (c) => {
        const twins = (shared.get(phoneKey(c.phone)) || []).filter(x => x !== c);
        const place = clientPlace(c);
        const open = () => navigate(`/clients/${c.custom_id}`);
        const kind = [c.company_name ? c.name : null, `ID ${c.custom_id}`, typeShort(c.object_type), c.is_subcontract ? `підряд${c.contractor_company ? `: ${c.contractor_company}` : ''}` : null].filter(Boolean).join(' · ');
        return (
            <li key={c.custom_id}>
                <div role="link" tabIndex={0} onClick={open} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); }}
                    className={`group grid grid-cols-[minmax(0,1fr)_auto] ${COLS} gap-x-4 gap-y-1.5 items-center px-4 sm:px-5 py-3 cursor-pointer transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:-outline-offset-2`}>
                    <div className="col-span-2 lg:col-span-1 min-w-0">
                        <span className="block text-[14.5px] leading-snug font-semibold text-slate-900 break-words group-hover:text-indigo-700 transition-colors">{clientTitle(c)}</span>
                        <span className="block text-[12.5px] leading-snug text-slate-500 break-words"><Dots text={kind} /></span>
                        {twins.length > 0 && <span className="block mt-0.5 text-[12.5px] font-medium text-amber-700">той самий номер: {twins.map(x => `ID ${x.custom_id}`).join(', ')}</span>}
                    </div>
                    <div className="order-3 lg:order-none">
                        {c.phone ? (
                            <a href={`tel:${String(c.phone).replace(/[^\d+]/g, '')}`} onClick={e => e.stopPropagation()} aria-label={`Подзвонити: ${clientTitle(c)}, ${phoneText(c.phone)}`}
                                className="inline-flex items-center gap-2 min-h-[36px] lg:min-h-[28px] text-[14px] lg:text-[13.5px] font-medium text-slate-800 hover:text-indigo-700 hover:underline underline-offset-2 tabular-nums whitespace-nowrap">
                                <FaPhoneAlt size={11} className="text-slate-400" />{phoneText(c.phone)}
                            </a>
                        ) : <span className="text-[13px] text-slate-500">без телефону</span>}
                    </div>
                    <div className={`order-2 lg:order-none col-span-2 lg:col-span-1 text-[13.5px] text-slate-700 break-words ${place ? '' : 'hidden lg:block'}`}>{place}</div>
                    <div className="order-5 lg:order-none col-span-2 lg:col-span-1"><Objects list={objectsOf(c)} /></div>
                    <div className="order-4 lg:order-none text-right lg:text-left text-[13px] text-slate-600">{getCompany(c.working_company)?.short || ''}</div>
                </div>
            </li>
        );
    };

    return (
        <Layout>
            <div className="max-w-[1400px] mx-auto p-3 sm:px-7 sm:py-6 space-y-4 text-slate-800">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-[24px] sm:text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em] mr-auto">Клієнти</h1>
                    <SearchInput value={search} onChange={v => setParam({ q: v })} placeholder="Ім'я, телефон, місто, ID…" className="order-last sm:order-none w-full sm:w-72" />
                    {can('clients', 'add') && <Btn variant="accent" icon={FaPlus} onClick={() => setAdding(true)}>Новий клієнт</Btn>}
                </div>

                <section className={`${T.card} overflow-hidden`}>
                    <div className="flex flex-wrap items-center gap-x-4 px-2 sm:px-3 border-b border-slate-200">
                        <div className="grid grid-cols-4 sm:flex w-full sm:w-auto" role="group" aria-label="Кого показати">
                            {VIEWS.map(x => {
                                const on = view === x.key && !same;
                                return (
                                    <button key={x.key} type="button" onClick={() => setParam({ v: x.key === 'all' ? null : x.key, same: null })} aria-pressed={on}
                                        className={`relative flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 min-h-[52px] sm:px-3 text-[13px] sm:text-[14px] font-semibold transition-colors ${on ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>
                                        <span>{x.label}</span>
                                        <span className={`tabular-nums ${on ? 'text-indigo-700' : 'text-slate-500 font-medium'}`}>{loading ? '…' : counts[x.key]}</span>
                                        {on && <span aria-hidden="true" className="absolute inset-x-2 sm:inset-x-3 bottom-0 h-[3px] rounded-t bg-indigo-600" />}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto sm:ml-auto px-2 py-2 border-t border-slate-200/80 sm:border-0">
                            <select aria-label="Наша компанія" className={`${T.select} sm:!w-auto`} value={company} onChange={e => setParam({ c: e.target.value })}>
                                <option value="">Усі компанії</option>
                                {COMPANIES.map(c => <option key={c.key} value={c.key}>{c.short}</option>)}
                            </select>
                            <select aria-label="Тип клієнта" className={`${T.select} sm:!w-auto`} value={type} onChange={e => setParam({ type: e.target.value })}>
                                <option value="">Усі типи</option>
                                {OBJECT_TYPES.map(t => <option key={t.key} value={t.key}>{t.short}</option>)}
                                <option value="sub">Субпідряд</option>
                            </select>
                        </div>
                    </div>

                    {/* Зникає сам, щойно номери розібрано */}
                    {shared.size > 0 && (
                        <div className="px-4 sm:px-5 py-2.5 border-b border-amber-200/70 bg-amber-50 flex items-center gap-3 text-[13px] text-amber-900">
                            <span className="min-w-0 flex-1">{same ? 'Відкрийте картку, щоб об\'єднати записи з одним номером' : `Один номер на кількох клієнтів: ${shared.size}`}</span>
                            {same ? <IconBtn icon={FaTimes} label="Показати всіх" onClick={() => setParam({ same: null })} />
                                : <button type="button" onClick={() => setParam({ same: '1', v: null })} className="min-h-[32px] font-semibold text-indigo-600 hover:underline underline-offset-2">Показати</button>}
                        </div>
                    )}

                    {loading ? <Skeleton rows={8} /> : !rows.length ? (
                        <EmptyState icon={FaUsers} title={search.trim() ? 'Нікого не знайдено' : 'Тут порожньо'} hint={search.trim() ? 'Можна шукати за ім\'ям, частиною номера телефону, містом або номером об\'єкта.' : null} />
                    ) : <>
                        <div className={`${T.head} hidden lg:grid ${COLS} gap-x-4`}>
                            {['Клієнт', 'Телефон', 'Звідки', "Об'єкт", 'Компанія'].map(x => <span key={x}>{x}</span>)}
                        </div>
                        <ul className="divide-y divide-slate-200/70">{rows.slice(0, limit).map(renderRow)}</ul>
                    </>}
                    {rows.length > limit && <div className="p-3 text-center border-t border-slate-200/80"><Btn variant="soft" onClick={() => setLimit(x => x + PAGE)}>Показати ще {Math.min(PAGE, rows.length - limit)}</Btn></div>}
                </section>
            </div>
            <ClientForm isOpen={adding} client={null} onClose={() => setAdding(false)} onSaved={(c) => { setAdding(false); navigate(`/clients/${c.custom_id}`); }} />
        </Layout>
    );
}
