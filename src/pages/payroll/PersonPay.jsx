// =====================================================================
//  K-CORE · Виплати → одна людина: з чого складається сума
//
//  Дні за ставкою того дня (сама ставка — у «Ставках»); кожне
//  відрядження окремо — скільки днів, які добові
//  саме цій людині, проживання; км на своєму авто; пальне за свої.
//  Усе міняється на місці. Унизу — «Виплачено»: що саме заплатили,
//  видно до натискання, зайве можна зняти.
//  r — рядок з PayrollPage; act — дії (запис і перечитування там же).
// =====================================================================

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaCheck, FaPlus, FaTimes, FaTrash, FaUsers } from '../../ui/icons';

import { Dots, T, Btn, Chip, IconBtn, Segmented, Switch } from '../../ui';
import { PhotoThumbs } from '../../ui/MediaViewer';
import { rangeText } from '../../domain/period';
import { count } from '../../domain/words';
import { numOf, uah, vehicleTitle } from '../fleet/fleetData';

export const days = (n) => count(n, 'день', 'дні', 'днів');
const digits = (v) => v.replace(/[^\d.,]/g, '');
const km = (n) => `${(Math.round(Number(n || 0) * 10) / 10).toLocaleString('uk-UA')} км`;
const Line = ({ title, sub, sum, children }) => (
    <div className="px-4 sm:px-5 py-3.5">
        <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold text-slate-900 leading-snug break-words">{title}</div>
                {sub && <div className="text-[13px] text-slate-600 leading-snug break-words"><Dots text={sub} /></div>}
            </div>
            {sum != null && <b className="text-[15px] text-slate-900 tabular-nums whitespace-nowrap">{sum}</b>}
        </div>
        {children}
    </div>
);

/** Число, що записується, коли вийшли з поля, — і лише якщо справді змінили */
export function Amount({ value, onSave, label, unit, disabled, placeholder }) {
    const [v, setV] = useState(null);       // null — не редагують, показуємо записане
    const shown = value == null ? '' : String(value);
    const commit = () => {
        if (v == null) return;
        const next = v === '' ? null : numOf(v);
        setV(null);
        if (next !== (value == null ? null : Number(value))) onSave(next);
    };
    return (
        <label className="inline-flex items-center gap-2 text-[13.5px] text-slate-700">
            <input inputMode="decimal" disabled={disabled} aria-label={label} placeholder={placeholder} value={v ?? shown} onFocus={e => e.target.select()}
                onChange={e => setV(digits(e.target.value))} onBlur={commit}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setV(null); }}
                className={`${T.input} !w-24 text-right tabular-nums`} />
            {unit}
        </label>
    );
}

