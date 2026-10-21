export const SCHOOL_NAME = 'SMK NEGERI 1 DLANGGU';
export const SCHOOL_LOGO_URL = '/assets/20240801_22b21235a01107b.webp';

export interface LogoImage {
  dataUrl: string;
  width: number;
  height: number;
}

async function toDrawable(
  blob: Blob,
): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    return { source: bitmap, width: bitmap.width, height: bitmap.height };
  }

  const url = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image load failed'));
      img.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Memuat logo sekolah (WebP) dan mengonversinya ke PNG di frontend,
 * karena jsPDF tidak mendukung WebP secara langsung. Best-effort:
 * bila gagal, dokumen tetap dibuat tanpa logo (tidak pernah error).
 */
export async function loadSchoolLogoPng(): Promise<LogoImage | null> {
  try {
    const response = await fetch(SCHOOL_LOGO_URL);
    if (!response.ok) {
      return null;
    }
    const blob = await response.blob();
    const { source, width, height } = await toDrawable(blob);
    if (!width || !height) {
      return null;
    }

    const canvas = document.createElement('canvas');
    const maxPixels = 320;
    const scale = Math.min(1, maxPixels / Math.max(width, height));
    const canvasWidth = Math.max(1, Math.round(width * scale));
    const canvasHeight = Math.max(1, Math.round(height * scale));
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      return null;
    }
    context.drawImage(source, 0, 0, canvasWidth, canvasHeight);

    return { dataUrl: canvas.toDataURL('image/png'), width, height };
  } catch {
    return null;
  }
}
