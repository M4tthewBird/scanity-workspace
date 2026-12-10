import { sameText } from './text';
import type { Note, Topic } from './types';

export interface Quote {
  text: string;
  author: string;
}

export const QUOTES_TOPIC = 'Citáty';

// Výchozí citáty, dokud v Poznámkách není téma „Citáty“. Tam si je pak tým upravuje sám.
export const DEFAULT_QUOTES: Quote[] = [
  { text: 'Stay hard.', author: 'David Goggins' },
  { text: "Who's gonna carry the boats?", author: 'David Goggins' },
  { text: "Don't stop when you're tired. Stop when you're done.", author: 'David Goggins' },
  {
    text: "You are in danger of living a life so comfortable and soft that you will die without ever realizing your true potential.",
    author: 'David Goggins',
  },
  { text: 'Forbes 30 pod 30. Ne za deset let, teď.', author: '' },
  { text: 'Tak dělej, ty sračko.', author: '' },
];

// Řádek poznámky „text — autor“ (pomlčka, spojovník i en dash; autor je nepovinný).
export function parseQuote(line: string): Quote {
  const match = line.trim().match(/^([\s\S]+?)\s+[—–-]\s+([^—–-]{1,60})$/);
  return match ? { text: match[1].trim(), author: match[2].trim() } : { text: line.trim(), author: '' };
}

export const formatQuote = (quote: Quote) => (quote.author ? `${quote.text} — ${quote.author}` : quote.text);

export function quotesFrom(topics: Topic[], notes: Note[]): { quotes: Quote[]; topic: Topic | undefined } {
  const topic = topics.find((t) => sameText(t.title, QUOTES_TOPIC));
  const own = topic ? notes.filter((n) => n.topic_id === topic.id && n.body.trim()).map((n) => parseQuote(n.body)) : [];
  return { quotes: own.length > 0 ? own : DEFAULT_QUOTES, topic };
}
