// =====================================================================
//  K-CORE · Комерційні пропозиції: робота з базою
//
//  КП зберігаються в kp_records. Обладнання — зі складу (номенклатура,
//  ціни з «Прайсу», вільний залишок), клієнти й об'єкти — наявні.
//  Оформлена КП лягає в ті самі commercial_offers, що й оцифрована:
//  вартість угоди, потреба об'єкта й забезпечення працюють без змін.
// =====================================================================

import { supabase } from '../../supabaseClient';
import { fetchAll } from '../../utils/fetchAll';
import { getSetting, saveSetting, loadUsdRate } from '../../utils/settings';
import { syncOfferNeed } from '../../utils/offerNeed';
import { isManager } from '../../domain/objects';
import { mergeRules } from '../../domain/kp';
import { normalizeUaPhone } from '../../domain/clients';
import { findByPhone, requireFreePhone } from '../../utils/clientPhone';

export const newId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/* ---------- КП ---------- */

export async function listOffers() {
    const rows = await fetchAll(() => supabase.from('kp_records').select('value').eq('store', 'proposals').order('updated_at', { ascending: false }));
    return rows.map((r) => r.value);
}

export async function getOffer(id) {
    const { data, error } = await supabase.from('kp_records').select('value').eq('store', 'proposals').eq('id', id).maybeSingle();
    if (error) throw error;
    return data?.value || null;
}

export async function putOffer(rec, employeeId) {
    const { error } = await supabase.from('kp_records').upsert({
        store: 'proposals', id: rec.id, value: rec,
        installation_custom_id: rec.deal?.custom_id || null,
        updated_at: new Date().toISOString(),
        updated_by: employeeId || null,
    }, { onConflict: 'store,id' });
    if (error) throw error;
}

export async function deleteOffer(id) {
    const { error } = await supabase.from('kp_records').delete().eq('store', 'proposals').eq('id', id);
    if (error) throw error;
}

export async function nextNumber() {
    const { data, error } = await supabase.rpc('next_kp_number');
    if (error) throw error;
    return data;
}

export const loadRules = async () => mergeRules(await getSetting('kp_price_rules', { fresh: true }).catch(() => null));
export const saveRules = (rules, employeeId) => saveSetting('kp_price_rules', rules, employeeId);
export const loadRate = () => loadUsdRate({ fresh: true });

/* ---------- обладнання зі складу ---------- */

const numFrom = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };

/** Потужність панелі, Вт: «620», «LR8-66HGD-620M», «TSM-NEG9R.28 435W», «TWMND-54HS440» */
export const panelWatts = (row) => {
    const kw = numFrom(row.specifications?.power_kw);
    if (kw && kw < 2) return Math.round(kw * 1000);
    const tc = numFrom(row.technical_characteristics);
    if (tc && tc >= 200 && tc <= 900) return tc;
    const hits = [...String(row.name).matchAll(/(\d{3})(?!\d)/g)].map((m) => Number(m[1])).filter((x) => x >= 300 && x <= 800);
    return hits.length ? hits[hits.length - 1] : null;
};

/** Потужність інвертора, кВт */
export const inverterKw = (row) => {
    const s = numFrom(row.specifications?.power_kw) || numFrom(row.technical_characteristics);
    if (s) return s;
    const a = String(row.name).match(/(\d+(?:[.,]\d+)?)\s*K(?:TL|W)?(?![a-z])/i);
    if (a) return numFrom(a[1]);
    const b = String(row.name).match(/HYB-(\d+(?:\.\d+)?)|Lite-(\d+(?:\.\d+)?)/i);
    return b ? numFrom(b[1] || b[2]) : null;
};

export const inverterPhases = (row, path) => {
    const hay = `${row.specifications?.phases || ''} ${path} ${row.name}`;
    if (/1[\s-]*фаз|LP1|EH1P|X1-/i.test(hay)) return 1;
    if (/3[\s-]*фаз|LP3|HP3|GR3P|X3-|-M3|GC\d/i.test(hay)) return 3;
    return (inverterKw(row) || 0) > 12 ? 3 : 1;
};

