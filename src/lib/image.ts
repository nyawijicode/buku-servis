export interface PreparedImage {
  base64: string;
  mimeType: string;
  name: string;
  size: number;
}

const MAX_SISI = 2000;
const MAX_BYTE = 1_500_000;
const MIME_DIZINKAN = ['image/jpeg', 'image/png', 'image/webp'];

function kanvasKeBlob(canvas: HTMLCanvasElement, kualitas: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', kualitas));
}

function blobKeBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const hasil = String(reader.result || '');
      resolve(hasil.replace(/^data:[^;]+;base64,/, ''));
    };
    reader.onerror = () => reject(new Error('Gagal membaca foto.'));
    reader.readAsDataURL(blob);
  });
}

async function muatGambar(file: File) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        lebar: bitmap.width,
        tinggi: bitmap.height,
        gambar: bitmap as CanvasImageSource,
        tutup: () => bitmap.close(),
      };
    } catch {
      // Format tertentu tidak didukung createImageBitmap; lanjut ke elemen img.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Foto tidak dapat dibuka. Pilih file JPG, PNG, atau WEBP.'));
      el.src = url;
    });
    return {
      lebar: img.naturalWidth,
      tinggi: img.naturalHeight,
      gambar: img as CanvasImageSource,
      tutup: () => {},
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Memutar sesuai EXIF (mutu gambar browser), membatasi sisi terpanjang 2000 px,
 * dan mengompres JPEG hingga maksimal 1,5 MB sebelum dikirim ke server.
 */
export async function siapkanFotoNota(file: File): Promise<PreparedImage> {
  if (MIME_DIZINKAN.indexOf(file.type) === -1) {
    throw new Error('Foto nota harus berformat JPG, PNG, atau WEBP.');
  }
  const sumber = await muatGambar(file);
  try {
    if (!sumber.lebar || !sumber.tinggi) throw new Error('Foto tidak dapat dibaca.');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Browser tidak mendukung pemrosesan foto.');

    let skala = Math.min(1, MAX_SISI / Math.max(sumber.lebar, sumber.tinggi));
    for (let percobaan = 0; percobaan < 6; percobaan++) {
      canvas.width = Math.max(1, Math.round(sumber.lebar * skala));
      canvas.height = Math.max(1, Math.round(sumber.tinggi * skala));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(sumber.gambar, 0, 0, canvas.width, canvas.height);

      for (const kualitas of [0.85, 0.75, 0.65, 0.55, 0.45]) {
        const blob = await kanvasKeBlob(canvas, kualitas);
        if (blob && blob.size <= MAX_BYTE) {
          return {
            base64: await blobKeBase64(blob),
            mimeType: 'image/jpeg',
            name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
            size: blob.size,
          };
        }
      }
      skala *= 0.8;
    }
    throw new Error('Foto masih terlalu besar setelah dikompres. Coba foto yang lebih jelas.');
  } finally {
    sumber.tutup();
  }
}
