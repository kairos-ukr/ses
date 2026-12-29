// =====================================================================
//  K-CORE · КП заявки: варіанти, що надіслали клієнту, і погоджений
//
//  Чернетку готують у звичайній формі КП (/offers/…), там же «Надіслано
//  клієнту» фіксує варіант. Тут — список варіантів, що в них змінили,
//  PDF кожного і «Погодили» — рівно один.
// =====================================================================

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaCheck, FaDownload, FaFileInvoiceDollar, FaPlus, FaUndo } from '../../ui/icons';

import { T, Btn, Chip, humanError, useToast } from '../../ui';
import { formatMoney } from '../../domain/objects';
import { toDocInput } from '../../domain/kp';
import { diffDrafts, withAccepted } from '../../domain/kpVersions';
import { saveVersions } from '../offers/kpApi';
import { timeText } from './LeadFeed';

/** Чи відрізняється чернетка від останнього надісланого варіанта */
export const isDraftAhead = (draft, last) => !!draft?.draft && (!last || diffDrafts(last.draft, draft.draft).length > 0);

export default function LeadOffers({ lead, drafts, versions, me, employeeId, active, canAdd, canEdit, onChanged }) {
    const navigate = useNavigate();
    const toast = useToast();
    const [busy, setBusy] = useState('');
    const draft = drafts[0] || null;
    const last = versions[0] || null;
    const ahead = isDraftAhead(draft, last);
    const openOffer = () => navigate(draft ? `/offers/${draft.id}` : `/offers/new?lead=${lead.id}`);

    const mark = async (v, on) => {
        setBusy(v.id);
        try {
            await saveVersions(withAccepted(versions, v.id, on, me, new Date().toISOString()), employeeId);
            toast(on ? `Погоджено варіант ${v.no}` : 'Погодження знято');
            await onChanged();
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(''); }
    };
    const pdf = async (v) => {
        setBusy(`pdf${v.id}`);
        try {
            const { downloadKpPdf } = await import('../../utils/kpPdf');
            await downloadKpPdf(toDocInput(v.draft, v.number), [v.number, `варіант ${v.no}`, lead.place || lead.contact_name].filter(Boolean).join(' '));
        } catch (e) { toast('Файл не склався. Відкрийте КП і завантажте PDF там', 'error'); } finally { setBusy(''); }
    };

    return (
        <section className={`${T.card} p-4 sm:p-5`}>
            <div className="flex items-center gap-2 min-h-[32px]">
                <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 mr-auto">Комерційна пропозиція</h2>
                {draft?.number && <span className="text-[12.5px] font-semibold text-slate-500">{draft.number}</span>}
            </div>

            {versions.length > 0 && (
                <ul className="mt-2 space-y-2">
                    {versions.map((v, i) => {
                        const ok = !!v.acceptedAt;
                        return (
                            <li key={v.id} className={`rounded-lg border p-3 ${ok ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200'}`}>
                                <div className="flex flex-wrap items-baseline gap-x-2">
                                    <span className={`tabular-nums font-bold ${i === 0 || ok ? 'text-[19px] text-slate-900' : 'text-[15px] text-slate-600'}`}>{formatMoney(v.total, v.currency)}</span>
                                    <span className="text-[13px] text-slate-600">варіант {v.no}{v.kw ? `, ${String(v.kw).replace('.', ',')} кВт` : ''}</span>
                                    {ok && <Chip tone="ok" icon={FaCheck} className="ml-auto">погоджено</Chip>}
                                </div>
                                <div className="text-[12px] text-slate-500">надіслано {timeText(v.sentAt)}</div>
                                {v.changes?.length > 0 && <ul className="mt-1 text-[13px] text-slate-700">{v.changes.map(x => <li key={x} className="break-words">{x}</li>)}</ul>}
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {active && canEdit && (ok
                                        ? <Btn size="sm" icon={FaUndo} onClick={() => mark(v, false)} disabled={!!busy}>Зняти погодження</Btn>
                                        : <Btn size="sm" variant="softOk" icon={FaCheck} onClick={() => mark(v, true)} disabled={!!busy}>{busy === v.id ? 'Записую…' : 'Клієнт погодив'}</Btn>)}
                                    <Btn size="sm" icon={FaDownload} onClick={() => pdf(v)} disabled={!!busy}>{busy === `pdf${v.id}` ? 'Готую…' : 'PDF'}</Btn>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            {draft && ahead && (
                <button type="button" onClick={openOffer} className="mt-2 w-full text-left rounded-lg border border-dashed border-slate-300 px-3 py-2.5 hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors">
                    <span className="block text-[13.5px] font-semibold text-slate-900">{last ? `Варіант ${last.no + 1} готується` : 'КП готується'}</span>
                    <span className="block text-[12.5px] text-slate-500">клієнту ще не надіслано</span>
                </button>
            )}
            {!draft && !versions.length && <p className="mt-1 text-[13.5px] text-slate-500">Ще не створювали</p>}
            {active && (draft ? canEdit : canAdd) && (
                <Btn className="mt-3 w-full" variant="outline" icon={draft && !ahead ? FaPlus : FaFileInvoiceDollar} onClick={openOffer}>
                    {!draft ? 'Створити КП' : ahead ? 'Відкрити КП' : 'Новий варіант'}
                </Btn>
            )}
        </section>
    );
}
