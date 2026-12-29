import { BUILTIN_TEMPLATES, effectivePerms, makeAll, makeCan } from './access';
import { isOwnOffer } from './kp';
import { canSeeLead } from '../pages/leads/leadsData';

jest.mock('../supabaseClient', () => ({ supabase: {} }));
const of = (key) => { const p = effectivePerms({ template: BUILTIN_TEMPLATES.find(t => t.key === key) }); return { can: makeCan(p), all: makeAll(p) }; };

test('адміністратор бачить усі ліди й КП, менеджер — лише свої', () => {
    ['admin', 'director'].forEach(k => { expect(of(k).all('leads')).toBe(true); expect(of(k).all('offers')).toBe(true); });
    ['office', 'sales'].forEach(k => {
        expect(of(k).can('leads', 'edit') && of(k).can('offers', 'add')).toBe(true);
        expect(of(k).all('leads') || of(k).all('offers')).toBe(false);
    });
});

test('чужа заявка й чужа КП', () => {
    const mine = { leadsAll: false, me: 5 };
    expect(canSeeLead({ responsible_emp_id: 6 }, mine)).toBe(false);
    expect(canSeeLead({ responsible_emp_id: 5 }, mine)).toBe(true);
    expect(canSeeLead({ responsible_emp_id: null }, mine)).toBe(true);
    expect(canSeeLead({ responsible_emp_id: 6 }, { leadsAll: true, me: 5 })).toBe(true);
    expect(isOwnOffer({ draft: { responsible: 6, manager: { name: 'Інший' } } }, { custom_id: 5, name: 'Я' })).toBe(false);
    expect(isOwnOffer({ draft: { responsible: '5' } }, { custom_id: 5 })).toBe(true);
    expect(isOwnOffer({}, { custom_id: 5 })).toBe(false);
});
