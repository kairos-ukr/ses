// =====================================================================
//  K-CORE · Картка клієнта: той самий номер записано ще на когось
//
//  Показуємо, хто це, і даємо об'єднати в одну картку. Лишається та, де
//  більше об'єктів (можна обрати іншу). Об'єднує база (merge_clients):
//  об'єкти, склад і платежі переходять, копія другої картки — у журналі.
// =====================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { FaCompressArrowsAlt } from '../../ui/icons';
import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, useConfirm, useToast, humanError } from '../../ui';
import { clientPlace, clientTitle, keepClient } from '../../domain/clients';
import { findByPhone } from '../../utils/clientPhone';
import { hasClientMerge } from '../../utils/features';

const objects = (n) => (n ? `об'єктів: ${n}` : "без об'єктів");

export default function SameNumber({ client, count, onMerged }) {
    const { can, employee } = useAuth();
    const toast = useToast();
    const confirm = useConfirm();
    const [others, setOthers] = useState([]);
    const [canMerge, setCanMerge] = useState(false);
    const [keep, setKeep] = useState(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const list = await findByPhone(client.phone, client.custom_id);
            if (!list.length) { setOthers([]); return; }
            const { data } = await supabase.from('installations').select('client_id').in('client_id', list.map(c => c.custom_id));
            setOthers(list.map(c => ({ ...c, n: (data || []).filter(o => o.client_id === c.custom_id).length })));
        } catch { setOthers([]); }
    }, [client.phone, client.custom_id]);
    useEffect(() => { load(); hasClientMerge().then(setCanMerge); }, [load]);

    if (!others.length) return null;
    const all = [{ ...client, n: count }, ...others];
    const main = all.find(c => c.custom_id === keep) || keepClient(all, c => c.n);
    const rest = all.filter(c => c !== main);

    const merge = async () => {
        const ok = await confirm({
            title: "Об'єднати в одну картку?", confirmLabel: "Об'єднати", tone: 'accent',
            message: "Об'єкти, платежі, резерви й складські документи перейдуть на картку, що лишається. Інші картки зникнуть зі списку.",
            details: [`Лишається: ${clientTitle(main)} · ID ${main.custom_id}`, ...rest.map(c => `Переходить у неї: ${clientTitle(c)} · ID ${c.custom_id}`)],
        });
        if (!ok) return;
        setBusy(true);
        try {
            for (const c of rest) {
                // По одному: якщо одна картка не об'єдналась, попередні вже в порядку
                // eslint-disable-next-line no-await-in-loop
                const { error } = await supabase.rpc('merge_clients', { p_source: c.custom_id, p_target: main.custom_id, p_emp: employee?.id || null });
                if (error) throw error;
            }
            toast("Картки об'єднано");
            onMerged(main.custom_id);
        } catch (e) {
            toast(e?.code === '23503' ? "Не об'єднано: на одній із карток є власні платежі або резерви. Перенесіть їх або зверніться до адміністратора." : humanError(e), 'error');
            load();
        } finally { setBusy(false); }
    };

    const editable = canMerge && can('clients', 'edit');
    return (
        <section className={`${T.card} !border-amber-300 overflow-hidden`}>
            <div className="px-4 sm:px-5 py-3 bg-amber-50 border-b border-amber-200">
                <h2 className="text-[16px] font-bold tracking-[-0.015em] text-amber-950">Цей номер записано на кількох клієнтів</h2>
            </div>
            <ul className="divide-y divide-slate-200/70">
                {all.map(c => {
                    const on = c === main;
                    const text = (
                        <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-semibold text-slate-900 break-words">{clientTitle(c)}{c.custom_id === client.custom_id && <span className="font-normal text-slate-500"> (ця картка)</span>}</span>
                            <span className="block text-[12.5px] text-slate-600 break-words"><Dots items={[`ID ${c.custom_id}`, clientPlace(c), objects(c.n)]} /></span>
                        </span>
                    );
                    return (
                        <li key={c.custom_id} className="px-4 sm:px-5 py-2.5 flex items-center gap-3">
                            {editable ? (
                                <label className="min-w-0 flex-1 flex items-center gap-3 cursor-pointer">
                                    <input type="radio" name="keep" checked={on} onChange={() => setKeep(c.custom_id)} className="w-4 h-4 accent-indigo-600 flex-shrink-0" />
                                    {text}
                                    {on && <span className="text-[12.5px] font-semibold text-emerald-700">лишається</span>}
                                </label>
                            ) : text}
                            {c.custom_id !== client.custom_id && <a href={`#/clients/${c.custom_id}`} className="text-[12.5px] font-semibold text-indigo-600 hover:underline flex-shrink-0">Відкрити</a>}
                        </li>
                    );
                })}
            </ul>
            {editable && (
                <div className="px-4 sm:px-5 py-3 border-t border-slate-200/80">
                    <Btn variant="accent" icon={FaCompressArrowsAlt} onClick={merge} disabled={busy}>{busy ? "Об'єднуємо…" : "Об'єднати в одну картку"}</Btn>
                </div>
            )}
        </section>
    );
}
