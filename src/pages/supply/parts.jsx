// =====================================================================
//  K-CORE · Маршрут матеріалів — спільні частини вигляду
//
//  StateChip   — стан позиції тими самими словами на всіх сторінках
//  SupplyRoute — смуга об'єкта: Специфікація → Докупити → Зібрати → Видано
//  KitPanel    — комплект одним списком з обох складів: відкласти / видати.
//                Відкривається на місці; спершу видно, що й скільки, і лише
//                потім «Провести». Усе видане за раз має один номер ВН-…
// =====================================================================

import React, { useMemo, useState } from 'react';
import {
    FaClipboardList, FaShoppingCart, FaBoxOpen, FaCheck, FaLock, FaArrowUp, FaTimes, FaPrint, FaTruck,
} from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { T, Btn, Chip, useToast, humanError, num } from '../../ui';
import { lineState, planKit, tripLabel, phaseInfo } from '../../domain/supply';
import { generateDeliveryNoteNumber } from '../../utils/deliveryNote';
import DeliveryNoteModal from '../DeliveryNoteModal';

export const posWord = (n) => {
    const a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return 'позиція';
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'позиції';
    return 'позицій';
};
export const objWord = (n) => {
    const a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return "об'єкт";
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "об'єкти";
    return "об'єктів";
};

export const StateChip = ({ state }) => { const s = lineState(state); return <Chip tone={s.tone}>{s.label}</Chip>; };

/** «їдуть завтра» або група об'єкта */
export const PhaseChip = ({ o, today }) => (o.phase === 'trip'
    ? <Chip tone="accent" icon={FaTruck}>їдуть {tripLabel(o.visit.date, today)}</Chip>
    : <Chip tone="neutral">{phaseInfo(o.phase).label}</Chip>);

/* ---------------------------------------------------------------------
 *  СМУГА МАРШРУТУ. Кроки — це й фільтр позицій, коли є onPick
 * ------------------------------------------------------------------- */

const STEP_TONE = {
    ok: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    accent: 'bg-indigo-50 border-indigo-200 text-indigo-800',
    danger: 'bg-rose-50 border-rose-200 text-rose-800',
    idle: 'bg-slate-50 border-slate-200 text-slate-500',
};

export function routeSteps(o) {
    const c = o.counts;
    const has = c.all > 0;
    return [
        { key: 'all', icon: FaClipboardList, label: 'Специфікація', value: has ? `${c.all} ${posWord(c.all)}` : 'немає', tone: has ? 'ok' : (['early', 'hold', 'closed'].includes(o.phase) ? 'idle' : 'danger') },
        { key: 'buy', icon: FaShoppingCart, label: 'Докупити', value: !has ? '—' : c.buy ? `${c.buy} ${posWord(c.buy)}` : c.way ? `в дорозі ${c.way}` : 'нічого', tone: !has ? 'idle' : c.buy ? (o.phase === 'closed' ? 'idle' : 'danger') : 'ok' },
        { key: 'give', icon: FaBoxOpen, label: 'Взяти зі складу', value: !has ? '—' : c.give ? `${c.give} ${posWord(c.give)}` : 'нічого', tone: has && c.give ? 'accent' : has ? 'ok' : 'idle' },
        { key: 'done', icon: FaCheck, label: 'Видано', value: has ? `${c.done} з ${c.all}` : '—', tone: has && c.done === c.all ? 'ok' : 'idle' },
    ];
}

export function SupplyRoute({ o, picked = null, onPick }) {
    return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5">
            {routeSteps(o).map(s => {
                const on = picked === s.key;
                const Tag = onPick ? 'button' : 'div';
                return (
                    <Tag key={s.key} {...(onPick ? { type: 'button', onClick: () => onPick(on ? 'all' : s.key), 'aria-pressed': on } : {})}
                        className={`rounded-lg border px-3 py-2 text-left flex items-center gap-2.5 min-w-0 min-h-[48px] ${STEP_TONE[s.tone]} ${onPick ? 'transition-shadow hover:shadow-sm' : ''} ${on ? 'ring-2 ring-indigo-500' : ''}`}>
                        <s.icon size={13} className="flex-shrink-0 opacity-70" />
                        <span className="min-w-0">
                            <span className="block text-[12px] font-medium leading-tight">{s.label}</span>
                            <b className="block text-[13.5px] font-bold leading-tight tabular-nums break-words">{s.value}</b>
                        </span>
                    </Tag>
                );
            })}
        </div>
    );
}

