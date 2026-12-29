// =====================================================================
//  K-CORE · Повідомлення «клієнт з таким номером уже є»
//  owners — з usePhoneOwners; onPick — взяти цього клієнта (де доречно).
// =====================================================================

import React from 'react';
import { FaExternalLinkAlt } from './icons';
import { Btn } from './index';
import { clientPlace, clientTitle } from '../domain/clients';
import { Dots } from './';

export default function PhoneTaken({ owners, onPick, className = '' }) {
    if (!owners?.length) return null;
    return (
        <div role="alert" className={`rounded-lg border border-amber-300 bg-amber-50 p-3 ${className}`}>
            <div className="text-[13.5px] font-bold text-amber-950">Клієнт з таким номером уже є</div>
            <ul className="mt-2 space-y-2">
                {owners.map(c => (
                    <li key={c.custom_id} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <span className="min-w-0 flex-1 basis-[180px]">
                            <span className="block text-[14px] font-semibold text-slate-900 break-words">{clientTitle(c)}</span>
                            <span className="block text-[12.5px] text-slate-600 break-words"><Dots items={[`ID ${c.custom_id}`, clientPlace(c)]} /></span>
                        </span>
                        {onPick && <Btn size="sm" variant="accent" onClick={() => onPick(c)}>Взяти цього</Btn>}
                        <a href={`#/clients/${c.custom_id}`} {...(onPick ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-[12px] font-bold text-slate-700 inline-flex items-center gap-1.5 hover:border-slate-400">
                            Відкрити картку <FaExternalLinkAlt size={9} className="text-slate-400" />
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}
