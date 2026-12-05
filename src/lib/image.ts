// Sem imports de propósito: o teste carrega este arquivo direto no navegador.
export type PreparedImage = { full: Blob; thumb: Blob; width: number; height: number; ext: 'webp' | 'jpg' };

const MAX_INPUT = 10 * 1024 * 1024;
const MAX_OUTPUT = 2 * 1024 * 1024; // limite do bucket
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

export function validateFile(file: File): string | null {
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
    return 'Foto em HEIC ainda não entra. No iPhone, mude em Ajustes > Câmera > Formatos > Mais Compatível, ou mande a foto para você mesmo no WhatsApp e salve: ela vira JPG.';
  }
  const known = file.type ? ACCEPTED.includes(file.type) : /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!known) return 'Envie uma foto em JPG, PNG ou WebP.';
  if (file.size > MAX_INPUT) return 'Essa foto passa de 10 MB. Escolha uma menor.';
  return null;
}

function draw(source: ImageBitmap, side: number) {
  const scale = Math.min(1, side / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Esse aparelho não conseguiu preparar a foto. Tente outro navegador.');
  context.fillStyle = '#fff'; // transparência vira branco, também no JPG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Não consegui preparar a foto. Tente outra.'))), type, quality));
}

/** Reduz no próprio aparelho. Redesenhar no canvas já descarta os metadados, inclusive a localização. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('Não consegui abrir essa imagem. Tente outra ou salve como JPG.');
  });
  try {
    // navegador sem WebP devolve PNG no lugar
    const probe = await toBlob(draw(bitmap, 16), 'image/webp', 0.8);
    const ext = probe.type === 'image/webp' ? 'webp' : 'jpg';
    const type = ext === 'webp' ? 'image/webp' : 'image/jpeg';

    let side = 2048;
    let quality = 0.85;
    let canvas = draw(bitmap, side);
    let full = await toBlob(canvas, type, quality);
    while (full.size > MAX_OUTPUT) {
      if (quality > 0.6) quality -= 0.1;
      else canvas = draw(bitmap, (side = Math.round(side * 0.85)));
      full = await toBlob(canvas, type, quality);
    }
    const thumb = await toBlob(draw(bitmap, 400), type, 0.75);
    return { full, thumb, width: canvas.width, height: canvas.height, ext };
  } finally {
    bitmap.close();
  }
}