/** Ємність АКБ, кВт·год: характеристики або назва («FLB48230WG1-H (11,7 кВт)», «SE-F16», «BOS-G-Pack5.1») */
export const batteryKwh = (row) => {
    const s = numFrom(row.specifications?.capacity_kwh) || numFrom(row.specifications?.power_kw);
    if (s) return s;
    const tc = String(row.technical_characteristics || '').match(/(\d+(?:[.,]\d+)?)/);
    if (tc) return numFrom(tc[1]);
    const name = String(row.name);
    const a = name.match(/\((\d+(?:[.,]\d+)?)\s*(?:кВт|kwh)/i) || name.match(/(\d+(?:[.,]\d+)?)\s*(?:кВт|kwh)/i);
    if (a) return numFrom(a[1]);
    const b = name.match(/Pack(\d+(?:\.\d+)?)|SE-[FG](\d+(?:\.\d+)?)|FS(\d+)|DL(\d+(?:\.\d+)?)|D(\d)(\d)\b/i);
    if (!b) return null;
    if (b[5]) return numFrom(`${b[5]}.${b[6]}`);
    return numFrom(b[1] || b[2] || b[3] || b[4]);
};

/** Склад для КП: { panel:[], inverter:[], battery:[], cable:[], other:[] } */
export async function loadEquipment(usdRate) {
    const [nom, cats, pick] = await Promise.all([
        fetchAll(() => supabase.from('nomenclature')
            .select('id, name, brand, technical_characteristics, specifications, category_id, sale_price, sale_currency')
            .eq('is_active', true).is('archived_at', null).order('name')),
        supabase.from('categories').select('id, name, parent_id'),
        fetchAll(() => supabase.from('v_pick_nomenclature').select('id, unit, available').order('id')),
    ]);
    const byId = new Map((cats.data || []).map((c) => [c.id, c]));
    const stock = new Map(pick.map((p) => [p.id, p]));
    const pathOf = (id) => { const out = []; for (let c = byId.get(id); c; c = byId.get(c.parent_id)) out.unshift(c.name); return out; };
    const usd = (r) => {
        const p = Number(r.sale_price) || 0;
        if (!p) return 0;
        return r.sale_currency === 'UAH' ? (usdRate ? Math.round((p / usdRate) * 100) / 100 : 0) : p;
    };

    const out = { panel: [], inverter: [], battery: [], cable: [], other: [] };
    nom.forEach((r) => {
        const path = pathOf(r.category_id);
        const root = path[0];
        const model = [r.brand && !String(r.name).toLowerCase().includes(String(r.brand).toLowerCase()) ? r.brand : null, r.name].filter(Boolean).join(' ');
        const s = stock.get(r.id);
        const base = { nomenclatureId: r.id, model, unit: s?.unit || 'шт', price: usd(r), available: Number(s?.available) || 0 };
        if (root === 'Сонячні панелі') {
            const w = panelWatts(r);
            out.panel.push({ ...base, kind: 'panel', name: 'Сонячна панель', desc: w ? `${w} Вт` : '', specs: w ? { w } : {} });
        } else if (root === 'Інвертор') {
            const kw = inverterKw(r), phases = inverterPhases(r, path.join(' '));
            out.inverter.push({
                ...base, kind: 'inverter', name: path.includes('Мережевий') ? 'Мережевий інвертор' : 'Гібридний інвертор',
                desc: [kw ? `${String(kw).replace('.', ',')} кВт` : '', phases === 3 ? 'трифазний' : 'однофазний'].filter(Boolean).join(', '),
                specs: { ...(kw ? { kw } : {}), phases },
            });
        } else if (root === 'АКБ') {
            if (/аксесуар/i.test(r.name)) { out.other.push({ ...base, kind: 'other', name: model, model: '', desc: '', specs: {} }); return; }
            const kwh = batteryKwh(r);
            out.battery.push({ ...base, kind: 'battery', name: 'Акумуляторна батарея', desc: kwh ? `${String(kwh).replace('.', ',')} кВт·год` : '', specs: kwh ? { kwh } : {} });
        } else if (root === 'Кабель' || root === 'Провід') {
            out.cable.push({ ...base, kind: 'cable', name: model, specs: {} });
        } else {
            out.other.push({ ...base, kind: 'other', name: model, model: '', desc: path.slice(-1)[0] || '', specs: {} });
        }
    });
    return out;
}

/** Записати ціну в «Прайс обладнання» */
export async function savePrice(nomenclatureId, price) {
    const { error } = await supabase.from('nomenclature')
        .update({ sale_price: price, sale_currency: 'USD', sale_price_updated_at: new Date().toISOString() })
        .eq('id', nomenclatureId);
    if (error) throw error;
}

/* ---------- клієнти й об'єкти ---------- */

const CLIENT_FIELDS = 'id, custom_id, name, company_name, phone, oblast, populated_place, object_type, working_company';

export async function findClients(q) {
    const s = String(q || '').trim();
    if (s.length < 2) return [];
    const digits = s.replace(/\D/g, '');
    if (digits.length >= 4 && digits.length === s.replace(/[\s+()-]/g, '').length) {
        // Номери в базі записані по-різному (дужки, пробіли) — порівнюємо самі цифри
        const part = digits.slice(-9);
        const { data } = await supabase.from('clients').select(CLIENT_FIELDS).ilike('phone', `%${part.split('').join('%')}%`).order('name').limit(200);
        return (data || []).filter(c => String(c.phone || '').replace(/\D/g, '').includes(part)).slice(0, 8);
    }
    const safe = s.replace(/[,()%*]/g, ' ').trim();
    const { data } = await supabase.from('clients').select(CLIENT_FIELDS)
        .or(`name.ilike.%${safe}%,company_name.ilike.%${safe}%,populated_place.ilike.%${safe}%`).order('name').limit(8);
    return data || [];
}

export async function getClient(customId) {
    const { data } = await supabase.from('clients').select(CLIENT_FIELDS).eq('custom_id', customId).maybeSingle();
    return data || null;
}

export async function clientObjects(clientCustomId) {
    const { data } = await supabase.from('installations')
        .select('custom_id, name, status, workflow_stage, total_cost, currency, capacity_kw')
        .eq('client_id', clientCustomId).not('status', 'in', '(cancelled,lost)').order('custom_id', { ascending: false });
    return data || [];
}

export async function loadManagers() {
    const { data } = await supabase.from('employees').select('custom_id, name, phone, role, access_blocked_at, hidden_from_list').order('name');
    return (data || []).filter((e) => isManager(e) && !e.hidden_from_list).map((e) => ({ id: e.custom_id, label: e.name, phone: e.phone || '' }));
}

/* ---------- угода ---------- */

/** КП → поточна пропозиція об'єкта: позиції, вартість угоди, потреба для забезпечення */
export async function writeOffer(installationId, offer, employeeId) {
    const { data: offerId, error } = await supabase.rpc('save_commercial_offer', {
        p_installation_custom_id: Number(installationId),
        p_offer: { ...offer.head, status: 'manual', created_by: employeeId || null },
        p_items: offer.items.map(({ nomenclature_id, ...r }) => r),
    });
    if (error) throw error;

    // Обране зі складу — прив'язка точна, вгадувати за назвою не треба
    const linked = offer.items.filter((r) => r.nomenclature_id);
    if (linked.length) {
        const { data: saved } = await supabase.from('commercial_offer_items').select('id, sort_order').eq('offer_id', offerId);
        const idOf = new Map((saved || []).map((r) => [r.sort_order, r.id]));
        const results = await Promise.all(linked.map((r) => supabase.from('commercial_offer_items')
            .update({ nomenclature_id: r.nomenclature_id, match_source: 'manual' }).eq('id', idOf.get(r.sort_order))));
        const failed = results.find((x) => x.error);
        if (failed) throw failed.error;
    }
    const { error: e2 } = await supabase.rpc('apply_offer_total', { p_offer_id: offerId, p_force: true });
    if (e2) throw e2;
    // Тип монтажу в картці об'єкта: заповнюємо порожній, вписаний людиною не чіпаємо
    if (offer.head.mount_type) {
        const { error: e3 } = await supabase.from('installations').update({ mount_type: offer.head.mount_type })
            .eq('custom_id', Number(installationId)).is('mount_type', null);
        if (e3) throw e3;
    }
    const need = await syncOfferNeed(offerId);
    return { offerId, need };
}

/** Новий клієнт — створюємо; наявний — беремо як є */
export async function ensureClient(client, company) {
    if (!client.isNew) return client;
    await requireFreePhone(client.phone);
    const { data, error } = await supabase.from('clients').insert([{
        name: client.name.trim(),
        phone: normalizeUaPhone(client.phone) || null,
        oblast: client.oblast?.trim() || null,
        populated_place: client.populated_place?.trim() || null,
        object_type: client.object_type || null,
        working_company: company,
        first_contact: new Date().toISOString().slice(0, 10),
    }]).select(CLIENT_FIELDS).single();
    if (error) throw error;
    return data;
}

export async function createObject({ client, name, company, responsible, offer, rate }) {
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase.from('installations').insert([{
        client_id: client.custom_id,
        name: name.trim(),
        status: 'planning',
        workflow_stage: 'proposal',
        station_type: offer.head.station_type || null,
        mount_type: offer.head.mount_type || null,
        capacity_kw: offer.head.capacity_kw || null,
        quant_phase: offer.phases ? String(offer.phases) : null,
        currency: offer.head.currency,
        exchange_rate: Number(rate) > 0 ? Number(rate) : null,   // курс із КП стає курсом угоди
        responsible_emp_id: responsible ? Number(responsible) : null,
        working_company: company,
        creator_email: user?.email || null,
    }]).select('custom_id, name').single();
    if (error) throw error;
    return data;
}

/* ---------- КП заявки: чернетка й надіслані варіанти (domain/kpVersions) ---------- */

/** Усе по одній заявці: чернетки КП і варіанти, новіші першими */
export async function leadOffers(leadId) {
    const { data, error } = await supabase.from('kp_records').select('store, value')
        .in('store', ['proposals', 'versions']).eq('value->>leadId', String(leadId));
    if (error) throw error;
    const rows = data || [];
    return {
        drafts: rows.filter(r => r.store === 'proposals').map(r => r.value).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
        versions: rows.filter(r => r.store === 'versions').map(r => r.value).sort((a, b) => b.no - a.no),
    };
}

/** Для таблиці лідів: без складу КП, лише суми й дати */
export async function offersBrief() {
    const [vs, ds] = await Promise.all([
        supabase.from('kp_records').select('id, leadId:value->leadId, no:value->no, total:value->total, currency:value->>currency, sentAt:value->>sentAt, acceptedAt:value->>acceptedAt').eq('store', 'versions'),
        supabase.from('kp_records').select('id, leadId:value->leadId').eq('store', 'proposals').not('value->>leadId', 'is', null),
    ]);
    if (vs.error) throw vs.error;
    if (ds.error) throw ds.error;
    const versions = new Map();
    (vs.data || []).forEach(v => { const k = Number(v.leadId); if (!versions.has(k)) versions.set(k, []); versions.get(k).push(v); });
    return { versions, drafts: new Set((ds.data || []).map(d => Number(d.leadId))) };
}

/** Новий варіант — лише додаємо: якщо хтось щойно надіслав такий самий номер, база відмовить */
export async function addVersion(version, employeeId) {
    const { error } = await supabase.from('kp_records').insert({
        store: 'versions', id: version.id, value: version, proposal_id: version.proposalId,
        updated_at: new Date().toISOString(), updated_by: employeeId || null,
    });
    if (error?.code === '23505') throw new Error('Цей варіант щойно надіслав хтось інший. Оновіть сторінку.');
    if (error) throw error;
}

export async function saveVersions(list, employeeId) {
    for (const v of list) {
        const { error } = await supabase.from('kp_records')
            .update({ value: v, updated_at: new Date().toISOString(), updated_by: employeeId || null })
            .eq('store', 'versions').eq('id', v.id);
        if (error) throw error;
    }
}

/** Клієнт для КП із заявки: наявний за телефоном або новий з даних заявки */
export async function clientOfLead(lead) {
    const [same] = await findByPhone(lead.phone);
    if (same) return same;
    return {
        isNew: true, name: lead.contact_name || '', phone: lead.phone || '', oblast: lead.oblast || '',
        populated_place: lead.place || '', object_type: lead.object_type || 'Приватний будинок',
    };
}
