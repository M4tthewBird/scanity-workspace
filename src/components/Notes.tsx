import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { hasNotes } from '../lib/api';
import { focusElement } from '../lib/focus';
import { byPosition } from '../lib/order';
import { QUICK_TOPIC, splitTopic } from '../lib/quickNote';
import { QUOTES_TOPIC } from '../lib/quotes';
import { sameText } from '../lib/text';
import type { Note, Topic } from '../lib/types';
import { useWorkspace } from '../lib/useWorkspace';
import { EditableText } from './EditableText';
import { Icon } from './Icon';

const focusNote = (id: string) => focusElement(`[data-note="${id}"]`);

// Poznámky: karta pro každé téma (třeba „Realitní trh“, „Autobazary“) a v ní rychlé poznámky po řádcích.
// Psaní jako v poznámkovém bloku: Enter založí další řádek, Backspace v prázdném řádku ho smaže.
export function Notes() {
  const { topics, actions } = useWorkspace();
  const items = byPosition(topics);

  if (!hasNotes()) {
    return (
      <div className="view">
        <h1 className="view-title">Poznámky</h1>
        <p className="empty-note">Poznámky potřebují v Supabase spustit <code>supabase/migration-008.sql</code>.</p>
      </div>
    );
  }

  const newTopic = () => focusElement(`[data-topic-title="${actions.createTopic()}"]`);

  return (
    <div className="view view-wide">
      <div className="toolbar">
        <h1>Poznámky</h1>
        <button type="button" className="btn-primary" onClick={newTopic}>
          <Icon name="plus" size={16} /> Nové téma
        </button>
      </div>
      {items.length === 0 && (
        <p className="empty-note">
          Založte první téma, třeba „Realitní trh“, a pište do něj myšlenky po řádcích.
        </p>
      )}
      <div className="topic-grid">
        {items.map((topic) => <TopicCard key={topic.id} topic={topic} />)}
        <button type="button" className="topic-new" onClick={newTopic}>
          <Icon name="plus" size={18} /> Nové téma
        </button>
      </div>
    </div>
  );
}

function TopicCard({ topic }: { topic: Topic }) {
  const { notes, actions } = useWorkspace();
  const lines = byPosition(notes.filter((n) => n.topic_id === topic.id));
  const [draft, setDraft] = useState('');

  const remove = () => {
    const filled = lines.filter((n) => n.body.trim()).length;
    const question = `Smazat téma „${topic.title || 'Bez názvu'}“${filled ? ` i s poznámkami (${filled})` : ''}? Tuto akci nelze vrátit.`;
    if (!filled || window.confirm(question)) actions.deleteTopic(topic.id);
  };

  // Spodní řádek na rychlé psaní: Enter poznámku uloží a pole zůstane připravené na další.
  const onDraftKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!draft.trim()) return;
    actions.addNote(topic.id, draft.trim());
    setDraft('');
  };

  return (
    <article className="topic-card">
      <header className="topic-head">
        <EditableText
          className="topic-title"
          placeholder="Téma"
          aria-label="Název tématu"
          data-topic-title={topic.id}
          table="topics"
          rowId={topic.id}
          value={topic.title}
          onValueChange={(title) => actions.update('topics', topic.id, { title }, true)}
          onKeyDown={(event) => {
            // Hned, ne až v dalším snímku: jinak by první napsané písmeno skončilo ještě v názvu.
            if (event.key === 'Enter') document.querySelector<HTMLInputElement>(`[data-topic-draft="${topic.id}"]`)?.focus();
          }}
        />
        <button type="button" className="icon-btn topic-delete" aria-label="Smazat téma" title="Smazat téma" onClick={remove}>
          <Icon name="trash" size={15} />
        </button>
      </header>
      <ul className="note-list">
        {lines.map((note, index) => (
          <NoteLine key={note.id} note={note} previous={lines[index - 1]} />
        ))}
      </ul>
      <input
        className="note-draft"
        placeholder="Napište myšlenku a Enter…"
        aria-label={`Nová poznámka: ${topic.title || 'téma'}`}
        data-topic-draft={topic.id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onDraftKey}
        onBlur={() => {
          if (draft.trim()) actions.addNote(topic.id, draft.trim());
          setDraft('');
        }}
      />
    </article>
  );
}