function LodgingForm({ trip, mates, onSave, onCancel }) {
    const [f, setF] = useState({ amount: '', paid_by: 'own', from: trip.from, to: trip.visit.to, note: '', split: false });
    const [busy, setBusy] = useState(false);
    const set = (p) => setF(x => ({ ...x, ...p }));
    const n = numOf(f.amount);
    const all = f.split && mates.length > 0 && f.paid_by === 'company';
    const save = async () => { if (!n || busy) return; setBusy(true); const ok = await onSave({ ...f, amount: n, split: all }); setBusy(false); if (ok) onCancel(); };
    return (
        <div className="mt-3 rounded-lg border border-slate-300 bg-white p-3 space-y-3" onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <label className="inline-flex items-center gap-2 text-[13.5px] text-slate-700">Проживання
                    <input autoFocus inputMode="decimal" value={f.amount} onChange={e => set({ amount: digits(e.target.value) })} onKeyDown={e => { if (e.key === 'Enter') save(); }} placeholder="сума" className={`${T.input} !w-28 text-right tabular-nums`} /> ₴</label>
                <Segmented value={f.paid_by} onChange={v => set({ paid_by: v })} options={[{ value: 'own', label: 'Платив сам' }, { value: 'company', label: 'Платила компанія' }]} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-slate-700">
                <label className="inline-flex items-center gap-2">з <input type="date" value={f.from} max={f.to} onChange={e => e.target.value && set({ from: e.target.value })} className={`${T.input} !w-auto`} /></label>
                <label className="inline-flex items-center gap-2">по <input type="date" value={f.to} min={f.from} onChange={e => e.target.value && set({ to: e.target.value })} className={`${T.input} !w-auto`} /></label>
                <input value={f.note} onChange={e => set({ note: e.target.value })} placeholder="Де жили, якщо треба" aria-label="Примітка" className={`${T.input} flex-1 min-w-[160px]`} />
            </div>
            {f.paid_by === 'company' && mates.length > 0 && (
                <div className="flex items-center gap-3">
                    <Switch on={f.split} label="Поділити на всю бригаду" onClick={() => set({ split: !f.split })} />
                    <span className="text-[13.5px] text-slate-700">Поділити на всіх {mates.length + 1}{n > 0 && f.split ? `, по ${uah(n / (mates.length + 1))}` : ''}</span>
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <Btn variant="accent" icon={FaCheck} disabled={!n || busy || f.from > f.to} onClick={save}>{busy ? 'Записую…' : 'Записати'}</Btn>
                <Btn variant="ghost" onClick={onCancel}>Скасувати</Btn>
            </div>
        </div>
    );
}

function Lodging({ c, today, canEdit, onRemove }) {
    const paid = !!c.reimbursed_at;
    return (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-h-[36px] text-[13.5px]">
            <span className="min-w-0 flex-1 basis-[180px] text-slate-700 break-words">Проживання {rangeText(c.date_from, c.date_to, today)}{c.note ? `, ${c.note}` : ''}</span>
            {c.paid_by === 'company' ? <span className="text-slate-500">платила компанія</span> : paid ? <Chip tone="ok">повернуто</Chip> : null}
            <b className={`tabular-nums ${c.paid_by === 'company' || paid ? 'text-slate-500 font-semibold' : 'text-slate-900'}`}>{uah(c.amount)}</b>
            {canEdit && !paid && <IconBtn icon={FaTrash} label="Прибрати проживання" className="hover:!text-rose-600 -mr-2" onClick={() => onRemove(c)} />}
        </li>
    );
}

function Trip({ t, r, period, today, canEdit, hasCosts, perDiem, act }) {
    const [adding, setAdding] = useState(false);
    const v = t.visit;
    const mates = act.matesOf(r, t);
    const place = [v.rows[0].title, v.rows[0].place].filter(Boolean).join(', ');
    return (
        <Line title={`Відрядження: ${place}`} sum={uah(t.sum)}
            sub={<>{rangeText(t.from, t.to, today)}, {t.days.length ? `${t.from < period.from || t.to > period.to ? 'у цьому періоді ' : ''}${days(t.days.length)}` : 'усі дні вже виплачено'}{t.paidDays > 0 && t.days.length > 0 ? `, ще ${t.paidDays} уже виплачено` : ''}{!hasCosts && t.days.length > 0 ? ` × ${uah(t.rate)} добових` : ''}</>}>
            {hasCosts && (
                <>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                        <Amount value={t.own ? Number(t.own.amount) : perDiem} disabled={!canEdit} unit="₴ добових за день" label={`Добові: ${r.x.name}, ${place}`} onSave={(n) => act.setPerDiem(r, t, { amount: n })} />
                        <label className="inline-flex items-center gap-2 min-h-[36px] text-[13.5px] text-slate-700 cursor-pointer">
                            <input type="checkbox" disabled={!canEdit} checked={t.weekends} onChange={e => act.setPerDiem(r, t, { with_weekends: e.target.checked })} className="w-4 h-4 accent-indigo-600" /> і за вихідні між днями
                        </label>
                        {t.own && canEdit && mates.length > 0 && <Btn size="sm" icon={FaUsers} onClick={() => act.sameForAll(r, t, mates)}>Так само всім на цьому об'єкті ({mates.length})</Btn>}
                    </div>
                    {t.lodging.length > 0 && <ul className="mt-2 divide-y divide-slate-200/70 border-t border-slate-200/80">{t.lodging.map(c => <Lodging key={c.id} c={c} today={today} canEdit={canEdit} onRemove={act.removeCost} />)}</ul>}
                    {canEdit && (adding ? <LodgingForm trip={t} mates={mates} onCancel={() => setAdding(false)} onSave={(f) => act.addLodging(r, t, f, mates)} />
                        : <Btn size="sm" variant="ghost" icon={FaPlus} className="mt-1.5 -ml-2.5" onClick={() => setAdding(true)}>Проживання</Btn>)}
                </>
            )}
        </Line>
    );
}

export default function PersonPay({ r, period, today, canEdit, hasCosts, perDiem, saving, act }) {
    const { pay } = r;
    const [paying, setPaying] = useState(false);
    const [skip, setSkip] = useState(() => new Set());       // що зняли з виплати
    const [busy, setBusy] = useState(false);
    const [rejecting, setRejecting] = useState(null);

    const parts = [
        (pay.days.length > 0 || pay.perDiemSum > 0) && { key: 'days', label: `${days(pay.days.length)} на об'єктах${pay.noRate ? `, з них без ставки ${pay.noRate}` : ''}${pay.tripDays ? `, добові за ${days(pay.tripDays)}` : ''}`, sum: pay.wage + pay.perDiemSum },
        pay.lodgingSum > 0 && { key: 'lodging', label: 'Проживання', sum: pay.lodgingSum },
        r.kmSum > 0 && { key: 'km', label: `Своє авто, ${km(r.km.reduce((s, x) => s + Number(x.km || 0), 0))}`, sum: r.kmSum },
        r.fuelSum > 0 && { key: 'fuel', label: 'Пальне за свої гроші', sum: r.fuelSum },
    ].filter(Boolean);
    const chosen = parts.filter(p => !skip.has(p.key));
    const sum = chosen.reduce((s, p) => s + p.sum, 0);
    const pay_ = async () => { setBusy(true); const ok = await act.pay(r, new Set(chosen.map(p => p.key))); setBusy(false); if (ok) setPaying(false); };

    return (
        <div className="bg-slate-50 border-t border-slate-200">
            <div className="divide-y divide-slate-200">
                <Line title="Робочі дні" sum={pay.wage ? uah(pay.wage) : '—'}
                    sub={<>{pay.days.length ? days(pay.days.length) : 'немає неоплачених'}{pay.paidDays > 0 ? `, ще ${pay.paidDays} уже виплачено` : ''}</>}>
                    <ul className="mt-1 text-[13.5px]">
                        {pay.wageParts.map(w => (
                            <li key={w.from} className={`py-0.5 ${w.rate == null ? 'font-semibold text-amber-800' : 'text-slate-700'}`}>
                                {pay.wageParts.length > 1 ? `${rangeText(w.from, w.to, today)}: ` : ''}{w.rate == null ? `${days(w.days)} без ставки` : `${days(w.days)} × ${uah(w.rate)}${pay.wageParts.length > 1 ? ` = ${uah(w.sum)}` : ''}`}
                            </li>
                        ))}
                    </ul>
                    <Link to={`/employees?tab=rates&p=${r.x.id}`} className="mt-1 inline-flex items-center min-h-[32px] text-[13.5px] font-semibold text-indigo-700 hover:underline">{pay.noRate ? 'Внести ставку' : 'Ставки'}</Link>
                </Line>

                {pay.trips.map(t => <Trip key={`${t.visit.key}-${t.from}`} t={t} r={r} period={period} today={today} canEdit={canEdit} hasCosts={hasCosts} perDiem={perDiem} act={act} />)}

                {pay.unmarked.length > 0 && (
                    <div className="px-4 sm:px-5 py-3.5 bg-amber-50 space-y-2.5">
                        {pay.unmarked.map(u => (
                            <div key={`${u.visit.key}-${u.days[0]}`} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                <p className="min-w-0 flex-1 basis-[240px] text-[13.5px] text-amber-950 break-words"><b>{u.visit.rows[0].title}, {rangeText(u.days[0], u.days[u.days.length - 1], today)}</b>: {days(u.days.length)} без позначки «відрядження», добових немає</p>
                                {canEdit && <Btn size="sm" onClick={() => act.markTrip(u)}>Це відрядження</Btn>}
                            </div>
                        ))}
                    </div>
                )}

                {pay.lodgingLoose.length > 0 && (
                    <Line title="Проживання" sum={uah(pay.lodgingLoose.reduce((s, c) => s + Number(c.amount), 0))}>
                        <ul className="mt-1">{pay.lodgingLoose.map(c => <Lodging key={c.id} c={c} today={today} canEdit={canEdit} onRemove={act.removeCost} />)}</ul>
                    </Line>
                )}

                {(r.km.length > 0 || r.kmPending) && (
                    <Line title="Своє авто" sum={r.km.length ? uah(r.kmSum) : null} sub={r.kmPending ? `${km(r.kmPending.km)} ще не подано на оплату, з ${rangeText(r.kmPending.from, r.kmPending.from, today)}` : null}>
                        {r.km.length > 0 && (
                            <ul className="mt-1 divide-y divide-slate-200/70">
                                {r.km.map(x => (
                                    <li key={x.id} className="py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13.5px]">
                                        <span className="min-w-0 flex-1 basis-[200px] text-slate-700 break-words">{x.period_from ? `${rangeText(x.period_from, x.period_to || x.period_from, today)}, ` : ''}{km(x.km)}{x.rate != null ? ` × ${Number(x.rate).toLocaleString('uk-UA')} ₴` : ', ставки за км немає'}{x.note ? `, ${x.note}` : ''}</span>
                                        <span className="tabular-nums font-semibold">{uah(x.amount)}</span>
                                        {canEdit && rejecting?.id !== x.id && <Btn size="sm" variant="ghost" onClick={() => setRejecting({ id: x.id, note: '' })}>Відхилити</Btn>}
                                        {rejecting?.id === x.id && (
                                            <span className="w-full flex flex-wrap gap-2">
                                                <input autoFocus value={rejecting.note} onChange={e => setRejecting({ id: x.id, note: e.target.value })} placeholder="Чому (людина побачить)" className={`${T.input} flex-1 min-w-[180px]`} />
                                                <Btn variant="danger" onClick={async () => { await act.rejectKm(x, rejecting.note.trim()); setRejecting(null); }}>Відхилити</Btn>
                                                <Btn variant="ghost" onClick={() => setRejecting(null)}>Скасувати</Btn>
                                            </span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Line>
                )}

                {r.fuel.length > 0 && (
                    <Line title="Пальне за свої гроші" sum={uah(r.fuelSum)}>
                        <ul className="mt-1 divide-y divide-slate-200/70">
                            {r.fuel.map(x => (
                                <li key={x.id} className="py-1.5 text-[13.5px]">
                                    <span className="flex items-baseline gap-3"><span className="min-w-0 flex-1 text-slate-700 break-words">{rangeText(x.expense_date, x.expense_date, today)}, {vehicleTitle(x.vehicle)}{x.liters ? `, ${Number(x.liters).toLocaleString('uk-UA')} л` : ''}</span><span className="tabular-nums font-semibold">{uah(x.amount)}</span></span>
                                    {x.receipt_urls?.length > 0 && <PhotoThumbs photos={x.receipt_urls} fileIds={x.receipt_fids} className="mt-1.5 grid grid-cols-5 sm:grid-cols-10 gap-1.5" size={160} />}
                                </li>
                            ))}
                        </ul>
                    </Line>
                )}
            </div>

            {canEdit && parts.length > 0 && (
                <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-white">
                    {!paying ? <Btn variant="accent" icon={FaCheck} onClick={() => { setSkip(new Set()); setPaying(true); }}>Позначити виплаченим</Btn> : (
                        <div className="space-y-3">
                            <p className="text-[14px] font-semibold text-slate-900">Що виплачено за {rangeText(period.from, period.to, today)}</p>
                            <ul className="space-y-1">
                                {parts.map(p => (
                                    <li key={p.key}>
                                        <label className="min-h-[36px] flex items-center gap-3 text-[14px] text-slate-800 cursor-pointer max-w-[520px]">
                                            <input type="checkbox" checked={!skip.has(p.key)} onChange={() => setSkip(s => { const n = new Set(s); if (n.has(p.key)) n.delete(p.key); else n.add(p.key); return n; })} className="w-4 h-4 accent-indigo-600" />
                                            <span className="min-w-0 flex-1 break-words">{p.label}</span>
                                            <span className="tabular-nums font-semibold">{p.key === 'days' && !p.sum ? 'без суми' : uah(p.sum)}</span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                            <div className="flex flex-wrap gap-2">
                                <Btn variant="accent" icon={FaCheck} disabled={!chosen.length || busy || saving} onClick={pay_}>{busy ? 'Записую…' : sum ? `Виплачено ${uah(sum)}` : 'Записати дні як оплачені'}</Btn>
                                <Btn variant="ghost" icon={FaTimes} onClick={() => setPaying(false)}>Скасувати</Btn>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
