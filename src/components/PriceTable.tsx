import { useEffect, useState } from 'react';
import { hasPrices } from '../lib/api';
import { byPosition } from '../lib/order';
import { PRICE_STATUSES, PRICE_UNITS } from '../lib/types';
import type { PriceItem, PriceUnit } from '../lib/types';
import { useWorkspace } from '../lib/useWorkspace';
import { EditableText } from './EditableText';
import { Icon } from './Icon';

const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });

function formatRange(from: number | null, to: number | null, unit: PriceUnit = ''): string {
  if (from === null) return '';
  const suffix = PRICE_UNITS.find((u) => u.id === unit)?.suffix ?? '';
  const range = to !== null && to !== from ? `${number.format(from)}–${number.format(to)}` : number.format(from);
  return `${range} Kč${suffix}`;
}

// „15000-25000“, „15-25000“, „15 000–25 000 Kč“, „10k“ i „15–25 tis.“ → { amount, amount_to }.
export function parseRange(text: string): { amount: number | null; amount_to: number | null } {
  const clean = text
    .toLowerCase()
    .replace(/\/.*$/, '')
    .replace(/kč|czk|,-/g, '')
    .replace(/[\s\u00a0\u202f.]/g, '');
  const thousands = /(k|tis)$/.test(clean);
  const parts = clean
    .replace(/k|tis/g, '')
    .split(/[-–—]/)
    .map((part) => Number(part.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => (thousands ? value * 1000 : value));
  if (parts.length === 0) return { amount: null, amount_to: null };
  let from = Math.min(...parts);
  const to = Math.max(...parts);
  // „15-25000“ znamená 15 000–25 000.
  if (from * 100 < to) from *= 1000;
  return { amount: Math.round(from), amount_to: to !== from ? Math.round(to) : null };
}

function PriceInput({ item }: { item: PriceItem }) {
  const { actions } = useWorkspace();
  const shown = formatRange(item.amount, item.amount_to);
  const [draft, setDraft] = useState(shown);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(shown);
  }, [shown, editing]);

  const save = () => {
    setEditing(false);
    const next = parseRange(draft);
    if (next.amount !== item.amount || next.amount_to !== item.amount_to) actions.update('price_items', item.id, next);
    setDraft(formatRange(next.amount, next.amount_to));
  };

  return (
    <input
      className="price-amount"
      aria-label={`Cena: ${item.title || 'položka'}`}
      placeholder="Cena"
      inputMode="text"
      value={draft}
      onFocus={() => setEditing(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(shown);
          setEditing(false);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function PriceRow({ item }: { item: PriceItem }) {
  const { actions } = useWorkspace();
  return (
    <div className={`price-row is-${item.status}`}>
      <div className="price-name">
        <EditableText
          className="price-title"
          placeholder="Položka"
          aria-label="Položka"
          table="price_items"
          rowId={item.id}
          value={item.title}
          onValueChange={(title) => actions.update('price_items', item.id, { title }, true)}
        />
        <EditableText
          className="price-notes"
          placeholder="Poznámka"
          aria-label={`Poznámka: ${item.title || 'položka'}`}
          table="price_items"
          rowId={item.id}
          value={item.notes}
          onValueChange={(notes) => actions.update('price_items', item.id, { notes }, true)}
        />
      </div>
      <PriceInput item={item} />
      <select
        className="price-unit"
        aria-label="Typ ceny"
        value={item.unit}
        onChange={(e) => actions.update('price_items', item.id, { unit: e.target.value as PriceUnit })}
      >
        {PRICE_UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
      </select>
      <select
        className={`state-pill price-status is-${item.status}`}
        aria-label="Stav ceny"
        value={item.status}
        onChange={(e) => actions.update('price_items', item.id, { status: e.target.value as PriceItem['status'] })}
      >
        {PRICE_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <button
        type="button"
        className="icon-btn price-delete"
        aria-label={`Smazat ${item.title || 'položku'}`}
        onClick={() => {
          if (!item.title.trim() || window.confirm(`Smazat položku „${item.title}“?`)) actions.remove('price_items', item.id);
        }}
      >
        <Icon name="trash" size={16} />
      </button>
    </div>
  );
}

function sum(items: PriceItem[]): string {
  const priced = items.filter((i) => i.amount !== null);
  if (priced.length === 0) return '';
  const from = priced.reduce((total, i) => total + (i.amount ?? 0), 0);
  const to = priced.reduce((total, i) => total + (i.amount_to ?? i.amount ?? 0), 0);
  return formatRange(from, to);
}

// Cenotvorba zakázky: položky, cena nebo rozpětí, jednorázově / za hodinu / měsíčně a stav schválení.
// Součet jednorázových položek bez zamítnutých, zvlášť schválené.
export function PriceTable({ pageId }: { pageId: string }) {
  const { price_items, actions } = useWorkspace();
  const [draft, setDraft] = useState('');

  if (!hasPrices()) {
    return (
      <section className="price-table">
        <h2 className="group-title">Cenotvorba</h2>
        <p className="empty-note">Cenotvorba potřebuje v Supabase spustit <code>supabase/migration-009.sql</code>.</p>
      </section>
    );
  }

  const items = byPosition(price_items.filter((p) => p.page_id === pageId));
  const oneOff = items.filter((i) => i.unit === '' && i.status !== 'rejected');
  const total = sum(oneOff);
  const approved = sum(oneOff.filter((i) => i.status === 'approved'));
  const recurring = items.filter((i) => i.unit !== '' && i.status !== 'rejected' && i.amount !== null);

  const add = () => {
    if (!draft.trim()) return;
    actions.addPriceItem(pageId, draft);
    setDraft('');
  };

  return (
    <section className="price-table">
      <h2 className="group-title">
        Cenotvorba <span className="count">{items.length}</span>
      </h2>
      {items.map((item) => <PriceRow key={item.id} item={item} />)}
      <input
        className="note-draft price-draft"
        placeholder="Přidat položku a Enter…"
        aria-label="Nová položka cenotvorby"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === 'Enter') add();
        }}
      />
      {(total || recurring.length > 0) && (
        <dl className="price-summary">
          {total && (
            <div>
              <dt>Jednorázově celkem</dt>
              <dd>{total}</dd>
            </div>
          )}
          {approved && (
            <div className="is-approved">
              <dt>Z toho schváleno</dt>
              <dd>{approved}</dd>
            </div>
          )}
          {recurring.map((i) => (
            <div key={i.id}>
              <dt>{i.title || 'Bez názvu'}</dt>
              <dd>{formatRange(i.amount, i.amount_to, i.unit)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