/* ---------------------------------------------------------------------
 *  КОМПЛЕКТ
 * ------------------------------------------------------------------- */

const MODES = {
    reserve: { title: 'Відкласти під об\'єкт', run: 'Відкласти', done: 'Відкладено', icon: FaLock, variant: 'accent', rpc: 'reserve_for_object' },
    issue: { title: 'Видати на об\'єкт', run: 'Видати', done: 'Видано', icon: FaArrowUp, variant: 'ok', rpc: 'issue_to_object' },
};

/**
 * o — об'єкт з domain/supply; stock — supply.stock; mode — 'reserve' | 'issue'.
 * Позиції проводяться по одній: не пройшла одна — решта лишається проведеною,
 * а біля проблемної видно причину.
 */
export function KitPanel({ o, stock, mode, onClose, onDone }) {
    const cfg = MODES[mode];
    const { employee } = useAuth();
    const toast = useToast();
    const [steps, setSteps] = useState(() => planKit(o.lines, stock, mode).map(s => ({ ...s, value: String(num(s.qty)).replace(/\s/g, '') })));
    const [busy, setBusy] = useState(false);
    const [finished, setFinished] = useState(false);
    const [note, setNote] = useState(null);       // накладна після видачі
    const [noteOpen, setNoteOpen] = useState(false);

    const patch = (key, p) => setSteps(list => list.map(s => (s.key === key ? { ...s, ...p } : s)));
    const qtyOf = (s) => Number(String(s.value).replace(',', '.')) || 0;
    const chosen = steps.filter(s => s.on && !s.result?.ok);
    const bad = chosen.some(s => !(qtyOf(s) > 0) || qtyOf(s) > s.max + 1e-9);

    const groups = useMemo(() => {
        const m = new Map();
        steps.forEach(s => { if (!m.has(s.whId)) m.set(s.whId, { name: s.whName, rows: [] }); m.get(s.whId).rows.push(s); });
        return [...m.values()].sort((a, b) => b.rows.length - a.rows.length);
    }, [steps]);

    const run = async () => {
        if (!chosen.length || bad || busy) return;
        setBusy(true);
        const results = new Map(), moved = [];
        try {
            const number = mode === 'issue' ? await generateDeliveryNoteNumber() : null;
            for (const s of chosen) {
                const args = { p_installation: o.id, p_warehouse: s.whId, p_nomenclature: s.nomId, p_qty: qtyOf(s), p_emp: employee?.id ?? null };
                // eslint-disable-next-line no-await-in-loop
                const { data, error } = await supabase.rpc(cfg.rpc, mode === 'reserve' ? { ...args, p_spec_item: s.specItemId } : { ...args, p_reason: null });
                if (error || data?.ok === false) results.set(s.key, { ok: false, msg: error ? humanError(error) : data.message });
                else { results.set(s.key, { ok: true }); if (data?.movement_id) moved.push(data.movement_id); }
            }
            if (number && moved.length) {
                const { error } = await supabase.from('stock_movements').update({ reference_document: number }).in('id', moved);
                if (error) toast(`Видано, але номер накладної не записався: ${humanError(error)}`, 'warning');
            }
            const ok = chosen.filter(s => results.get(s.key)?.ok);
            const failed = chosen.length - ok.length;
            if (mode === 'issue' && ok.length) {
                setNote({
                    number, date: new Date().toISOString(), kind: 'issue', buyerName: `Об’єкт «${o.name}»`, buyerPhone: null, buyerId: null,
                    objectLabel: `«${o.name}» #${o.id}`, warehouseName: [...new Set(ok.map(s => s.whName))].join(', '), responsibleName: employee?.name || null,
                    currency: null, exchangeRate: null, notes: null,
                    items: ok.map(s => ({ name: s.name, sku: s.sku, unit: s.unit, qty: qtyOf(s), price: null })),
                });
            }
            toast(failed ? `${cfg.done}: ${ok.length}, не вдалося ${failed} — причина біля позиції` : `${cfg.done}: ${ok.length} ${posWord(ok.length)}`, failed ? 'warning' : 'success');
            setFinished(!failed);
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setSteps(list => list.map(s => (results.has(s.key) ? { ...s, result: results.get(s.key) } : s)));
            setBusy(false);
            if ([...results.values()].some(r => r.ok)) onDone?.();
        }
    };

    if (!steps.length) return null;

    return (
        <div data-hold-update={finished ? undefined : ''} className="rounded-xl border border-indigo-200 bg-white overflow-hidden">
            <div className="px-3 py-2.5 bg-indigo-50/60 border-b border-indigo-100 flex items-center gap-2">
                <cfg.icon size={12} className="text-indigo-600 flex-shrink-0" />
                <b className="text-[13.5px] text-slate-900">{cfg.title}</b>
            </div>

            <div className="max-h-[52vh] overflow-y-auto">
                {groups.map(g => (
                    <div key={g.name}>
                        <div className="px-3 pt-2.5 pb-1 text-[12px] font-semibold text-slate-500">Склад «{g.name}»</div>
                        <ul className="divide-y divide-slate-200/70">
                            {g.rows.map(s => (
                                <li key={s.key} className="px-3 py-2 flex items-center gap-2.5">
                                    <input type="checkbox" checked={s.on} disabled={busy || s.result?.ok} aria-label={s.name}
                                        onChange={() => patch(s.key, { on: !s.on })} className="w-5 h-5 accent-indigo-600 flex-shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <div className={`text-[13px] font-semibold break-words leading-snug ${s.on ? 'text-slate-900' : 'text-slate-500'}`}>{s.name}</div>
                                        {s.rival && (
                                            <div className="text-[12px] text-amber-800 break-words">
                                                раніше потрібно: {(s.ahead || []).map(a => `СЕС-${a.id} ${a.name}`).slice(0, 2).join(', ') || 'іншому об\'єкту'}
                                                {(s.ahead || []).length > 2 ? ` і ще ${s.ahead.length - 2}` : ''}
                                            </div>
                                        )}
                                        {s.result && !s.result.ok && <div className="text-[12px] font-semibold text-rose-700 break-words">{s.result.msg}</div>}
                                    </div>
                                    {s.result?.ok ? <Chip tone="ok" icon={FaCheck}>{num(qtyOf(s))} {s.unit}</Chip> : (
                                        <label className="flex items-center gap-1.5 flex-shrink-0">
                                            <input type="number" min="0" max={s.max} step="any" inputMode="decimal" value={s.value} disabled={busy || !s.on}
                                                aria-label={`Кількість: ${s.name}`} onChange={e => patch(s.key, { value: e.target.value })}
                                                className={`${T.input} !w-[76px] !px-2 text-right font-bold tabular-nums ${s.on && (!(qtyOf(s) > 0) || qtyOf(s) > s.max + 1e-9) ? '!border-rose-400 !bg-rose-50' : ''}`} />
                                            <span className="text-[12px] text-slate-500 w-10 break-words leading-tight">{s.unit}</span>
                                        </label>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>

            <div className="px-3 py-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-end gap-2">
                {bad && <span className="text-[12.5px] font-semibold text-rose-700 mr-auto">Кількість має бути більшою за 0 і не більшою, ніж треба</span>}
                {note && <Btn variant="outline" icon={FaPrint} onClick={() => setNoteOpen(true)}>Накладна {note.number}</Btn>}
                <Btn variant="ghost" onClick={onClose} disabled={busy}>{finished ? 'Закрити' : 'Скасувати'}</Btn>
                {!finished && (
                    <Btn variant={cfg.variant} icon={cfg.icon} onClick={run} disabled={busy || bad || !chosen.length}>
                        {busy ? 'Проводимо…' : `${cfg.run} · ${chosen.length}`}
                    </Btn>
                )}
            </div>
            <DeliveryNoteModal isOpen={noteOpen} onClose={() => setNoteOpen(false)} doc={note} />
        </div>
    );
}

/** Рядок «перевірте»: уже видали щось схоже замість того, що в специфікації */
export const SimilarNote = ({ list, className = '' }) => (list?.length ? (
    <div className={`text-[12px] text-amber-800 break-words leading-snug ${className}`}>
        Уже видали схоже: {list.slice(0, 2).map(s => `${s.name} —\u00a0${num(s.qty)}\u00a0${s.unit}`).join('; ')}{list.length > 2 ? ` і ще ${list.length - 2}` : ''}
    </div>
) : null);

/** Помилка завантаження: видно, що сталось, і є кнопка */
export const LoadError = ({ error, onRetry }) => (
    <div className={`${T.card} p-5 flex flex-wrap items-center gap-3`}>
        <FaTimes className="text-rose-500" />
        <span className="text-[13.5px] text-slate-700 flex-1 min-w-[200px]">Не вдалося завантажити: {humanError(error)}</span>
        <Btn onClick={onRetry}>Спробувати ще раз</Btn>
    </div>
);
