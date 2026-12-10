import { addDays, todayIso } from '../lib/format';
import { useState } from 'react';
import { boardMoney, formatMoney, hasMoney } from '../lib/money';
import { DEFAULT_QUOTES, formatQuote, QUOTES_TOPIC, quotesFrom } from '../lib/quotes';
import { byPosition } from '../lib/order';
import { sameText } from '../lib/text';
import { pageHref } from '../lib/useRoute';
import type { Task } from '../lib/types';
import { liveTasks, useWorkspace } from '../lib/useWorkspace';
import { Icon } from './Icon';
import { TaskListRow } from './Overview';
import { hasMeetings, hasNotes } from '../lib/api';
import { MeetingCard } from './Meetings';
import { IdeasCard } from './Notes';
import { ProjectBoard } from './ProjectBoard';
import { projectState } from './ProjectTile';

const WEEK = 7;
const FEED_SIZE = 10;
const MINE_SIZE = 8;

function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return `1 ${one}`;
  return `${count} ${count >= 2 && count <= 4 ? few : many}`;
}

function timeAgo(value: string): string {
  const minutes = Math.round((Date.now() - Date.parse(value)) / 60000);
  if (minutes < 1) return 'právě teď';
  if (minutes < 60) return `před ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `před ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'včera' : `před ${days} dny`;
}

interface FeedItem {
  key: string;
  at: string;
  who?: string;
  text: string;
  href: string;
}

// Citát nahoře na Přehledu: náhodný při načtení, klik ukáže další. Vlastní citáty jsou řádky
// tématu „Citáty“ v Poznámkách („text — autor“); dokud tam nic není, platí výchozí sada.
function QuoteHead() {
  const { topics, notes, actions } = useWorkspace();
  const { quotes, topic } = quotesFrom(topics, notes);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const quote = quotes[seed % quotes.length];

  const next = () => {
    if (quotes.length < 2) return;
    let value = seed;
    while (value % quotes.length === seed % quotes.length) value = Math.floor(Math.random() * 1_000_000);
    setSeed(value);
  };

  // Téma Citáty se založí s výchozí sadou, ať jde upravovat a mazat, a otevře se Poznámky.
  const edit = () => {
    if (!topic) {
      const id = actions.ensureTopic(QUOTES_TOPIC).id;
      for (const q of DEFAULT_QUOTES) actions.addNote(id, formatQuote(q));
    }
    location.hash = '#/notes';
  };

  return (
    <figure className="dash-quote">
      <blockquote>
        <button
          type="button"
          className={`quote-text ${quote.text.length > 200 ? 'is-longer' : quote.text.length > 110 ? 'is-long' : ''}`}
          title="Další citát"
          onClick={next}
        >
          {quote.text}
        </button>
      </blockquote>
      <figcaption>
        {quote.author && <span className="quote-author">{quote.author}</span>}
        {hasNotes() && (
          <button type="button" className="quote-edit" onClick={edit}>
            Upravit citáty
          </button>
        )}
      </figcaption>
    </figure>
  );
}

