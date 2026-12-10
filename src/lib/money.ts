import type { Page, PriceItem } from './types';

const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });

export interface Money {
  min: number;
  max: number;
}

export const NO_MONEY: Money = { min: 0, max: 0 };

const add = (a: Money, b: Money): Money => ({ min: a.min + b.min, max: a.max + b.max });
export const sumMoney = (list: Money[]): Money => list.reduce(add, NO_MONEY);
export const hasMoney = (money: Money) => money.max > 0;

export function formatRange(from: number | null, to: number | null, suffix = ''): string {
  if (from === null) return '';
  const range = to !== null && to !== from ? `${number.format(from)}–${number.format(to)}` : number.format(from);
  return `${range} Kč${suffix}`;
}

export const formatMoney = (money: Money) => formatRange(money.min, money.max);

const COMMITTED_STAGES = new Set(['realizace', 'predano', 'vyfakturovano']);

// Hodnota zakázky: z cenotvorby (jednorázové položky bez zamítnutých), jinak z pole Cena.
// Schválené jsou schválené položky; bez cenotvorby celá cena, jakmile je zakázka v realizaci.
export function jobMoney(job: Page, items: PriceItem[]): { offered: Money; approved: Money } {
  const own = items.filter((i) => i.page_id === job.id && i.unit === '' && i.status !== 'rejected' && i.amount !== null);
  const range = (list: PriceItem[]) =>
    sumMoney(list.map((i) => ({ min: i.amount ?? 0, max: i.amount_to ?? i.amount ?? 0 })));
  if (own.length > 0) return { offered: range(own), approved: range(own.filter((i) => i.status === 'approved')) };
  const price = job.price ?? 0;
  const whole = { min: price, max: price };
  return { offered: whole, approved: COMMITTED_STAGES.has(job.stage ?? '') ? whole : NO_MONEY };
}

// Peníze na Přehledu: co je ve hře (rozpracované zakázky), co z toho je schválené a co už je vyfakturované.
export function boardMoney(pages: Page[], items: PriceItem[]) {
  const jobs = pages.filter((p) => p.kind === 'job');
  const open = jobs.filter((j) => j.stage !== 'vyfakturovano' && j.state !== 'done').map((j) => jobMoney(j, items));
  const invoiced = jobs
    .filter((j) => j.stage === 'vyfakturovano')
    .map((j) => {
      const money = jobMoney(j, items);
      return hasMoney(money.approved) ? money.approved : money.offered;
    });
  return {
    inPlay: sumMoney(open.map((m) => m.offered)),
    approved: sumMoney(open.map((m) => m.approved)),
    invoiced: sumMoney(invoiced),
  };
}
