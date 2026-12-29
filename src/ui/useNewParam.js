// =====================================================================
//  K-CORE · Меню «Створити» відкриває сторінку з ?new=1 у посиланні.
//  Сторінка сама показує свою форму, а позначку зі посилання прибираємо,
//  щоб після «Назад» чи оновлення форма не відкрилась удруге.
// =====================================================================

import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/** ready — дані й права вже відомі; allowed — чи можна людині додавати */
export default function useNewParam(open, { ready = true, allowed = true } = {}) {
    const [params, setParams] = useSearchParams();
    const wanted = params.get('new') === '1';
    const openRef = useRef(open);
    openRef.current = open;

    useEffect(() => {
        if (!wanted || !ready) return;
        setParams((prev) => { const next = new URLSearchParams(prev); next.delete('new'); return next; }, { replace: true });
        if (allowed) openRef.current();
    }, [wanted, ready, allowed, setParams]);
}
