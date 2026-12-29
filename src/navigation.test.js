import { mainNav, MAIN_NAV, navItems } from './navigation';
import { BUILTIN_TEMPLATES, effectivePerms, makeCan } from './domain/access';

const as = (key, extra = {}) => {
    const perms = effectivePerms({ template: BUILTIN_TEMPLATES.find(t => t.key === key), overrides: {}, unrestricted: false });
    return { isOffice: true, perms, can: makeCan(perms), ...extra };
};
const keys = (auth) => mainNav(auth).map(i => i.key);

test('офіс: щоденна робота, далі продажі в порядку процесу й виконання', () => {
    const list = keys(as('office'));
    expect(list.slice(0, 7)).toEqual(['today', 'tasks', 'planning', 'leads', 'clients', 'offers', 'installations']);
    expect(list).toContain('payments');
});

test('комірник починає зі складу, а не з клієнтів', () => {
    expect(keys(as('storekeeper')).slice(0, 2)).toEqual(['inventory', 'provisioning']);
});

test('жоден пункт не повторюється', () => {
    ['director', 'admin', 'office', 'sales', 'designer', 'procurement', 'accountant', 'marketing', 'storekeeper'].forEach(k => {
        const flat = keys(as(k));
        expect(new Set(flat).size).toBe(flat.length);
        flat.forEach(x => expect(MAIN_NAV.some(i => i.key === x)).toBe(true));
    });
    expect(navItems(as('office')).some(i => i.key === 'leads' && i.to === '/leads')).toBe(true);
});
