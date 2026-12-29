// =====================================================================
//  K-CORE · «Такий клієнт уже є» — перевірка номера в базі
//
//  Одна перевірка для всіх місць, де заводять клієнта: «Клієнти», новий
//  об'єкт, партнерство, КП, картка об'єкта.
//   • usePhoneOwners(phone, exceptId) — хто вже має цей номер (поки пишуть);
//   • requireFreePhone(phone, exceptId) — остання перевірка перед записом.
// =====================================================================

import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { clientTitle, phoneKey, withSameNumber } from '../domain/clients';

export async function findByPhone(phone, exceptId = null) {
    const key = phoneKey(phone);
    if (!key) return [];
    // У базі номери записані по-різному (з дужками, пробілами) — шукаємо цифри з будь-чим між ними
    const { data, error } = await supabase.from('clients')
        .select('id, custom_id, name, company_name, phone, oblast, populated_place, object_type, working_company')
        .ilike('phone', `%${key.split('').join('%')}%`).limit(50);
    if (error) throw error;
    return withSameNumber(data, phone, exceptId);
}

export function usePhoneOwners(phone, exceptId = null) {
    const key = phoneKey(phone);
    const [found, setFound] = useState({ key: '', list: [] });
    useEffect(() => {
        if (!key) return undefined;
        let alive = true;
        const t = setTimeout(() => findByPhone(key, exceptId).then(list => { if (alive) setFound({ key, list }); }).catch(() => { }), 250);
        return () => { alive = false; clearTimeout(t); };
    }, [key, exceptId]);
    return found.key === key ? found.list : [];
}

export async function requireFreePhone(phone, exceptId = null) {
    const [c] = await findByPhone(phone, exceptId);
    if (c) throw new Error(`Клієнт з таким номером уже є: ${clientTitle(c)}, ID ${c.custom_id}`);
}
