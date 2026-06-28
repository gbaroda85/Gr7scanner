import { Scan, ScanPage, PageEdits, FilterMode } from './db';

// Simplified canvas-based image processing
export async function applyEdits(
  canvas: HTMLCanvasElement,
  originalImageData: string,
  edits: PageEdits
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = new Image();
  await new Promise((resolve) => {
    img.onload = resolve;
    img.src = originalImageData;
  });

  canvas.width = img.width;
  canvas.height = img.height;

  // Basic filters using Canvas API
  const brightness = edits.brightness !== undefined ? edits.brightness : 100;
  const contrast = edits.contrast !== undefined ? edits.contrast : 100;
  const saturation = edits.saturation !== undefined ? edits.saturation : 100;
  const blur = edits.blur !== undefined ? edits.blur : 0;
  const sepia = edits.filterMode === 'sepia' ? 100 : 0;
  const grayscale = ['grayscale', 'bw', 'photocopy', 'document'].includes(edits.filterMode) ? 100 : 0;

  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) blur(${blur}px) sepia(${sepia}%) grayscale(${grayscale}%)`;

  ctx.save();

  // Handle rotation and flip
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((edits.rotation * Math.PI) / 180);
  ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);

  ctx.restore();

  // If cropRect is specified, crop the image
  if (edits.cropRect) {
    const { x, y, width, height } = edits.cropRect;
    const croppedData = ctx.getImageData(x, y, width, height);
    canvas.width = width;
    canvas.height = height;
    ctx.putImageData(croppedData, 0, 0);
  }
}

export function detectDocumentEdges(imageData: ImageData) {
  const { width, height } = imageData;
  // Stub for edge detection, returning full rect by default
  return [
    { x: width * 0.1, y: height * 0.1 },
    { x: width * 0.9, y: height * 0.1 },
    { x: width * 0.9, y: height * 0.9 },
    { x: width * 0.1, y: height * 0.9 },
  ];
}

export async function generateThumbnail(imageDataUrl: string, maxSize: number = 200): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageDataUrl;

  const img = new Image();
  await new Promise((resolve) => {
    img.onload = resolve;
    img.src = imageDataUrl;
  });

  let width = img.width;
  let height = img.height;

  if (width > height) {
    if (width > maxSize) {
      height = Math.round((height * maxSize) / width);
      width = maxSize;
    }
  } else {
    if (height > maxSize) {
      width = Math.round((width * maxSize) / height);
      height = maxSize;
    }
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.7);
}
