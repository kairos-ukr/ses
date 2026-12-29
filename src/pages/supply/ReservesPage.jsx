// =====================================================================
//  K-CORE · Склад · «Резерви» — усе відкладене в одному місці
//
//  За ким лежить (об'єкт чи клієнт), що, скільки, де і скільки днів.
//  Зверху — те, що варто переглянути: об'єкт завершено чи призупинено
//  або резерв довго лежить, а виїзду в графіку немає. Програма нічого
//  не знімає сама. Поставити новий резерв — з «Залишків» або «Об'єктів».
// =====================================================================

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaLock, FaHardHat, FaUserTie, FaShoppingCart, FaExclamationTriangle, FaChevronRight } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, Chip, EmptyState, Skeleton, useToast, humanError, num } from '../../ui';
import { r3, reserveIssue, tripLabel } from '../../domain/supply';
import { SellFromReserve } from '../ClientDeals';
import { LoadError, posWord } from './parts';

const daysSince = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

export default function ReservesPage({ supply, raw, loading, error, reload, search = '' }) {
    const { can, employee } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const canStock = can('stock', 'edit') || can('provisioning', 'edit');
    const [ask, setAsk] = useState(null);
    const [sell, setSell] = useState(null);
    const [busy, setBusy] = useState(false);

    const groups = useMemo(() => {
        if (!supply) return [];
        const people = new Map((raw.employees || []).map(e => [e.id, e.name]));
        const wh = new Map((raw.warehouses || []).map(w => [w.id, w.name]));
        const m = new Map();
        (raw.reservations || []).forEach(r => {
            const left = r3(Number(r.reserved_quantity) - Number(r.released_quantity));
            if (!(left > 0)) return;
            const o = r.installation_custom_id ? supply.byId.get(r.installation_custom_id) : null;
            const key = r.installation_custom_id ? `o${r.installation_custom_id}` : `c${r.client_id}`;
            if (!m.has(key)) {
                m.set(key, {
                    key, o, client: r.installation_custom_id ? null : r.client,
                    // Об'єкта немає серед робочих і завершених — його скасовано чи втрачено
                    title: o ? o.name : r.installation_custom_id ? `Об'єкт СЕС-${r.installation_custom_id}` : (r.client?.company_name || r.client?.name || 'Клієнт'), rows: [],
                });
            }
            const info = supply.nom.get(r.nomenclature_id);
            const days = daysSince(r.reserved_at || r.created_at);
            m.get(key).rows.push({
                ...r, left, days, name: info?.name || `Позиція #${r.nomenclature_id}`, unit: info?.unit || 'шт', where: wh.get(r.warehouse_id) || 'склад', author: people.get(r.created_by),
                issue: r.installation_custom_id ? reserveIssue({ status: o ? o.status : 'cancelled', days, hasVisit: !!o?.visit }) : null,
                nom: { name: info?.name, unit: { name: info?.unit || 'шт' } }, warehouse: { name: wh.get(r.warehouse_id) },
            });
        });
        const q = search.trim().toLowerCase();
        return [...m.values()].map(g => ({ ...g, issue: g.rows.find(r => r.issue)?.issue || null }))
            .filter(g => !q || g.title.toLowerCase().includes(q) || g.key.includes(q) || g.rows.some(r => r.name.toLowerCase().includes(q)))
            .sort((a, b) => Number(!!b.issue) - Number(!!a.issue) || String(a.o?.visit?.date || '9999').localeCompare(String(b.o?.visit?.date || '9999')) || a.title.localeCompare(b.title, 'uk'));
    }, [supply, raw, search]);

    const release = async (g, rows) => {
        setBusy(true);
        let bad = null;
        for (const r of rows) {
            // eslint-disable-next-line no-await-in-loop
            const { data, error: e } = await supabase.rpc('release_reservation', { p_reservation_id: r.id, p_qty: null, p_emp: employee?.id ?? null });
            if (e || data?.ok === false) bad = e ? humanError(e) : data.message;
        }
        setBusy(false);
        setAsk(null);
        toast(bad || 'Резерв знято — товар знову вільний', bad ? 'error' : 'success');
        reload();
    };

    if (error && !supply) return <LoadError error={error} onRetry={reload} />;
    if (loading) return <div className={T.card}><Skeleton rows={6} /></div>;

    const check = groups.filter(g => g.issue).length;

    return (
        <div className="max-w-[1300px] w-full space-y-3">
            {groups.length > 0 && (
                <p className="text-[13.5px] text-slate-700">
                    <Dots items={[<>Відкладено для <b>{groups.length}</b> {groups.length === 1 ? 'отримувача' : 'отримувачів'}</>, check > 0 && <span className="text-amber-800">варто переглянути <b>{check}</b></span>]} />
                </p>
            )}
            {groups.length === 0 ? (
                <div className={T.card}><EmptyState icon={FaLock} title="Нічого не відкладено" hint="Відкласти товар під об'єкт або клієнта можна в «Об'єктах», «Виїздах» чи «Залишках»." /></div>
            ) : groups.map(g => (
                <section key={g.key} className={`${T.card} overflow-hidden ${g.issue ? 'border-amber-300' : ''}`}>
                    <div className="px-3.5 py-3 flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-slate-200/80">
                        {g.client ? <FaUserTie size={14} className="mt-1 text-sky-600 flex-shrink-0" /> : <FaHardHat size={14} className="mt-1 text-indigo-600 flex-shrink-0" />}
                        <div className="min-w-0 flex-1 basis-[200px]">
                            <div className="text-[14.5px] font-bold text-slate-900 leading-snug break-words">{g.title}</div>
                            <div className="text-[12.5px] text-slate-500 break-words">
                                <Dots items={g.client ? ['клієнт', g.client.phone]
                                    : [g.o && `СЕС-${g.o.id}`, g.o?.visit ? `їдуть ${tripLabel(g.o.visit.date, supply.today)}` : g.o && 'виїзду в графіку немає', g.o?.manager]} />
                            </div>
                            {g.issue && <div className="mt-1"><Chip tone="warn" icon={FaExclamationTriangle}>{g.issue}</Chip></div>}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {canStock && g.rows.length > 1 && (ask === g.key ? (<>
                                <span className="text-[12.5px] font-semibold text-rose-700">Зняти все: {g.rows.length} {posWord(g.rows.length)}?</span>
                                <Btn size="sm" variant="danger" disabled={busy} onClick={() => release(g, g.rows)}>Так, зняти</Btn>
                                <Btn size="sm" variant="ghost" disabled={busy} onClick={() => setAsk(null)}>Ні</Btn>
                            </>) : <Btn size="sm" variant="ghost" onClick={() => setAsk(g.key)}>Зняти все</Btn>)}
                            {g.o && can('provisioning') && <Btn size="sm" onClick={() => navigate(`/provisioning?obj=${g.o.id}`)}>Об'єкт <FaChevronRight size={9} /></Btn>}
                        </div>
                    </div>
                    <ul className="divide-y divide-slate-200/70">
                        {g.rows.map(r => (
                            <li key={r.id} className="px-3.5 py-2.5">
                                <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
                                    <div className="min-w-0 flex-1 basis-[200px]">
                                        <div className="text-[13.5px] font-semibold text-slate-900 break-words leading-snug">{r.name}</div>
                                        <div className="text-[12.5px] text-slate-500 break-words">
                                            <Dots items={[`склад «${r.where}»`, r.days === 0 ? 'сьогодні' : `${r.days} дн`, r.author && `відклали: ${r.author}`, r.notes]} />
                                        </div>
                                    </div>
                                    <b className="text-[14px] tabular-nums text-slate-900 whitespace-nowrap">{num(r.left)} {r.unit}</b>
                                    {canStock && (ask === r.id ? (
                                        <span className="flex items-center gap-1.5">
                                            <Btn size="sm" variant="danger" disabled={busy} onClick={() => release(g, [r])}>Так, зняти</Btn>
                                            <Btn size="sm" variant="ghost" disabled={busy} onClick={() => setAsk(null)}>Ні</Btn>
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1.5">
                                            {g.client && <Btn size="sm" variant="softOk" icon={FaShoppingCart} onClick={() => setSell(s => (s === r.id ? null : r.id))}>Продати</Btn>}
                                            <Btn size="sm" variant="ghost" onClick={() => setAsk(r.id)}>Зняти</Btn>
                                        </span>
                                    ))}
                                </div>
                                {sell === r.id && g.client && <SellFromReserve r={r} client={g.client} onCancel={() => setSell(null)} onDone={() => { setSell(null); reload(); }} />}
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}
