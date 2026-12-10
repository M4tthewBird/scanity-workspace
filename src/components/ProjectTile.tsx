import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { hasMeetings } from '../lib/api';
import { focusElement } from '../lib/focus';
import { todayIso } from '../lib/format';
import { formatMoney, hasMoney, jobMoney } from '../lib/money';
import { groupOf, useProjectGroups } from '../lib/projectGroups';
import { pageHref } from '../lib/useRoute';
import { JOB_STAGES, PROJECT_STATES } from '../lib/types';
import type { JobStage, Meeting, Page, ProjectState } from '../lib/types';
import { liveTasks, useWorkspace } from '../lib/useWorkspace';
import { EditableText } from './EditableText';
import { EmojiPicker, IconPopover } from './EmojiPicker';
import { Icon } from './Icon';

// Zakázka má fázi (Poptávka → Vyfakturováno) a k ní jen příznak Hoří; ostatní stavy jsou pro produkty.
// Starší zakázky můžou mít v databázi Čekáme nebo Pozastaveno, ty se berou jako běžící.
export const projectState = (page: Page): ProjectState => {
  const state = page.state ?? 'active';
  if (page.kind === 'job' && state !== 'hot' && state !== 'done') return 'active';
  return state;
};

// Probíhající meeting: poslední zahájený, který ještě nebyl ukončen.
export const activeMeeting = (meetings: Meeting[]): Meeting | undefined =>
  meetings.filter((m) => !m.ended_at).sort((a, b) => b.started_at.localeCompare(a.started_at))[0];

function tasksLabel(open: number): string {
  if (open === 0) return 'Bez otevřených úkolů';
  if (open === 1) return '1 otevřený úkol';
  return `${open} ${open <= 4 ? 'otevřené úkoly' : 'otevřených úkolů'}`;
}

export function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && closeRef.current();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
  return ref;
}

interface TileProps {
  page: Page;
  onMove: (direction: -1 | 1) => void;
  canMoveBack: boolean;
  canMoveForward: boolean;
  dropHint: 'before' | 'after' | null;
  dragging: boolean;
  onDragStart: (event: ReactPointerEvent, page: Page) => void;
}

