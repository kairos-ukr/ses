// =====================================================================
//  K-CORE · Оновлення програми в тих, у кого вона вже відкрита
//
//  Правила — utils/appUpdate.js. Тут: стежимо за новою версією, оновлюємо
//  самі, щойно це безпечно, а доки людина щось заповнює — невелика плашка
//  з кнопкою. Після оновлення коротко кажемо, що воно відбулось.
// =====================================================================

import React, { useEffect, useRef, useState } from 'react';
import { FaCheck, FaSyncAlt } from './icons';
import { DONE_KEY, applyUpdate, canReload, latestVersion, runningVersion, snapshot, wasTried } from '../utils/appUpdate';

const CHECK_MS = 60 * 1000;
const FOCUS_GAP_MS = 10 * 1000;

export default function AppUpdate() {
    const [next, setNext] = useState(null);
    const [done, setDone] = useState(false);
    const [why, setWhy] = useState(null);         // чому ще не оновились: 'touched', 'dialog', 'saving'…
    const lastCheck = useRef(0);

    // Щойно оновились — коротке підтвердження
    useEffect(() => {
        let t;
        try {
            const v = sessionStorage.getItem(DONE_KEY);
            sessionStorage.removeItem(DONE_KEY);
            if (v && v === runningVersion()) { setDone(true); t = setTimeout(() => setDone(false), 3000); }
        } catch { /* немає сховища */ }
        return () => clearTimeout(t);
    }, []);

    // Чи вийшла нова версія
    useEffect(() => {
        const mine = runningVersion();
        if (!mine) return undefined;
        let alive = true;
        const check = async () => {
            lastCheck.current = Date.now();
            const v = await latestVersion();
            if (alive && v) setNext(v !== mine && !wasTried(v) ? v : null);
        };
        const soon = () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck.current > FOCUS_GAP_MS) check(); };
        check();
        const timer = setInterval(check, CHECK_MS);
        document.addEventListener('visibilitychange', soon);
        window.addEventListener('online', soon);
        return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', soon); window.removeEventListener('online', soon); };
    }, []);

    // Нова є — оновлюємось, щойно можна. Перехід на іншу сторінку — найкраща мить
    useEffect(() => {
        if (!next) return undefined;
        const attempt = () => { const r = canReload(snapshot()); if (r === 'go') applyUpdate(next); else setWhy(r); };
        const onMove = () => { const s = snapshot(); if (canReload({ ...s, idleMs: Infinity, typing: false }) === 'go') applyUpdate(next); };
        attempt();
        const timer = setInterval(attempt, 2000);
        const later = () => setTimeout(onMove, 0);
        window.addEventListener('hashchange', later);
        document.addEventListener('visibilitychange', attempt);
        return () => { clearInterval(timer); window.removeEventListener('hashchange', later); document.removeEventListener('visibilitychange', attempt); };
    }, [next]);

    // Людина просто гортає сторінку — за кілька секунд оновиться само, не відволікаємо
    const waiting = next && why && why !== 'busy';
    if (!waiting && !done) return null;

    return (
        <div role="status" className="fixed inset-x-0 z-[290] px-3 flex justify-center pointer-events-none" style={{ top: 'max(8px, env(safe-area-inset-top))' }}>
            {!waiting ? (
                <div className="flex items-center gap-2 px-3.5 h-9 rounded-xl shadow-lg border border-emerald-200 bg-white text-emerald-700 text-[13px] font-semibold">
                    <FaCheck size={11} /> Програму оновлено
                </div>
            ) : (
                <div className="pointer-events-auto flex items-center gap-3 pl-4 pr-1.5 min-h-[50px] rounded-xl shadow-xl border border-indigo-200 bg-white text-slate-800">
                    <span className="text-[13px] font-semibold leading-tight">{why === 'saving' ? 'Вийшло оновлення — чекаємо, поки збережеться' : 'Вийшло оновлення — збережіть введене'}</span>
                    <button type="button" onClick={() => applyUpdate(next)}
                        className="h-9 px-3.5 rounded-lg bg-indigo-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-indigo-700">
                        <FaSyncAlt size={10} /> Оновити
                    </button>
                </div>
            )}
        </div>
    );
}
