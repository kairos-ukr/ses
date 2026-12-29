// =====================================================================
//  K-CORE · Дзвінок: завжди видно, кому й на який номер
//
//  CallLink phone who name — кнопка у два рядки: «Клієнт» і номер.
//  who — хто це: Клієнт, Менеджер, Бригадир, Заявка.
// =====================================================================

import React from 'react';
import { FaPhone } from './icons';

/** 380671234567 → 067 123 45 67; незвичні номери — як записано */
export const phoneText = (phone) => {
    const d = String(phone || '').replace(/\D/g, '');
    const m = /^(?:38)?(0\d{2})(\d{3})(\d{2})(\d{2})$/.exec(d);
    return m ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : String(phone || '').trim();
};

export default function CallLink({ phone, who = 'Клієнт', name, className = '' }) {
    if (!phone) return null;
    return (
        <a href={`tel:${String(phone).replace(/[^\d+]/g, '')}`} onClick={e => e.stopPropagation()}
            title={[who, name, phoneText(phone)].filter(Boolean).join(' · ')}
            aria-label={`Подзвонити: ${[who, name].filter(Boolean).join(', ')}, ${phoneText(phone)}`}
            className={`h-10 pl-2.5 pr-3 rounded-lg border border-slate-300 bg-white inline-flex items-center gap-2 text-left hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors ${className}`}>
            <FaPhone size={11} className="text-indigo-600 flex-shrink-0" />
            <span className="leading-tight">
                <span className="block text-[11px] font-medium text-slate-500">{who}</span>
                <span className="block text-[12.5px] font-bold text-slate-800 tabular-nums whitespace-nowrap">{phoneText(phone)}</span>
            </span>
        </a>
    );
}