function TileMenu({ page, onMove, canMoveBack, canMoveForward }: Pick<TileProps, 'page' | 'onMove' | 'canMoveBack' | 'canMoveForward'>) {
  const { actions, pages } = useWorkspace();
  const { options, move, duplicate, normalize } = useProjectGroups();
  const [open, setOpen] = useState(false);
  const [appearance, setAppearance] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const buttonRef = useRef<HTMLButtonElement>(null);
  const current = normalize(groupOf(page));
  const colorsEnabled = pages.some((p) => p.color !== undefined);

  return (
    <div className="tile-menu" ref={ref}>
      {appearance && (
        <IconPopover
          anchor={buttonRef.current}
          onClose={() => setAppearance(false)}
          value={page.icon}
          onChange={(icon) => actions.update('pages', page.id, { icon })}
          color={page.color}
          onColorChange={colorsEnabled ? (color) => actions.update('pages', page.id, { color }) : undefined}
          colorHint={colorsEnabled ? undefined : 'Barvy karet potřebují v Supabase spustit migration-010.sql.'}
        />
      )}
      <button
        ref={buttonRef}
        type="button"
        className="icon-btn"
        aria-label={`Upravit dlaždici ${page.title || 'projekt'}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" size={16} />
      </button>
      {open && (
        <div className="popover tile-popover">
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              setOpen(false);
              setAppearance(true);
            }}
          >
            <Icon name="grid" size={16} /> Ikona a barva
          </button>
          <label className="stack-field">
            Přesunout do
            <select
              value={current}
              onChange={(e) => {
                move(page.id, e.target.value);
                setOpen(false);
              }}
            >
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <label className="stack-field">
            Duplikovat do
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) duplicate(page.id, e.target.value);
                setOpen(false);
              }}
            >
              <option value="" disabled>Vyberte skupinu…</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <button type="button" className="btn-quiet" disabled={!canMoveBack} onClick={() => onMove(-1)}>
            <Icon name="back" size={16} /> Posunout dřív
          </button>
          <button type="button" className="btn-quiet flip-icon" disabled={!canMoveForward} onClick={() => onMove(1)}>
            <Icon name="back" size={16} /> Posunout později
          </button>
          <button type="button" className="btn-quiet" onClick={() => actions.update('pages', page.id, { pinned: false })}>
            <Icon name="close" size={16} /> Odebrat z přehledu
          </button>
          {hasMeetings() && (
            <button type="button" className="btn-quiet" onClick={() => actions.update('pages', page.id, { state: 'done' })}>
              <Icon name="archive" size={16} /> Hotovo, do archivu
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ProjectTile({ page, dropHint, dragging, onDragStart, ...menu }: TileProps) {
  const workspace = useWorkspace();
  const { contacts, companies, actions } = workspace;
  const state = projectState(page);
  const open = liveTasks(workspace).filter((t) => t.page_id === page.id && !t.done);
  const today = todayIso();
  const overdue = open.filter((t) => t.due && t.due < today).length;
  const contact = contacts.find((c) => c.id === page.contact_id);
  const company = companies.find((c) => c.id === page.company_id);
  // Pro koho to je: firma (a kontakt), u zakázky bez firmy aspoň kontakt.
  const companyName = company && company.name !== page.title ? company.name : null;
  const client = page.kind === 'job' ? (companyName ?? contact?.name ?? null) : null;
  const person = companyName ? contact?.name : null;
  const colorsEnabled = workspace.pages.some((p) => p.color !== undefined);
  const money = page.kind === 'job' ? jobMoney(page, workspace.price_items) : null;
  const classes = ['project-tile', `is-${state}`, dragging && 'is-drag-source', dropHint && `drop-${dropHint}`];
  const meeting = activeMeeting(workspace.meetings);
  const notes = workspace.meeting_notes.filter((n) => n.page_id === page.id && n.body.trim());
  const latestNote = notes.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0];
  const inMeeting = meeting ? notes.filter((n) => n.meeting_id === meeting.id).length : 0;

  const addToMeeting = () => {
    if (!meeting) return;
    const id = actions.addMeetingNote(meeting.id, '', page.id);
    focusElement(`[data-meeting-note="${id}"]`);
  };

  return (
    <article className={classes.filter(Boolean).join(' ')} data-tile={page.id} data-color={page.color || undefined}>
      <header
        className="project-head"
        title="Přetáhněte pro přesun, s Alt nebo Ctrl pro kopii"
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('.tile-menu, .emoji-picker')) return;
          onDragStart(event, page);
        }}
      >
        <span className="project-grip" aria-hidden="true"><Icon name="grip" size={14} /></span>
        {/* Ikona jen když ji někdo nastavil; jinak se mění přes menu ⋯ → Ikona a barva. */}
        {page.icon && (
          <EmojiPicker
            variant="tile"
            label={`Ikona a barva: ${page.title || 'projekt'}`}
            value={page.icon}
            onChange={(icon) => actions.update('pages', page.id, { icon })}
            color={page.color}
            onColorChange={colorsEnabled ? (color) => actions.update('pages', page.id, { color }) : undefined}
            colorHint={colorsEnabled ? undefined : 'Barvy karet potřebují v Supabase spustit migration-010.sql.'}
          />
        )}
        <div className="project-name">
          <a className="project-title" href={pageHref(page.id)} draggable={false}>{page.title || 'Bez názvu'}</a>
          {client && (
            <span className="project-client" title={[client, person].filter(Boolean).join(' · ')}>
              <strong>{client}</strong>
              {person && <span>{person}</span>}
            </span>
          )}
        </div>
        <TileMenu page={page} {...menu} />
      </header>

      {money && hasMoney(money.offered) && (
        <p className="project-value">
          <strong>{formatMoney(money.offered)}</strong>
          {hasMoney(money.approved) && <span className="is-approved">schváleno {formatMoney(money.approved)}</span>}
        </p>
      )}

      <EditableText
        className="project-status"
        placeholder="Napište, jak to teď vypadá…"
        aria-label={`Status: ${page.title || 'projekt'}`}
        multiline
        table="pages"
        rowId={page.id}
        value={page.status ?? ''}
        onValueChange={(status) => actions.update('pages', page.id, { status }, true)}
      />

      {latestNote && (
        <p className="project-note" title={latestNote.body}>
          <Icon name="note" size={13} /> {latestNote.body}
        </p>
      )}

      {meeting && (
        <button type="button" className={`tile-meeting ${inMeeting ? 'has-notes' : ''}`} onClick={addToMeeting}>
          <Icon name="plus" size={14} /> Do zápisu{inMeeting > 0 && ` · ${inMeeting}`}
        </button>
      )}

      <footer className="project-foot">
        <ProjectStatus page={page} />
        <a className="project-meta" href={pageHref(page.id)} draggable={false}>
          {tasksLabel(open.length)}
          {overdue > 0 && <span className="is-overdue"> · {overdue} po termínu</span>}
        </a>
      </footer>
    </article>
  );
}

// Stav projektu: u zakázky fáze a přepínač Hoří, u produktu stav.
export function ProjectStatus({ page }: { page: Page }) {
  return page.kind === 'job' ? <JobStatus page={page} /> : <StatePill page={page} />;
}

function JobStatus({ page }: { page: Page }) {
  const { actions } = useWorkspace();
  const hot = page.state === 'hot';
  const stage = page.stage ?? 'poptavka';
  return (
    <span className="job-status">
      <select
        className={`state-pill stage-pill is-${stage}`}
        aria-label={`Fáze: ${page.title || 'zakázka'}`}
        value={stage}
        onChange={(e) => actions.setJobStage(page.id, e.target.value as JobStage)}
      >
        {JOB_STAGES.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
      <button
        type="button"
        className={`hot-toggle ${hot ? 'is-on' : ''}`}
        aria-pressed={hot}
        aria-label={hot ? 'Hoří: vypnout' : 'Označit, že hoří'}
        title={hot ? 'Hoří (klikněte pro vypnutí)' : 'Označit, že hoří'}
        onClick={() => actions.update('pages', page.id, { state: hot ? 'active' : 'hot' })}
      >
        <Icon name="flame" size={15} />
        {hot && <span>Hoří</span>}
      </button>
    </span>
  );
}

export function StatePill({ page }: { page: Page }) {
  const { actions } = useWorkspace();
  const state = projectState(page);
  // Hotovo potřebuje migration-006.sql, bez ní by zápis selhal na kontrole v databázi.
  const states = PROJECT_STATES.filter((s) => s.id !== 'done' || hasMeetings());
  return (
    <select
      className={`state-pill is-${state}`}
      aria-label={`Stav: ${page.title || 'projekt'}`}
      value={state}
      onChange={(e) => actions.update('pages', page.id, { state: e.target.value as ProjectState })}
    >
      {states.map((s) => (
        <option key={s.id} value={s.id}>{s.label}</option>
      ))}
    </select>
  );
}

// Plus vedle názvu skupiny: založí nový projekt, nebo připne existující.
export function AddButton({ candidates, onPick, onCreate, label }: {
  candidates: Page[];
  onPick: (id: string) => void;
  onCreate: (title: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const close = () => {
    setOpen(false);
    setTitle('');
  };
  const ref = useOutsideClose(open, close);

  return (
    <div className="add-button" ref={ref}>
      <button type="button" className="icon-btn group-add" aria-label={label} title={label} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <Icon name="plus" size={16} />
      </button>
      {open && (
    <div className="popover add-popover">
      <form
        className="add-tile-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) onCreate(title.trim());
          close();
        }}
      >
        <input
          autoFocus
          placeholder="Název nového projektu"
          aria-label="Název nového projektu"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button className="btn-primary" disabled={!title.trim()}>Založit</button>
      </form>
      {candidates.length > 0 && (
        <select
          aria-label="Připnout existující"
          value=""
          onChange={(e) => {
            if (e.target.value) onPick(e.target.value);
            close();
          }}
        >
          <option value="" disabled>nebo připnout existující…</option>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>{p.title || 'Bez názvu'}</option>
          ))}
        </select>
      )}
    </div>
      )}
    </div>
  );
}
