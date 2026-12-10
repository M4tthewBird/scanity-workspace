import { isImageIcon } from '../lib/image';

// Ikona stránky: emoji, nebo nahraný obrázek (data URL v pages.icon).
export function PageIcon({ icon, className = '' }: { icon: string | null | undefined; className?: string }) {
  if (isImageIcon(icon)) return <img className={`page-icon-img ${className}`} src={icon!} alt="" draggable={false} />;
  return <span className={className}>{icon || '📄'}</span>;
}
