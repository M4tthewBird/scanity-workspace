import { byPosition } from '../lib/order';
import { pageHref } from '../lib/useRoute';
import { DEV_UNSORTED, groupOf, useProjectGroups } from '../lib/projectGroups';
import { PRODUCT_TRACKS } from '../lib/types';
import type { Page } from '../lib/types';
import { liveTasks, useWorkspace } from '../lib/useWorkspace';
import { Icon } from './Icon';
import { PageIcon } from './PageIcon';

type Active = 'dev' | 'tasks' | 'roadmap' | string;

// Podnavigace karty Vývoj: produkty (rozdělené na Software a Hardware na jejich stránce), úkoly
// a roadmapa. Nápady jsou v Poznámkách. Na stránce produktu svítí Produkty.
export function DevNav({ active }: { active: Active }) {
  const { pages } = useWorkspace();
  const onProduct = pages.some((p) => p.id === active && p.kind === 'product');
  const link = (id: Active, href: string, label: React.ReactNode) => {
    const current = active === id || (id === 'dev' && onProduct);
    return (
      <a className={`subtab ${current ? 'is-active' : ''}`} href={href} aria-current={current ? 'page' : undefined}>
        {label}
      </a>
    );
  };

  return (
    <nav className="subnav" aria-label="Vývoj">
      {link('dev', '#/dev', 'Produkty')}
      {link('tasks', '#/dev/tasks', 'Úkoly')}
      {link('roadmap', '#/dev/roadmap', 'Roadmapa')}
    </nav>
  );
}

export function DevHome() {
  const workspace = useWorkspace();
  const { pages, milestones } = workspace;
  const { devGroups, devLabel, normalize, move, createProduct, tracks } = useProjectGroups();
  const products = byPosition(pages.filter((p) => p.kind === 'product'));
  const tasks = liveTasks(workspace);

  const row = (product: Page) => {
    const own = tasks.filter((t) => t.page_id === product.id);
    const done = own.filter((t) => t.done).length;
    const progress = own.length ? Math.round((done / own.length) * 100) : 0;
    const productMilestones = milestones.filter((m) => m.product_id === product.id).length;
    const unsorted = tracks && normalize(groupOf(product)) === DEV_UNSORTED;
    return (
      <div className="product-item" key={product.id}>
        <a className="product-row" href={pageHref(product.id)}>
          <PageIcon icon={product.icon} className="product-icon" />
          <span className="product-name">{product.title || 'Bez názvu'}</span>
          <span className="product-meta">
            {productMilestones > 0 && <span>Roadmapa {productMilestones}</span>}
            <span>{done}/{own.length} hotovo</span>
          </span>
          <span className="progress product-progress" role="img" aria-label={`Hotovo ${progress} %`}>
            <span style={{ width: `${progress}%` }} />
          </span>
        </a>
        {unsorted && (
          <select
            className="product-track"
            aria-label={`Zařadit ${product.title || 'produkt'}`}
            value=""
            onChange={(e) => e.target.value && move(product.id, e.target.value)}
          >
            <option value="" disabled>Zařadit…</option>
            {PRODUCT_TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        )}
      </div>
    );
  };

  return (
    <div className="view">
      <DevNav active="dev" />
      <h1 className="view-title">Produkty</h1>
      {devGroups.map((group) => {
        const items = products.filter((p) => normalize(groupOf(p)) === group);
        return (
          <section className="product-group" key={group}>
            {devGroups.length > 1 && (
              <header className="product-group-head">
                <h2 className="group-title">{devLabel(group)} <span className="count">{items.length}</span></h2>
                {group !== DEV_UNSORTED && (
                  <button type="button" className="btn-quiet" onClick={() => (location.hash = pageHref(createProduct(group)))}>
                    <Icon name="plus" size={16} /> Nový produkt
                  </button>
                )}
              </header>
            )}
            {group === DEV_UNSORTED && tracks && <p className="empty-note">Tyhle produkty ještě nejsou zařazené. Vyberte u nich Software nebo Hardware.</p>}
            {items.length === 0 && <p className="empty-note">Zatím tu není žádný produkt.</p>}
            <div className="product-list">{items.map(row)}</div>
          </section>
        );
      })}
    </div>
  );
}
