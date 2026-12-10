import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { fileToIcon, isImageIcon } from '../lib/image';
import { TILE_COLORS } from '../lib/types';
import { Icon } from './Icon';
import { PageIcon } from './PageIcon';

const EMOJIS = [
  '📄', '📝', '📌', '📦', '📁', '📊', '📅', '📷', '🎥', '🎬', '🖼️', '🎨',
  '🏡', '🏢', '🏛️', '🏰', '🏗️', '⛪', '🌐', '🗺️', '📍', '🧭', '🚀', '⚡',
  '⚙️', '🔧', '🛠️', '💻', '📱', '🖥️', '🤖', '🧠', '✨', '🔥', '💡', '🔍',
  '✅', '🎯', '⭐', '❤️', '💰', '🧾', '📣', '🤝', '👥', '🧪', '🪖', '🌱',
  '🛍️', '👟', '🚗', '🎪', '🎵', '📡', '📸', '🔁', '🏠', '🏭', '🦺', '🧥',
];

const POPOVER_WIDTH = 340;

export interface AppearanceProps {
  value: string | null | undefined;
  onChange: (icon: string) => void;
  /** Barva dlaždice; bez onColorChange se výběr barvy neukáže. */
  color?: string | null;
  onColorChange?: (color: string | null) => void;
  /** Bez migration-010.sql: místo barev jen nápověda. */
  colorHint?: string;
}

// Panel s ikonou (emoji, vlastní obrázek, bez ikony) a barvou karty. Je position: fixed u prvku
// anchor, aby ho neořízl vodorovně posuvný pás sloupců.
export function IconPopover({
  anchor,
  onClose,
  value,
  onChange,
  color,
  onColorChange,
  colorHint,
}: AppearanceProps & { anchor: HTMLElement | null; onClose: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(POPOVER_WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom;
    setStyle(below > 360 || below > rect.top
      ? { left, top: rect.bottom + 6, width }
      : { left, bottom: window.innerHeight - rect.top + 6, width });
  }, [anchor]);

  useEffect(() => {
    const inside = (target: EventTarget | null) =>
      ref.current?.contains(target as Node) || anchor?.contains(target as Node);
    const onPointerDown = (event: PointerEvent) => {
      if (!inside(event.target)) closeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    // Panel je přišpendlený k oknu, při posunu stránky nebo sloupců by ujel od ikony.
    const onScroll = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor]);

  const pick = (icon: string) => {
    onChange(icon);
    onClose();
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      pick(await fileToIcon(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Obrázek se nepodařilo nahrát.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="icon-popover" style={style} ref={ref} role="dialog" aria-label="Ikona a barva">
      <div className="emoji-grid">
        {EMOJIS.map((emoji) => (
          <button
            type="button"
            key={emoji}
            aria-label={`Ikona ${emoji}`}
            className={value === emoji ? 'is-current' : ''}
            onClick={() => pick(emoji)}
          >
            {emoji}
          </button>
        ))}
      </div>

      <div className="icon-upload">
        <button type="button" className="btn-quiet" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={16} /> {busy ? 'Nahrávám…' : 'Nahrát obrázek'}
        </button>
        {value && (
          <button type="button" className="btn-quiet" onClick={() => pick('')}>
            <Icon name="close" size={16} /> Bez ikony
          </button>
        )}
        {isImageIcon(value) && <PageIcon icon={value} className="icon-preview" />}
        <span className="icon-hint">PNG, WebP, SVG nebo ICO, zmenší se na 96 px</span>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,.ico,.svg,.webp"
          hidden
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </div>
      {error && <p className="icon-error" role="alert">{error}</p>}

      {(onColorChange || colorHint) && (
        <div className="tile-colors">
          <span className="icon-hint">Barva karty</span>
          {colorHint ? (
            <p className="icon-hint">{colorHint}</p>
          ) : (
            <div className="swatches" role="radiogroup" aria-label="Barva karty">
              {TILE_COLORS.map((c) => (
                <button
                  type="button"
                  key={c.id || 'none'}
                  role="radio"
                  aria-checked={(color ?? '') === c.id}
                  aria-label={c.label}
                  title={c.label}
                  className={`swatch ${c.id ? `tile-${c.id}` : 'is-none'}`}
                  onClick={() => onColorChange?.(c.id || null)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Ikona stránky nebo dlaždice jako tlačítko, které otevře IconPopover.
export function EmojiPicker({
  variant = 'page',
  label = 'Změnit ikonu',
  ...appearance
}: AppearanceProps & { variant?: 'page' | 'tile'; label?: string }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className={`emoji-picker is-${variant}`}>
      <button
        ref={buttonRef}
        type="button"
        className={variant === 'tile' ? 'project-icon' : 'page-icon'}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <PageIcon icon={appearance.value} />
      </button>
      {open && <IconPopover anchor={buttonRef.current} onClose={() => setOpen(false)} {...appearance} />}
    </div>
  );
}
