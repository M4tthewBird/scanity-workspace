import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { useColumnOrder } from '../lib/columnOrder';
import { formatMoney, hasMoney, jobMoney, sumMoney } from '../lib/money';
import { byPosition } from '../lib/order';
import { DEV_UNSORTED, groupOf, NO_GROUP, useProjectGroups } from '../lib/projectGroups';
import { pageHref } from '../lib/useRoute';
import type { Page } from '../lib/types';
import { dropIndex, usePointerDrag } from '../lib/usePointerDrag';
import type { PointerDrag } from '../lib/usePointerDrag';
import { useWorkspace } from '../lib/useWorkspace';
import { EditableText } from './EditableText';
import { PageIcon } from './PageIcon';
import { Icon } from './Icon';
import { AddButton, ProjectTile } from './ProjectTile';

const STEP = 1024;

interface Target {
  group: string;
  overId: string | null;
  before: boolean;
}

// Prohodí dva sousedy. Když mají stejnou pozici, přečísluje se celá skupina.
function useSwap() {
  const { actions } = useWorkspace();
  return (list: Page[], index: number, direction: -1 | 1) => {
    const other = list[index + direction];
    const current = list[index];
    if (!other || !current) return;
    if (other.position === current.position) {
      const next = [...list];
      next.splice(index, 1);
      next.splice(index + direction, 0, current);
      next.forEach((p, i) => actions.update('pages', p.id, { position: (i + 1) * STEP }));
      return;
    }
    actions.update('pages', current.id, { position: other.position });
    actions.update('pages', other.id, { position: current.position });
  };
}

function resolveTarget(x: number, y: number, id: string): Target | null {
  const el = document.elementFromPoint(x, y);
  const groupEl = el?.closest<HTMLElement>('[data-group]');
  if (!groupEl?.dataset.group) return null;
  // Sloupce: dlaždice jsou pod sebou, rozhoduje svislá poloha.
  const hit = dropIndex(el, '[data-tile]', x, y, false);
  const overId = hit?.item.dataset.tile ?? null;
  if (overId === id) return { group: groupEl.dataset.group, overId: null, before: false };
  return { group: groupEl.dataset.group, overId, before: hit?.before ?? false };
}

function Tiles({ items, drag, onDragStart }: {
  items: Page[];
  drag: PointerDrag<Target> | null;
  onDragStart: (event: ReactPointerEvent, page: Page) => void;
}) {
  const swap = useSwap();
  return (
    <>
      {items.map((page, index) => (
        <ProjectTile
          key={page.id}
          page={page}
          canMoveBack={index > 0}
          canMoveForward={index < items.length - 1}
          onMove={(direction) => swap(items, index, direction)}
          dragging={drag?.id === page.id && !drag.copy}
          dropHint={drag?.target?.overId === page.id && drag.id !== page.id ? (drag.target.before ? 'before' : 'after') : null}
          onDragStart={onDragStart}
        />
      ))}
    </>
  );
}

// Sousední sloupce mají jiný odstín (pozadí a tečka u názvu), ať je jasné, kde člověk je.
const COLUMN_TINTS = 6;
const columnTint = (index: number) => ({ '--col': `var(--col-${index % COLUMN_TINTS})` }) as CSSProperties;

