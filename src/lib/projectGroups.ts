import { between, byPosition } from './order';
import type { Page, ProductTrack } from './types';
import { useWorkspace } from './useWorkspace';

// Skupina na Přehledu: vývoj (Software, Hardware, nebo zatím nezařazený produkt), obor (odvětví zakázky),
// nebo zakázka bez oboru.
export const SOFTWARE = 'software';
export const HARDWARE = 'hardware';
export const DEV_UNSORTED = 'scanity';
export const NO_GROUP = 'none';

export const isDevGroup = (group: string) => group === SOFTWARE || group === HARDWARE || group === DEV_UNSORTED;

export const groupOf = (page: Page): string =>
  page.kind === 'product' ? (page.track ?? DEV_UNSORTED) : page.industry_id ?? NO_GROUP;

// Sloupec track přidává migration-007.sql. Bez něj zůstane vývoj jednou skupinou, aby zápis neselhal.
export const hasTracks = (pages: Page[]) => pages.length === 0 || pages.some((p) => p.track !== undefined);

export const DEV_LABELS: Record<string, string> = {
  [SOFTWARE]: 'Software',
  [HARDWARE]: 'Hardware',
  [DEV_UNSORTED]: 'Nezařazené',
};

export function useProjectGroups() {
  const { pages, actions } = useWorkspace();
  const tracks = hasTracks(pages);
  const industries = byPosition(pages.filter((p) => p.kind === 'industry'));
  const known = new Set(industries.map((i) => i.id));
  const normalize = (group: string) => {
    if (group === SOFTWARE || group === HARDWARE) return tracks ? group : DEV_UNSORTED;
    return group === DEV_UNSORTED || known.has(group) ? group : NO_GROUP;
  };

  const pinnedIn = (group: string, exceptId?: string) =>
    byPosition(
      pages.filter(
        (p) =>
          p.pinned &&
          p.state !== 'done' &&
          (p.kind === 'job' || p.kind === 'product') &&
          p.id !== exceptId &&
          normalize(groupOf(p)) === group,
      ),
    );

  // Skupiny vývoje v pořadí, jak jdou na Přehledu i na kartě Vývoj. Nezařazený jen když v něm něco je.
  const unsorted = pages.some((p) => p.kind === 'product' && normalize(groupOf(p)) === DEV_UNSORTED);
  const devGroups = tracks ? [SOFTWARE, HARDWARE, ...(unsorted ? [DEV_UNSORTED] : [])] : [DEV_UNSORTED];
  const devLabel = (group: string) => (tracks ? DEV_LABELS[group] : 'Vývoj');

  const options = [
    ...devGroups.map((g) => ({ id: g, label: devLabel(g) })),
    ...industries.map((i) => ({ id: i.id, label: i.title || 'Bez názvu' })),
    { id: NO_GROUP, label: 'Bez oboru' },
  ];

  // Pozice před/za dlaždicí overId, nebo na konec skupiny.
  const positionIn = (group: string, exceptId: string, overId: string | null, before: boolean) => {
    const items = pinnedIn(group, exceptId);
    const overIndex = overId ? items.findIndex((p) => p.id === overId) : -1;
    const index = overIndex < 0 ? items.length : before ? overIndex : overIndex + 1;
    return between(items[index - 1]?.position, items[index]?.position);
  };

  const groupPatch = (group: string): Partial<Page> => {
    if (group === SOFTWARE || group === HARDWARE) return tracks ? { kind: 'product', track: group as ProductTrack } : { kind: 'product' };
    if (group === DEV_UNSORTED) return { kind: 'product' };
    return { kind: 'job', industry_id: group === NO_GROUP ? null : group };
  };

  const move = (pageId: string, group: string, overId: string | null = null, before = false) => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return;
    const position = positionIn(group, pageId, overId, before);
    const { industry_id, ...patch } = groupPatch(group);
    // Přesun z archivu na Přehled projekt zase otevře.
    const reopen = page.state === 'done' ? { state: 'active' as const } : {};
    actions.update('pages', pageId, { ...patch, ...reopen, pinned: true, position });
    // Obor zakázky jde přes setJobIndustry, aby se propsal i ke klientovi v CRM.
    if (!isDevGroup(group) && page.industry_id !== industry_id) actions.setJobIndustry(pageId, industry_id ?? null);
  };

  const duplicate = (pageId: string, group: string, overId: string | null = null, before = false): string => {
    const page = pages.find((p) => p.id === pageId);
    const reopen = page?.state === 'done' ? { state: 'active' as const } : {};
    return actions.duplicatePage(pageId, { ...groupPatch(group), ...reopen, pinned: true, position: positionIn(group, pageId, overId, before) });
  };

  // Nový produkt rovnou ve skupině vývoje.
  const createProduct = (group: string, extra: Partial<Page> = {}) =>
    actions.createPage('product', { icon: '📦', ...extra, ...(tracks && group !== DEV_UNSORTED ? { track: group as ProductTrack } : {}) });

  return { industries, options, pinnedIn, normalize, move, duplicate, devGroups, devLabel, createProduct, tracks };
}
