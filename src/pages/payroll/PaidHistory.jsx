// =====================================================================
//  K-CORE · Виплати → «Уже виплачено»: що, кому, коли й хто позначив
//  Період той самий, що й у «До виплати»: ЗА які дні платили, а не коли
//  (січень, оплачений у лютому, — у січні). Скасували — ці дні, км чи
//  пальне знову до виплати.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FaUndo, FaWallet } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { Dots, T, Btn, EmptyState, Skeleton, useConfirm, useToast, humanError } from '../../ui';
import { isoDay, rangeText, shiftDay } from '../../domain/period';
import { fetchAll } from '../../utils/fetchAll';
import { hasTripCosts } from '../../utils/features';
import { uah, vehicleTitle } from '../fleet/fleetData';
import { days } from './PersonPay';

export default function PaidHistory({ period, canEdit, canDelete }) {
    const toast = useToast();
    const confirm = useConfirm();
    const today = isoDay();
    const [rows, setRows] = useState(null);
    const { from, to } = period;

    const load = useCallback(async () => {
        const a = new Date(`${from}T00:00:00`).toISOString(), b = new Date(`${shiftDay(to, 1)}T00:00:00`).toISOString();
        try {
            const hasCosts = await hasTripCosts();
            const [p, k, f, l, e] = await Promise.all([
                fetchAll(() => supabase.from('pay_periods').select('*').lte('period_from', to).gte('period_to', from).order('id')),
                fetchAll(() => supabase.from('payout_requests').select('*').eq('status', 'paid').or(`and(period_to.gte.${from},period_to.lte.${to}),and(period_to.is.null,submitted_at.gte.${a},submitted_at.lt.${b})`).order('id')),
                fetchAll(() => supabase.from('vehicle_expenses').select('id, expense_date, amount, liters, reimbursed_at, reimbursed_by, employee_id, vehicle:vehicles(name, plate)').eq('paid_by', 'own').not('reimbursed_at', 'is', null).gte('expense_date', from).lte('expense_date', to).order('id')),
                hasCosts ? fetchAll(() => supabase.from('trip_costs').select('*').eq('kind', 'lodging').not('reimbursed_at', 'is', null).gte('date_from', from).lte('date_from', to).order('id')) : [],
                supabase.from('employees').select('id, name'),
            ]);
            const name = new Map((e.data || []).map(x => [x.id, x.name]));
            setRows([
                ...p.map(x => ({
                    key: `p${x.id}`, table: 'pay_periods', x, who: name.get(x.employee_id), at: x.paid_at, by: name.get(x.paid_by), sum: x.amount,
                    what: `${rangeText(x.period_from, x.period_to, today)}: ${days(x.work_days)}`,
                    more: [x.day_rate ? `ставка ${uah(x.day_rate)}` : x.note || null, x.trip_days ? `відрядження ${days(x.trip_days)}${x.per_diem_sum != null ? `, добові ${uah(x.per_diem_sum)}` : x.per_diem ? ` по ${uah(x.per_diem)}` : ''}` : null].filter(Boolean).join(' · '),
                })),
                ...k.map(x => ({ key: `k${x.id}`, table: 'payout_requests', x, who: name.get(x.employee_id), at: x.decided_at, by: name.get(x.decided_by), sum: x.amount, what: `Своє авто: ${Number(x.km).toLocaleString('uk-UA')} км`, more: x.period_from ? rangeText(x.period_from, x.period_to || x.period_from, today) : '' })),
                ...f.map(x => ({ key: `f${x.id}`, table: 'vehicle_expenses', x, who: name.get(x.employee_id), at: x.reimbursed_at, by: name.get(x.reimbursed_by), sum: x.amount, what: 'Пальне за свої гроші', more: `${rangeText(x.expense_date, x.expense_date, today)}, ${vehicleTitle(x.vehicle)}` })),
                ...l.map(x => ({ key: `l${x.id}`, table: 'trip_costs', x, who: name.get(x.employee_id), at: x.reimbursed_at, by: name.get(x.reimbursed_by), sum: x.amount, what: 'Проживання', more: [rangeText(x.date_from, x.date_to, today), x.installation_custom_id ? `СЕС-${x.installation_custom_id}` : null, x.note].filter(Boolean).join(', ') })),
            ].sort((u, v) => String(v.at).localeCompare(String(u.at))));
        } catch (err) { toast(humanError(err), 'error'); setRows([]); }
    }, [from, to, today, toast]);
    useEffect(() => { setRows(null); load(); }, [load]);

    const undo = async (r) => {
        const ok = await confirm({ title: 'Скасувати виплату?', message: `${r.who || 'Працівник'}: ${r.what}. Це знову стане «до виплати».`, confirmLabel: 'Скасувати виплату' });
        if (!ok) return;
        const { error } = r.table === 'pay_periods' ? await supabase.from('pay_periods').delete().eq('id', r.x.id)
            : r.table === 'payout_requests' ? await supabase.from('payout_requests').update({ status: 'submitted', decided_at: null, decided_by: null }).eq('id', r.x.id)
                : await supabase.from(r.table).update({ reimbursed_at: null, reimbursed_by: null }).eq('id', r.x.id);
        if (error) { toast(humanError(error), 'error'); return; }
        toast('Виплату скасовано');
        load();
    };

    const total = useMemo(() => (rows || []).reduce((s, r) => s + (Number(r.sum) || 0), 0), [rows]);

    return (
        <section className={`${T.card} overflow-hidden`}>
            {rows === null ? <Skeleton rows={6} /> : !rows.length ? <EmptyState icon={FaWallet} title="За цей період виплат не позначали" /> : <>
                <div className="px-4 sm:px-5 pt-4 pb-1 text-[14px] text-slate-700">Виплачено за {rangeText(from, to, today)}: <b className="text-slate-900 tabular-nums">{uah(total)}</b></div>
                <ul className="divide-y divide-slate-200/70">
                    {rows.map(r => (
                        <li key={r.key} className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                            <div className="min-w-0 flex-1 basis-[240px]">
                                <div className="text-[14.5px] font-semibold text-slate-900 break-words">{r.who || 'Працівник'}</div>
                                <div className="text-[13px] text-slate-700 break-words"><Dots items={[r.what, r.more]} /></div>
                                <div className="text-[12.5px] text-slate-500">виплачено {new Date(r.at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}{r.by ? `, записано: ${r.by}` : ''}</div>
                            </div>
                            <b className="text-[15px] tabular-nums text-slate-900">{r.sum != null ? uah(r.sum) : 'без суми'}</b>
                            {(r.table === 'pay_periods' ? canDelete : canEdit) && <Btn size="sm" variant="ghost" icon={FaUndo} onClick={() => undo(r)}>Скасувати</Btn>}
                        </li>
                    ))}
                </ul>
            </>}
        </section>
    );
}
