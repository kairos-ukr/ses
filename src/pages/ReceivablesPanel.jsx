// =====================================================================
//  «Борги» — хто винен, скільки і як давно не платив
//
//  Дані — перегляд v_receivables (db/2026-10_payment_schedule.sql):
//  борг по об'єкту й останній платіж. Графік платежів прибрали
//  (21.10.2026, ним не користуються) — тож «прострочено» тут означає
//  «давно без оплат». Суми в різних валютах не складаємо між собою.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowRight, FaFileInvoiceDollar } from '../ui/icons';

import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { StatStrip } from '../ui/page';
import { Dots, T, pill, Chip, SearchInput, Skeleton, EmptyState, Person, useToast, humanError } from '../ui';
import CallLink from '../ui/CallLink';
import { CURRENCIES, canSeeMoney, formatMoney } from '../domain/objects';
import { getStageGroupLabel } from '../domain/stages';
import { fetchAll } from '../utils/fetchAll';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('uk-UA') : '—');

const sumByCurrency = (rows, field) => {
    const m = {};
    rows.forEach(r => { m[r.currency] = (m[r.currency] || 0) + (Number(r[field]) || 0); });
    const parts = CURRENCIES.filter(c => m[c.key] > 0.009).map(c => formatMoney(Math.round(m[c.key]), c.key));
    return parts.length ? parts : [formatMoney(0)];
};

// Скільки днів без оплати (від останнього платежу); null — платежів ще не було
const daysSincePaid = (r) => (r.last_paid_at ? Math.floor((Date.now() - new Date(r.last_paid_at).getTime()) / 86400000) : null);
const STALE = 30;
const isStale = (r) => { const d = daysSincePaid(r); return d == null || d > STALE; };

const FILTERS = [
    { key: 'all', label: 'Усі', test: () => true },
    { key: 'completed', label: 'Завершені об\'єкти', test: r => r.status === 'completed' },
    { key: 'stale', label: `Без оплат понад ${STALE} дн`, test: isStale },
    { key: 'mine', label: 'Мої', test: (r, me) => me != null && r.responsible_emp_id === me },
];

