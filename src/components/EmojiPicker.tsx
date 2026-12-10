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

interface Props {
  value: string | null | undefined;
  onChange: (icon: string) => void;
  /** Barva dlaždice; bez onColorChange se výběr barvy neukáže. */
  color?: string | null;
  onColorChange?: (color: string | null) => void;
  /** Bez migration-010.sql: barvy ukázat jako nedostupné s nápovědou. */
  colorHint?: string;
  variant?: 'page' | 'tile';
  label?: string;
}

// Ikona stránky nebo dlaždice: emoji, vlastní obrázek (PNG, WebP, SVG, ICO…) a barva karty.
// Panel je position: fixed, aby ho neořízl vodorovně posuvný pás sloupců.
export function EmojiPicker({ value, onChange, color, onColorChange, colorHint, variant = 'page', label = 'Změnit ikonu' }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const width = Math.min(POPOVER_WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom;
    setStyle(below > 360 || below > rect.top
      ? { left, top: rect.bottom + 6, width }
      : { left, bottom: window.innerHeight - rect.top + 6, width });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    // Panel je přišpendlený k oknu, při posunu stránky nebo sloupců by ujel od ikony.
    const onScroll = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await fileToIcon(file));
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Obrázek se nepodařilo nahrát.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className={`emoji-picker is-${variant}`} ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className={variant === 'tile' ? 'project-icon' : 'page-icon'}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => {
          setError('');
          setOpen(!open);
        }}
      >
        <PageIcon icon={value} />
      </button>
      {open && (
        <div className="icon-popover" style={style} role="dialog" aria-label="Ikona a barva">
          <div className="emoji-grid">
            {EMOJIS.map((emoji) => (
              <button
                type="button"
                key={emoji}
                aria-label={`Ikona ${emoji}`}
                className={value === emoji ? 'is-current' : ''}
                onClick={() => {
                  onChange(emoji);
                  setOpen(false);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>

          <div className="icon-upload">
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={16} /> {busy ? 'Nahrávám…' : 'Nahrát obrázek'}
            </button>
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
      )}
    </div>
  );
}
