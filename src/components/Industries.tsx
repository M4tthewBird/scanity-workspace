import { formatDue, formatPrice } from '../lib/format';
import { byPosition } from '../lib/order';
import { pageHref } from '../lib/useRoute';
import { JOB_STAGES } from '../lib/types';
import type { Page } from '../lib/types';
import { useWorkspace } from '../lib/useWorkspace';

// Zakázky a klienti na stránce oboru, pod nimi běžné sekce a úkoly.
export function IndustryPanel({ industry }: { industry: Page }) {
  const { pages, companies } = useWorkspace();
  const jobs = byPosition(pages.filter((p) => p.kind === 'job' && p.industry_id === industry.id));
  const clients = companies.filter((c) => c.industry_id === industry.id);

  return (
    <div className="industry-panel">
      <section>
        <h2 className="group-title">Zakázky <span className="count">{jobs.length}</span></h2>
        {jobs.length === 0 && <p className="empty-note">Zakázka se tu objeví, až u ní vyberete tento obor.</p>}
        {jobs.map((job) => (
          <a className="dash-row" href={pageHref(job.id)} key={job.id}>
            <span className="dash-row-title">{job.title || 'Bez názvu'}</span>
            <span className="dash-row-meta">
              {JOB_STAGES.find((s) => s.id === job.stage)?.label}
              {job.price != null && ` · ${formatPrice(job.price)}`}
              {job.due_date && ` · do ${formatDue(job.due_date)}`}
            </span>
          </a>
        ))}
      </section>
      <section>
        <h2 className="group-title">Klienti <span className="count">{clients.length}</span></h2>
        {clients.length === 0 && <p className="empty-note">Klient se tu objeví sám, jakmile bude mít zakázku v tomto oboru.</p>}
        {clients.map((company) => (
          <a className="dash-row" href={`#/crm/company/${company.id}`} key={company.id}>
            <span className="dash-row-title">{company.name || 'Bez názvu'}</span>
          </a>
        ))}
      </section>
    </div>
  );
}
