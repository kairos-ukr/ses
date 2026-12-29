// =====================================================================
//  K-CORE · Виплати → «Позначити виплаченим» за період для всіх одразу
//
//  Період один — той, що вибрано вгорі. Кому не платили, того знімають.
//  Людина, у якої є дні без ставки, спершу не позначена: інакше ці дні
//  закрились би без грошей за них.
// =====================================================================

import React, { useState } from 'react';
import { FaCheck, FaTimes } from '../../ui/icons';

import { Btn } from '../../ui';
import { rangeText } from '../../domain/period';
import { count } from '../../domain/words';
import { uah } from '../fleet/fleetData';
import { days } from './PersonPay';

export default function PayAll({ rows, period, today, saving, onPay, onClose }) {
    const [off, setOff] = useState(() => new Set(rows.filter(r => r.pay.noRate > 0).map(r => r.x.id)));
    const [busy, setBusy] = useState(false);
    const chosen = rows.filter(r => !off.has(r.x.id));
    const sum = chosen.reduce((s, r) => s + r.total, 0);
    const toggle = (id) => setOff(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const save = async () => { setBusy(true); const ok = await onPay(chosen); setBusy(false); if (ok) onClose(); };
    return (
        <div className="bg-slate-50 border-b border-slate-200">
            <div className="px-4 sm:px-5 pt-3.5 pb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <h2 className="mr-auto text-[16px] font-bold tracking-[-0.015em] text-slate-900">Кому виплачено за {rangeText(period.from, period.to, today)}</h2>
                <Btn size="sm" variant="ghost" className="-mx-2.5" onClick={() => setOff(off.size ? new Set() : new Set(rows.map(r => r.x.id)))}>{off.size ? 'Вибрати всіх' : 'Зняти всіх'}</Btn>
            </div>
            <ul className="px-4 sm:px-5 divide-y divide-slate-200">
                {rows.map(r => (
                    <li key={r.x.id}>
                        <label className="min-h-[44px] py-1.5 flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" checked={!off.has(r.x.id)} onChange={() => toggle(r.x.id)} className="w-4 h-4 flex-shrink-0 accent-indigo-600" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[14.5px] font-semibold text-slate-900 break-words">{r.x.name}</span>
                                <span className="block text-[13px] text-slate-600">{r.pay.days.length ? days(r.pay.days.length) : 'без робочих днів'}{r.pay.noRate > 0 && <span className="font-semibold text-amber-800">{r.pay.noRate === r.pay.days.length ? ' без ставки' : `, з них без ставки ${r.pay.noRate}`}</span>}</span>
                            </span>
                            <b className="text-[14.5px] tabular-nums text-slate-900 whitespace-nowrap">{r.total ? uah(r.total) : 'без суми'}</b>
                        </label>
                    </li>
                ))}
            </ul>
            <div className="sticky z-10 bottom-[calc(env(safe-area-inset-bottom)-36px)] short:bottom-[calc(env(safe-area-inset-bottom)-20px)] lg:bottom-0 px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap gap-2">
                <Btn variant="accent" icon={FaCheck} disabled={!chosen.length || busy || saving} onClick={save}>{busy ? 'Записую…' : chosen.length ? `Виплачено ${count(chosen.length, 'людині', 'людям', 'людям')}, ${uah(sum)}` : 'Нікого не вибрано'}</Btn>
                <Btn variant="ghost" icon={FaTimes} disabled={busy} onClick={onClose}>Скасувати</Btn>
            </div>
        </div>
    );
}
