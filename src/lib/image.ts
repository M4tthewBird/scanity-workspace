const ICON_SIZE = 96;
const MAX_LENGTH = 120_000;

// Nahraná ikona (PNG, WebP, SVG, ICO, JPG…) se zmenší na čtverec 96 px a uloží jako data URL
// přímo do pages.icon. Žádné úložiště souborů není potřeba.
export async function fileToIcon(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Obrázek se nepodařilo načíst.'));
      img.src = url;
    });
    const width = image.naturalWidth || ICON_SIZE;
    const height = image.naturalHeight || ICON_SIZE;
    const scale = Math.min(ICON_SIZE / width, ICON_SIZE / height);
    const canvas = document.createElement('canvas');
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Prohlížeč neumí obrázek zpracovat.');
    context.imageSmoothingQuality = 'high';
    const w = width * scale;
    const h = height * scale;
    context.drawImage(image, (ICON_SIZE - w) / 2, (ICON_SIZE - h) / 2, w, h);
    for (const quality of [0.9, 0.75, 0.6]) {
      const data = canvas.toDataURL('image/webp', quality);
      if (data.length <= MAX_LENGTH) return data;
    }
    throw new Error('Obrázek je i po zmenšení moc velký.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const isImageIcon = (icon: string | null | undefined) => Boolean(icon && /^(data:image\/|https?:\/\/)/.test(icon));
