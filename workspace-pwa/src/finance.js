import { btn, e, empty } from './ui.js';
export const euro = (n) =>
  new Intl.NumberFormat('bg-BG', { currency: 'EUR', style: 'currency' }).format(n / 100);
export function cents(v) {
  if (!/^\d{1,8}([.,]\d{1,2})?$/.test(v)) throw Error('Невалидна сума');
  const [a, b = ''] = v.split(/[.,]/),
    n = Number(a) * 100 + Number(b.padEnd(2, '0'));
  if (n <= 0 || n > 1e9) throw Error('Невалидна сума');
  return n;
}
export function totals(rows) {
  let income = 0,
    cost = 0,
    expected = 0;
  for (const x of rows) {
    if (x.archived) continue;
    if (x.status === 'Платено') {
      if (x.type === 'Приход') income += x.amountCents;
      else if (x.type === 'Разход') cost += x.amountCents;
    } else if (x.type === 'Приход' && x.status === 'Очаква се') expected += x.amountCents;
  }
  return { income, cost, expected, net: income - cost };
}
export const kinds = { income: 'Приходи', cost: 'Разходи', expected: 'Очаквани', net: 'Баланс' };
export const matches = (x, k) =>
  !k ||
  (k === 'net'
    ? x.status === 'Платено' && x.type !== 'Цел'
    : k === 'expected'
      ? x.status === 'Очаква се' && x.type === 'Приход'
      : x.status === 'Платено' && x.type === (k === 'income' ? 'Приход' : 'Разход'));
export function chart(rows) {
  if (!rows.length) return empty;
  const t = totals(rows),
    max = Math.max(...Object.values(t), 1);
  const goal = rows.filter((x) => x.type === 'Цел').reduce((n, x) => n + x.amountCents, 0);
  return (
    '<div class="panel">' +
    (goal
      ? '<small>Цел · ' + euro(goal) + ' · ' + Math.round((t.income / goal) * 100) + '%</small>'
      : '') +
    Object.entries(t)
      .map(([k, n]) =>
        btn(
          'money:' + k,
          `<span>${kinds[k]}</span><b>${e(euro(n))}</b><meter max="${max}" value="${Math.abs(n)}"></meter>`,
          'bar ' + k,
        ),
      )
      .join('') +
    '</div>'
  );
}
