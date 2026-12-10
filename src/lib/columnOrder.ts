import { useState } from 'react';

const STORAGE_KEY = 'scanity-column-order';

function load(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

// Pořadí sloupců na Přehledu si každý nastaví po svém (localStorage). Sloupce, které v uloženém
// pořadí nejsou (nový obor), přijdou na konec ve výchozím pořadí.
export function useColumnOrder(keys: string[]) {
  const [order, setOrder] = useState<string[]>(load);
  const rank = (key: string) => {
    const index = order.indexOf(key);
    return index >= 0 ? index : order.length + keys.indexOf(key);
  };
  const sorted = [...keys].sort((a, b) => rank(a) - rank(b));

  const moveColumn = (key: string, direction: -1 | 1) => {
    const list = [...sorted];
    const index = list.indexOf(key);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    // Ponechat i klíče sloupců, které teď nejsou vidět (prázdný Nezařazené apod.).
    const next = [...list, ...order.filter((k) => !list.includes(k))];
    setOrder(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Bez localStorage (anonymní režim) platí pořadí jen do obnovení stránky.
    }
  };

  return { sorted, moveColumn };
}