interface Column {
  key: string;
  label: string;
  kicker: string;
  items: Page[];
  dev?: boolean;
  industry?: Page;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

// Procházení sloupců: šipky nad pásem, klik na název sloupce a klávesy ← → (mimo psaní).
function useBoardNav(keys: string[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<string[]>([]);

  const measure = useCallback(() => {
    const strip = ref.current;
    if (!strip) return;
    const box = strip.getBoundingClientRect();
    const seen = [...strip.querySelectorAll<HTMLElement>('[data-group]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        // Sloupec se počítá jako vidět, když je ho v pásu aspoň polovina.
        return Math.min(r.right, box.right) - Math.max(r.left, box.left) >= r.width / 2;
      })
      .map((el) => el.dataset.group!);
    setVisible((prev) => (prev.join() === seen.join() ? prev : seen));
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, keys.join()]);

  const scrollTo = (key: string) => {
    const strip = ref.current;
    const el = strip?.querySelector<HTMLElement>(`[data-group="${CSS.escape(key)}"]`);
    if (!strip || !el) return;
    const padding = parseFloat(getComputedStyle(strip).paddingLeft) || 0;
    strip.scrollTo({ left: el.offsetLeft - padding, behavior: 'smooth' });
  };

  const first = keys.findIndex((k) => visible.includes(k));
  const last = keys.length - 1 - [...keys].reverse().findIndex((k) => visible.includes(k));
  const canBack = first > 0;
  const canForward = visible.length > 0 && last < keys.length - 1;
  const step = (direction: -1 | 1) => {
    const target = direction < 0 ? keys[first - 1] : keys[first + 1];
    if (target) scrollTo(target);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTyping(event.target)) return;
      if (document.querySelector('.popover, .icon-popover, [role="dialog"]')) return;
      if (event.key === 'ArrowLeft' && canBack) {
        event.preventDefault();
        step(-1);
      } else if (event.key === 'ArrowRight' && canForward) {
        event.preventDefault();
        step(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return { ref, visible, canBack, canForward, step, scrollTo, onScroll: measure };
}

export function ProjectBoard() {
  const { pages, price_items, actions } = useWorkspace();
  const { industries, options, pinnedIn, normalize, move, duplicate, devGroups, devLabel, createProduct } = useProjectGroups();
  const [showArchive, setShowArchive] = useState(false);
  const archived = pages
    .filter((p) => (p.kind === 'job' || p.kind === 'product') && p.state === 'done')
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  const { drag, startDrag, onClickCapture } = usePointerDrag<Target>(resolveTarget, (id, target, copy) =>
    copy ? duplicate(id, target.group, target.overId, target.before) : move(id, target.group, target.overId, target.before),
  );
  const onDragStart = (event: ReactPointerEvent, page: Page) => startDrag(event, page.id, page.title || 'Bez názvu');

  const products = byPosition(pages.filter((p) => p.kind === 'product'));
  const freeJobs = pages
    .filter((p) => p.kind === 'job' && !p.pinned && p.state !== 'done' && p.stage !== 'vyfakturovano')
    .sort((a, b) => a.title.localeCompare(b.title, 'cs'));
  const loose = pinnedIn(NO_GROUP);
  // Obor je vidět, když má připnutý projekt, byl založen přímo tady, nebo se nad něj zrovna táhne.
  const groups = industries.filter((i) => i.pinned || pinnedIn(i.id).length > 0);

  const groupClass = (group: string) =>
    `project-group ${drag?.target?.group === group ? 'is-drop-target' : ''}`;

  const pinJob = (id: string, industryId: string | null) => {
    actions.setJobIndustry(id, industryId);
    actions.update('pages', id, { pinned: true });
  };
  const createJob = (title: string, industryId: string | null) => {
    const id = actions.createJob({ title, industryId });
    actions.update('pages', id, { pinned: true });
  };

  // Všechny sloupce v jednom seznamu, ať jdou řadit a procházet šipkami.
  const columns: Column[] = [];
  for (const group of devGroups) {
    const items = pinnedIn(group);
    // Nezařazené jen když v něm něco je nebo se nad něj táhne (bez migration-007.sql je jedinou skupinou).
    if (group === DEV_UNSORTED && devGroups.length > 1 && items.length === 0 && !drag) continue;
    columns.push({ key: group, label: devLabel(group), kicker: devGroups.length > 1 ? 'Vývoj' : '', items, dev: true });
  }
  for (const industry of groups) {
    columns.push({ key: industry.id, label: industry.title || 'Bez názvu', kicker: 'Zakázky', items: pinnedIn(industry.id), industry });
  }
  if (loose.length > 0 || drag) columns.push({ key: NO_GROUP, label: 'Bez oboru', kicker: 'Zakázky', items: loose });

  const { sorted, moveColumn } = useColumnOrder(columns.map((c) => c.key));
  const ordered = sorted.map((key) => columns.find((c) => c.key === key)!);
  const nav = useBoardNav(ordered.map((c) => c.key));

  const columnSum = (items: Page[]) =>
    sumMoney(items.filter((p) => p.kind === 'job').map((p) => jobMoney(p, price_items).offered));

  const renderColumn = (column: Column, index: number) => {
    const { key, items, industry } = column;
    const sum = columnSum(items);
    return (
      <section
        className={`${groupClass(key)} ${column.dev ? 'is-dev' : ''}`}
        data-group={key}
        key={key}
        style={columnTint(index)}
      >
        <header className="group-head">
          {column.kicker && <span className="group-kicker">{column.kicker}</span>}
          {industry ? (
            <EditableText
              className="group-name"
              placeholder="Název oboru"
              aria-label="Název oboru"
              table="pages"
              rowId={industry.id}
              value={industry.title}
              onValueChange={(title) => actions.update('pages', industry.id, { title }, true)}
            />
          ) : (
            <h2 className="group-name is-fixed">{column.label}</h2>
          )}
          {column.dev ? (
            <AddButton
              label="Přidat produkt"
              candidates={products.filter((p) => !p.pinned && p.state !== 'done' && normalize(groupOf(p)) === key)}
              onPick={(id) => actions.update('pages', id, { pinned: true })}
              onCreate={(title) => createProduct(key, { title, pinned: true })}
            />
          ) : industry ? (
            <AddButton
              label="Přidat projekt"
              candidates={freeJobs}
              onPick={(id) => pinJob(id, industry.id)}
              onCreate={(title) => createJob(title, industry.id)}
            />
          ) : null}
          {hasMoney(sum) && <span className="group-sum" title="Hodnota zakázek ve sloupci">{formatMoney(sum)}</span>}
          <div className="group-actions">
            <button type="button" className="icon-btn group-left" aria-label={`Posunout sloupec ${column.label} doleva`} title="Posunout sloupec doleva" disabled={index === 0} onClick={() => moveColumn(key, -1)}>
              <Icon name="back" size={15} />
            </button>
            <button type="button" className="icon-btn group-right" aria-label={`Posunout sloupec ${column.label} doprava`} title="Posunout sloupec doprava" disabled={index === ordered.length - 1} onClick={() => moveColumn(key, 1)}>
              <Icon name="back" size={15} />
            </button>
            {industry && items.length === 0 && (
              <button type="button" className="icon-btn" aria-label="Skrýt prázdný obor" title="Skrýt prázdný obor" onClick={() => actions.update('pages', industry.id, { pinned: false })}>
                <Icon name="close" size={15} />
              </button>
            )}
          </div>
        </header>
        <div className="project-grid">
          <Tiles items={items} drag={drag} onDragStart={onDragStart} />
          {items.length === 0 && (
            <p className="empty-note drop-note">
              {key === NO_GROUP
                ? 'Sem pusťte projekt bez oboru'
                : column.dev
                  ? 'Žádný produkt. Přidejte ho plusem u názvu nebo sem některý přetáhněte.'
                  : 'Prázdný obor. Přidejte projekt plusem u názvu nebo sem některý přetáhněte.'}
            </p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className={`project-board ${drag ? 'is-dragging-tile' : ''}`} onClickCapture={onClickCapture}>
      {ordered.length > 1 && (
        <nav className="board-nav" aria-label="Sloupce">
          <button type="button" className="icon-btn board-step" aria-label="Předchozí sloupec" title="Předchozí sloupec (←)" disabled={!nav.canBack} onClick={() => nav.step(-1)}>
            <Icon name="back" size={18} />
          </button>
          <div className="board-tabs">
            {ordered.map((c) => (
              <button
                type="button"
                key={c.key}
                style={columnTint(ordered.indexOf(c))}
                className={`board-tab ${nav.visible.includes(c.key) ? 'is-visible' : ''}`}
                onClick={() => nav.scrollTo(c.key)}
              >
                {c.label}
                <span className="count">{c.items.length}</span>
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn board-step is-next" aria-label="Další sloupec" title="Další sloupec (→)" disabled={!nav.canForward} onClick={() => nav.step(1)}>
            <Icon name="back" size={18} />
          </button>
        </nav>
      )}
      <div className="board-columns" ref={nav.ref} onScroll={nav.onScroll}>
        {ordered.map(renderColumn)}
        <button
          type="button"
          className="board-add-column"
          onClick={() => actions.createPage('industry', { title: '', icon: '🗂️', pinned: true })}
        >
          <Icon name="plus" size={16} /> Nový obor
        </button>
      </div>

      <div className="board-foot">
        {archived.length > 0 && (
          <button type="button" className="btn-quiet" aria-expanded={showArchive} onClick={() => setShowArchive(!showArchive)}>
            <Icon name="archive" size={16} /> Archiv <span className="count">{archived.length}</span>
          </button>
        )}
      </div>

      {showArchive && archived.length > 0 && (
        <section className="archive" aria-label="Archiv hotových projektů">
          {archived.map((page) => (
            <div className="archive-row" key={page.id}>
              <PageIcon icon={page.icon} className="inline-icon" />
              <a href={pageHref(page.id)}>{page.title || 'Bez názvu'}</a>
              <span className="archive-group">{options.find((o) => o.id === normalize(groupOf(page)))?.label}</span>
              {page.status && <span className="archive-status">{page.status}</span>}
              <button type="button" className="btn-quiet" onClick={() => move(page.id, normalize(groupOf(page)))}>
                Obnovit
              </button>
            </div>
          ))}
        </section>
      )}

      {drag && (
        <div className="drag-ghost tile-ghost" style={{ left: drag.x, top: drag.y }}>
          {drag.copy && <span className="ghost-copy">+ kopie</span>}
          {drag.label}
        </div>
      )}
    </div>
  );
}
