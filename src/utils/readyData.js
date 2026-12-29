// =====================================================================
//  K-CORE · Готовність до виїзду: відповіді менеджерів (visit_ready)
//
//  Поки таблиці в базі немає (db/2026-12_visit_ready.sql), enabled = false:
//  екрани показують готовність за матеріалами, а кнопок відповіді немає.
// =====================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { hasVisitReady } from './features';
import { needsReady, readyOf } from '../domain/ready';

export function useReadyMarks(active = true) {
    const { employee } = useAuth();
    const [enabled, setEnabled] = useState(null);   // null — ще не знаємо
    const [marks, setMarks] = useState(() => new Map());

    const reload = useCallback(async () => {
        const ok = await hasVisitReady();
        setEnabled(ok);
        if (!ok) return;
        const { data, error } = await supabase.from('visit_ready').select('*');
        if (!error) setMarks(new Map((data || []).map(r => [r.installation_custom_id, r])));
    }, []);

    useEffect(() => { if (active) reload(); }, [active, reload]);

    // Наживо: відповідь іншого менеджера
    useEffect(() => {
        if (!active || !enabled) return undefined;
        let t;
        const ch = supabase.channel(`visit-ready-${Math.random().toString(36).slice(2)}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'visit_ready' }, () => { clearTimeout(t); t = setTimeout(reload, 400); })
            .subscribe();
        return () => { clearTimeout(t); supabase.removeChannel(ch); };
    }, [active, enabled, reload]);

    /** patch: { state, from_date, note } або null — прибрати відповідь */
    const save = useCallback(async (id, patch) => {
        const { data, error } = patch
            ? await supabase.from('visit_ready').upsert({
                installation_custom_id: id, state: patch.state, from_date: patch.from_date || null, note: patch.note?.trim() || null,
                updated_by: employee?.custom_id ?? null, updated_at: new Date().toISOString(),
            }, { onConflict: 'installation_custom_id' }).select().single()
            : await supabase.from('visit_ready').delete().eq('installation_custom_id', id);
        if (error) throw error;
        setMarks(m => { const x = new Map(m); if (patch) x.set(id, data); else x.delete(id); return x; });
    }, [employee?.custom_id]);

    return { enabled, marks, save, reload };
}

/** Готовність усіх об'єктів між погодженням і завершенням: { rows: [{ o, r, mark }], byId } */
export function useReadyRows(supply, marks) {
    return useMemo(() => {
        const rows = (supply?.objects || []).filter(needsReady).map(o => {
            const mark = marks.get(o.id) || null;
            return { o, mark, r: readyOf(o, mark, supply.today) };
        });
        return { rows, byId: new Map(rows.map(x => [x.o.id, x])) };
    }, [supply, marks]);
}
