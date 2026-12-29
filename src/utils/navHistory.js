// =====================================================================
//  K-CORE · «Назад»: пам'ять переходів
//
//  Кожна сторінка програми отримує номер кроку (його веде сам роутер).
//  Тут запам'ятовуємо, яка сторінка на якому кроці, щоб:
//   • «Назад» вело туди, звідки людина прийшла, і називало це місце
//     («Планування», а не просто стрілка);
//   • «До CRM» виходило з розділу повністю;
//   • після «Назад» сторінка відкривалась там, де її гортали.
//  Прийшли за прямим посиланням — кроків немає, «Назад» веде в розділ вище.
// =====================================================================

import { useEffect } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { previousStep, recordStep } from '../domain/steps';

const KEY = 'kcore.steps';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* немає сховища */ } };
const stepIndex = () => (typeof window !== 'undefined' && window.history.state?.idx) || 0;

/** Один раз усередині Router */
export function StepTracker() {
    const { pathname, search } = useLocation();
    const type = useNavigationType();
    useEffect(() => { write(recordStep(read(), stepIndex(), pathname + search, type)); }, [pathname, search, type]);
    return null;
}

/** back() — на крок назад, а коли кроків немає — на fallback; prev — звідки прийшли */
export function useBack(fallback) {
    const navigate = useNavigate();
    useLocation();   // перемалюватись після переходу
    const prev = previousStep(read(), stepIndex());
    return { prev, back: () => (prev ? navigate(-1) : navigate(fallback)) };
}

/* ---------------- Місце, до якого догортали ---------------- */

const places = new Map();

/** ref — блок, що гортається. Після «Назад» повертає його туди, де він був */
export function useScrollMemory(ref) {
    const { key } = useLocation();
    const type = useNavigationType();
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const target = type === 'POP' ? places.get(key) || 0 : 0;
        let timer = null;
        const stop = () => { clearInterval(timer); timer = null; };
        if (target > 0) {
            // Дані ще вантажаться: чекаємо, поки сторінка виросте, але не довше 4 секунд
            const until = Date.now() + 4000;
            timer = setInterval(() => {
                if (el.scrollHeight - el.clientHeight >= target) { el.scrollTop = target; stop(); } else if (Date.now() > until) stop();
            }, 80);
        }
        const save = () => { if (!timer) places.set(key, el.scrollTop); };
        el.addEventListener('scroll', save, { passive: true });
        ['wheel', 'touchstart'].forEach(e => el.addEventListener(e, stop, { passive: true }));
        return () => { stop(); el.removeEventListener('scroll', save); ['wheel', 'touchstart'].forEach(e => el.removeEventListener(e, stop)); };
    }, [key, type, ref]);
}
