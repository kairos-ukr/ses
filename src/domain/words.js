// Українські слова з числом: count(3, 'день', 'дні', 'днів') → «3 дні»
export const plural = (n, one, few, many) => {
    const a = Math.abs(Number(n) || 0) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b === 1) return one;
    return b >= 2 && b <= 4 ? few : many;
};
export const count = (n, one, few, many) => `${n} ${plural(n, one, few, many)}`;