function NoteLine({ note, previous }: { note: Note; previous?: Note }) {
  const { actions } = useWorkspace();
  const when = note.created_at ? new Date(note.created_at).toLocaleDateString('cs-CZ') : '';

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = event.currentTarget;
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      focusNote(actions.addNote(note.topic_id, '', note.id));
    } else if (event.key === 'Backspace' && el.value === '') {
      event.preventDefault();
      actions.remove('notes', note.id);
      if (previous) focusNote(previous.id);
      else focusElement(`[data-topic-draft="${note.topic_id}"]`);
    }
  };

  return (
    <li className="note-line" title={when ? `Zapsáno ${when}` : undefined}>
      <span className="note-dot" aria-hidden="true" />
      <EditableText
        className="note-text"
        aria-label="Poznámka"
        multiline
        data-note={note.id}
        table="notes"
        rowId={note.id}
        value={note.body}
        onValueChange={(body) => actions.update('notes', note.id, { body }, true)}
        onKeyDown={onKeyDown}
      />
    </li>
  );
}

const RECENT_IDEAS = 6;

// Blok Nápady na Přehledu: rychlý zápis do vybraného tématu (nebo „Téma: nápad“) a pár posledních
// poznámek. Všechno se ukládá do stejných témat jako karta Poznámky.
export function IdeasCard() {
  const { topics, notes, actions } = useWorkspace();
  const [topicId, setTopicId] = useState('');
  const [draft, setDraft] = useState('');
  // Citáty nejsou nápady: do výběru ani do posledních nepatří.
  const quoteTopic = topics.find((t) => sameText(t.title, QUOTES_TOPIC));
  const ordered = byPosition(topics).filter((t) => t.title.trim() && !sameText(t.title, QUICK_TOPIC) && t !== quoteTopic);
  const titleOf = (id: string) => topics.find((t) => t.id === id)?.title || 'Bez tématu';
  // Čerstvě vložená poznámka ještě nemá created_at ze serveru, patří úplně nahoru.
  const recent = notes
    .filter((n) => n.body.trim() && n.topic_id !== quoteTopic?.id)
    .sort((a, b) => (b.created_at ?? '9999').localeCompare(a.created_at ?? '9999'))
    .slice(0, RECENT_IDEAS);

  const save = () => {
    const { topic, body } = splitTopic(draft);
    if (!body) return;
    const target = topic
      ? actions.ensureTopic(topic).id
      : topics.some((t) => t.id === topicId)
        ? topicId
        : actions.ensureTopic(QUICK_TOPIC).id;
    actions.addNote(target, body);
    if (topic) setTopicId(target);
    setDraft('');
  };

  return (
    <section className="dash-block ideas-card">
      <h2>
        Nápady
        <a className="ideas-all" href="#/notes">Všechny poznámky</a>
      </h2>
      {!hasNotes() ? (
        <p className="empty-note">Nápady potřebují v Supabase spustit <code>supabase/migration-008.sql</code>.</p>
      ) : (
        <>
          <div className="ideas-quick">
            <select aria-label="Téma nápadu" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">{QUICK_TOPIC}</option>
              {ordered.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <input
              aria-label="Nový nápad"
              placeholder="Nápad… nebo Téma: nápad"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  save();
                }
              }}
            />
            <button type="button" className="icon-btn" aria-label="Uložit nápad" disabled={!draft.trim()} onClick={save}>
              <Icon name="plus" size={18} />
            </button>
          </div>
          {recent.length === 0 && <p className="empty-note">Zatím žádný nápad. Napište první nahoře.</p>}
          <ul className="ideas-recent">
            {recent.map((n) => (
              <li key={n.id}>
                <a href="#/notes">
                  <span className="note-dot" aria-hidden="true" />
                  <span className="ideas-text">{n.body}</span>
                  <span className="ideas-topic">{titleOf(n.topic_id)}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
