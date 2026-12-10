// Rychlý zápis poznámky: „Autobazary: zavolat Petrovi“ → téma Autobazary, text „zavolat Petrovi“.
// Mezera za dvojtečkou je povinná, ať „sraz v 10:30“ zůstane celé.
const TOPIC_PREFIX = /^([^:\n]{1,40}):\s+([\s\S]+)$/;

export const QUICK_TOPIC = 'Rychlé poznámky';

export function splitTopic(text: string): { topic: string | null; body: string } {
  const value = text.trim();
  const match = value.match(TOPIC_PREFIX);
  return match ? { topic: match[1].trim(), body: match[2].trim() } : { topic: null, body: value };
}