/** who — менеджер (custom_id), чиї борги показати; null — усі, які людині можна бачити */
export default function ReceivablesPanel({ who = null }) {
    const navigate = useNavigate();
    const toast = useToast();
    const auth = useAuth();
    const { employee, financeAll } = auth;
    const me = employee?.custom_id ?? null;

    const [allRows, setRows] = useState([]);
    // Доступи → «Гроші об'єктів»: «усі» — борги компанії, «свої» — лише об'єкти, де людина менеджер
    const rows = useMemo(() => allRows.filter(r => canSeeMoney(auth, r) && (who == null || Number(r.responsible_emp_id) === Number(who))), [allRows, auth, who]);
    const [employees, setEmployees] = useState(new Map());
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [data, emp] = await Promise.all([
                fetchAll(() => supabase.from('v_receivables').select('*').order('installation_custom_id')),
                supabase.from('employees').select('custom_id, name'),
            ]);
            setRows(data);
            setEmployees(new Map((emp.data || []).map(e => [e.custom_id, e.name])));
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => { load(); }, [load]);

    const searched = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter(r => [r.installation_custom_id, r.name, r.client_name, r.client_company, r.client_phone]
            .some(v => v != null && String(v).toLowerCase().includes(q)));
    }, [rows, search]);

    const visible = useMemo(() => {
        const f = FILTERS.find(x => x.key === filter) || FILTERS[0];
        return searched
            .filter(r => f.test(r, me))
            .sort((a, b) => Number(b.status === 'completed') - Number(a.status === 'completed') || Number(b.debt) - Number(a.debt));
    }, [searched, filter, me]);

    const doneRows = rows.filter(r => r.status === 'completed');
    const staleRows = rows.filter(isStale);
    const kpis = [
        { label: financeAll && who == null ? 'Винні всього' : financeAll ? 'Винні йому' : 'Винні по моїх', value: sumByCurrency(rows, 'debt'), sub: `${rows.length} об'єктів` },
        { label: 'Завершені з боргом', value: sumByCurrency(doneRows, 'debt'), sub: `${doneRows.length} об'єктів`, tone: doneRows.length ? 'danger' : null },
        { label: `Без оплат понад ${STALE} дн`, value: sumByCurrency(staleRows, 'debt'), sub: `${staleRows.length} об'єктів` },
    ];

    return (
        <div className="space-y-4">
            <StatStrip loading={loading} items={kpis.map(k => ({ label: k.label, hint: k.hint, tone: k.tone, value: k.value[0], sub: `${k.value.slice(1).map(v => `+ ${v} · `).join('')}${k.sub}` }))} />

            <div className="flex flex-col xl:flex-row gap-2 xl:items-center">
                <div className="flex flex-wrap gap-1.5">
                    {FILTERS.filter(f => f.key !== 'mine' || (me != null && financeAll && who == null)).map(f => {
                        const n = searched.filter(r => f.test(r, me)).length;
                        const on = filter === f.key;
                        return (
                            <button key={f.key} type="button" onClick={() => setFilter(f.key)}
                                aria-pressed={on} className={`${pill(on)} flex-shrink-0 inline-flex items-center gap-1.5`}>
                                {f.label}<span className={`tabular-nums text-[11.5px] ${on ? 'text-indigo-700' : 'text-slate-500'}`}>{loading ? '' : n}</span>
                            </button>
                        );
                    })}
                </div>
                <SearchInput value={search} onChange={setSearch} placeholder="Об'єкт, клієнт, телефон…" className="xl:ml-auto xl:w-72" />
            </div>

            <div className={`${T.card} overflow-hidden`}>
                {loading ? <Skeleton rows={6} /> : visible.length === 0 ? (
                    <EmptyState icon={FaFileInvoiceDollar} title="Боргів немає" hint="За цим фільтром ніхто нічого не винен." />
                ) : (
                    <ul className="divide-y divide-slate-200/70">
                        {visible.map(r => {
                            const owner = employees.get(r.responsible_emp_id);
                            const days = daysSincePaid(r);
                            return (
                                <li key={r.installation_custom_id}
                                    onClick={() => navigate(`/project/${r.installation_custom_id}`)}
                                    className="group px-4 sm:px-5 py-3.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,.9fr)_minmax(0,.9fr)_410px] gap-x-4 gap-y-1.5 items-center cursor-pointer hover:bg-[#fafbff]">
                                    <div className="min-w-0">
                                        <div className="text-[14px] font-semibold text-slate-900 break-words group-hover:text-indigo-700">{r.name || r.client_company || r.client_name || `Об'єкт #${r.installation_custom_id}`}</div>
                                        <div className="text-[12px] text-slate-500 break-words">
                                            <Dots items={[`СЕС-${r.installation_custom_id}`, r.client_name, r.status !== 'completed' && getStageGroupLabel(r.workflow_stage)]} />
                                        </div>
                                    </div>
                                    <div className="tabular-nums">
                                        <div className="text-[15px] font-semibold text-rose-700">{formatMoney(r.debt, r.currency)}</div>
                                        <div className="text-[12px] text-slate-500"><Dots items={[`з ${formatMoney(r.total_cost, r.currency)}`, r.last_paid_at && `останній платіж ${fmt(r.last_paid_at)}`]} /></div>
                                    </div>
                                    <div className="min-w-0 text-[12.5px] flex items-center gap-1.5 flex-wrap">
                                        {r.status === 'completed' && <Chip tone="danger">завершено, не доплачено</Chip>}
                                        {days == null
                                            ? <Chip tone="warn">оплат ще не було</Chip>
                                            : days > STALE
                                                ? <Chip tone="warn">без оплат {days} дн</Chip>
                                                : <span className="text-slate-500">оплата {days === 0 ? 'сьогодні' : `${days} дн тому`}</span>}
                                    </div>
                                    <div className="mt-1 md:mt-0 flex flex-wrap items-center gap-2 justify-start xl:justify-end" onClick={e => e.stopPropagation()}>
                                        {owner && <span className="w-full sm:w-auto"><Person name={owner} /></span>}
                                        <CallLink phone={r.client_phone} who="Клієнт" name={r.client_name} />
                                        <button type="button" onClick={() => navigate(`/project/${r.installation_custom_id}`)}
                                            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 inline-flex items-center gap-1.5">
                                            Відкрити <FaArrowRight size={10} />
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}
