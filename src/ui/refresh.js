// Натиск на логотип — оновити сторінку. Є вписане й не збережене — спершу питаємо.
import { useCallback } from 'react';
import { useConfirm } from './index';
import { snapshot } from '../utils/appUpdate';

export function useRefresh() {
    const confirm = useConfirm();
    return useCallback(async () => {
        const s = snapshot();
        if (s.touched || s.saving > 0) {
            const ok = await confirm({ title: 'Оновити сторінку?', message: 'Є вписане й не збережене — воно зникне.', confirmLabel: 'Оновити', tone: 'warn' });
            if (!ok) return;
        }
        window.location.reload();
    }, [confirm]);
}