function Column({ title, count, className, children }: { title: string; count?: number; className?: string; children: React.ReactNode }) {
  return (
    <section className={`dash-block ${className ?? ''}`}>
      <h2>
        {title}
        {count !== undefined && <span className="count">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

// Hoří: priorita P1, nebo termín dnes, zítra či už po něm.
function isBurning(task: Task, today: string): boolean {
  return task.priority === 'P1' || Boolean(task.due && task.due <= addDays(today, 1));
}

export function Dashboard({ onOpenTask }: { onOpenTask: (id: string) => void }) {
  const workspace = useWorkspace();
  const { pages, topics, notes, comments, members, me, price_items } = workspace;
  const money = boardMoney(pages, price_items);
  const today = todayIso();
  const tasks = liveTasks(workspace);
  const open = tasks.filter((t) => !t.done);
  const jobs = pages.filter((p) => p.kind === 'job');
  const pinned = [
    ...byPosition(pages.filter((p) => p.pinned && p.kind === 'product')),
    ...byPosition(pages.filter((p) => p.pinned && p.kind === 'job')),
  ];
  // Bez migration-004.sql sloupec pinned v datech vůbec není.
  const migrated = pages.length === 0 || pages.some((p) => p.pinned !== undefined);

  const hotProjects = pinned.filter((p) => projectState(p) === 'hot');
  const byUrgency = (a: Task, b: Task) =>
    (a.due ?? '9999').localeCompare(b.due ?? '9999') || (a.priority ?? 'P9').localeCompare(b.priority ?? 'P9');
  const burning = open.filter((t) => isBurning(t, today)).sort(byUrgency);
  const soon = open.filter((t) => !burning.includes(t) && t.due && t.due <= addDays(today, WEEK)).sort(byUrgency);
  const mine = open.filter((t) => t.assignee === me.user_id && !burning.includes(t) && !soon.includes(t));
  const fireCount = hotProjects.length + burning.length;

  const summary = [
    fireCount > 0 && plural(fireCount, 'věc hoří', 'věci hoří', 'věcí hoří'),
    soon.length > 0 && `${plural(soon.length, 'úkol', 'úkoly', 'úkolů')} tento týden`,
  ].filter(Boolean) as string[];

  const isQuoteTopic = (id: string) => sameText(topics.find((t) => t.id === id)?.title ?? '', QUOTES_TOPIC);
  const memberName = (id: string | null) => members.find((m) => m.user_id === id)?.name;
  const pageOf = (id: string) => pages.find((p) => p.id === id);
  const taskOf = (id: string) => workspace.tasks.find((t) => t.id === id);
  const feed: FeedItem[] = [
    ...comments
      .filter((c) => c.created_at)
      .map((c): FeedItem => {
        const job = c.target_type === 'job' ? pageOf(c.target_id) : undefined;
        const task = c.target_type === 'task' ? taskOf(c.target_id) : undefined;
        const context = job?.title ?? task?.text;
        return {
          key: c.id,
          at: c.created_at!,
          who: memberName(c.author),
          text: `${c.system ? '' : 'Komentář: '}${c.body}${context ? ` (${context})` : ''}`,
          href: job ? pageHref(job.id) : task ? pageHref(task.page_id) : '#/crm',
        };
      }),
    ...notes
      .filter((n) => n.created_at && n.body.trim() && !isQuoteTopic(n.topic_id))
      .map((n): FeedItem => {
        const topic = topics.find((t) => t.id === n.topic_id)?.title;
        return { key: n.id, at: n.created_at!, who: memberName(n.created_by), text: `${topic || 'Poznámka'}: ${n.body}`, href: '#/notes' };
      }),
    ...tasks
      .filter((t) => t.done && t.updated_at)
      .map((t): FeedItem => ({ key: t.id, at: t.updated_at!, text: `Hotovo: ${t.text || 'Nový úkol'}`, href: pageHref(t.page_id) })),
    ...tasks
      .filter((t) => !t.done && t.created_at && t.text)
      .map((t): FeedItem => ({ key: `${t.id}-new`, at: t.created_at!, who: memberName(t.created_by), text: `Nový úkol: ${t.text}`, href: pageHref(t.page_id) })),
    ...jobs
      .filter((j) => j.created_at)
      .map((j): FeedItem => ({ key: j.id, at: j.created_at!, text: `Nová zakázka: ${j.title || 'Bez názvu'}`, href: pageHref(j.id) })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, FEED_SIZE);

  return (
    <div className="view dash">
      <header className="dash-head">
        <QuoteHead />
        <p className="dash-summary">{summary.length > 0 ? `${summary.join(', ')}.` : 'Všechno je v klidu.'}</p>
        {(hasMoney(money.inPlay) || hasMoney(money.invoiced)) && (
          <dl className="dash-money" aria-label="Peníze v zakázkách">
            <div>
              <dt>Ve hře</dt>
              <dd>{formatMoney(money.inPlay)}</dd>
            </div>
            <div className="is-approved">
              <dt>Z toho schváleno</dt>
              <dd>{formatMoney(money.approved)}</dd>
            </div>
            <div>
              <dt>Vyfakturováno</dt>
              <dd>{formatMoney(money.invoiced)}</dd>
            </div>
          </dl>
        )}
      </header>

      {/* Projekty ve sloupcích přes celou šířku: Vývoj · Software, Vývoj · Hardware, Zakázky · <obor>… */}
      <div className="dash-board">
        {migrated ? (
          <ProjectBoard />
        ) : (
          <p className="empty-note">Dlaždice projektů potřebují v Supabase spustit <code>supabase/migration-004.sql</code>.</p>
        )}
      </div>

      <div className="dash-grid">
        <div className="dash-main">
          <IdeasCard />

          {soon.length > 0 && (
            <Column title="Tento týden" count={soon.length}>
              {soon.map((task) => <TaskListRow key={task.id} task={task} showPage onOpen={onOpenTask} />)}
            </Column>
          )}

          <Column title="Moje další úkoly" count={mine.length}>
            {mine.length === 0 && <p className="empty-note">Nic dalšího nemáte přiřazeno. Přiřaďte si úkol kliknutím na kolečko u něj.</p>}
            {mine.slice(0, MINE_SIZE).map((task) => <TaskListRow key={task.id} task={task} showPage onOpen={onOpenTask} />)}
          </Column>
        </div>

        <aside className="dash-side">
          <Column title="Co hoří" count={fireCount} className="dash-fire">
            {fireCount === 0 && <p className="empty-note">Nic nehoří. Projekt sem dostanete stavem Hoří, úkol prioritou P1 nebo termínem do zítřka.</p>}
            {hotProjects.map((page) => (
              <a className="fire-project" href={pageHref(page.id)} key={page.id}>
                <Icon name="flame" size={16} />
                <span className="fire-body">
                  <span className="dash-row-title">{page.title || 'Bez názvu'}</span>
                  {page.status && <span className="dash-row-meta fire-status">{page.status}</span>}
                </span>
              </a>
            ))}
            {burning.map((task) => <TaskListRow key={task.id} task={task} showPage onOpen={onOpenTask} />)}
          </Column>

          {hasMeetings() && <MeetingCard />}

          <Column title="Co se dělo">
            {feed.length === 0 && <p className="empty-note">Zatím tu nic není. Aktivita týmu se ukáže tady.</p>}
            <ol className="feed">
              {feed.map((item) => (
                <li key={item.key}>
                  <a href={item.href}>{item.text}</a>
                  <span className="feed-meta">
                    {item.who && `${item.who} · `}
                    {timeAgo(item.at)}
                  </span>
                </li>
              ))}
            </ol>
          </Column>
        </aside>
      </div>
    </div>
  );
}
