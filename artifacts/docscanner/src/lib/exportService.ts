import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import { Scan, ScanPage } from './db';
import { generatePDF, generateSearchablePDF, PDFOptions, defaultPDFOptions } from './pdfService';
import { encodeTiff } from './imageProcessor';

export type ExportFormat = 'pdf' | 'jpg' | 'png' | 'webp' | 'tiff' | 'txt' | 'zip';

export interface ImageExportOptions {
  quality: number;   // 0..1
  format: 'jpg' | 'png' | 'webp' | 'tiff';
  dpi?: number;
}

async function dataUrlToCanvas(dataUrl: string): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  return canvas;
}

async function pageToBlob(page: ScanPage, opts: ImageExportOptions): Promise<Blob> {
  if (opts.format === 'tiff') {
    const canvas = await dataUrlToCanvas(page.imageData);
    const buf = encodeTiff(canvas);
    return new Blob([buf], { type: 'image/tiff' });
  }
  const canvas = await dataUrlToCanvas(page.imageData);
  const mimeType = opts.format === 'png' ? 'image/png'
    : opts.format === 'webp' ? 'image/webp'
    : 'image/jpeg';
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => b ? resolve(b) : reject(new Error('Canvas to blob failed')),
      mimeType,
      opts.quality
    )
  );
}

export async function exportAsPDF(
  scan: Scan,
  options: PDFOptions = defaultPDFOptions,
  searchable = false
): Promise<void> {
  const blob = searchable
    ? await generateSearchablePDF(scan, options)
    : await generatePDF(scan, options);
  saveAs(blob, `${sanitizeFilename(scan.name)}.pdf`);
}

export async function exportAsImage(
  scan: Scan,
  opts: ImageExportOptions = { quality: 0.92, format: 'jpg' }
): Promise<void> {
  const ext = opts.format === 'jpg' ? 'jpg' : opts.format;
  if (scan.pages.length === 1) {
    const blob = await pageToBlob(scan.pages[0], opts);
    saveAs(blob, `${sanitizeFilename(scan.name)}.${ext}`);
  } else {
    const zip = new JSZip();
    for (let i = 0; i < scan.pages.length; i++) {
      const blob = await pageToBlob(scan.pages[i], opts);
      const arr = await blob.arrayBuffer();
      zip.file(`${sanitizeFilename(scan.name)}_page_${i + 1}.${ext}`, arr);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    saveAs(zipBlob, `${sanitizeFilename(scan.name)}_images.zip`);
  }
}

export async function exportAsJPG(scan: Scan, quality = 0.92): Promise<void> {
  return exportAsImage(scan, { quality, format: 'jpg' });
}

export async function exportAsPNG(scan: Scan): Promise<void> {
  return exportAsImage(scan, { quality: 1, format: 'png' });
}

export async function exportAsWEBP(scan: Scan, quality = 0.90): Promise<void> {
  return exportAsImage(scan, { quality, format: 'webp' });
}

export async function exportAsTIFF(scan: Scan): Promise<void> {
  return exportAsImage(scan, { quality: 1, format: 'tiff' });
}

export async function exportAsText(scan: Scan): Promise<void> {
  if (!scan.ocrText) throw new Error('No OCR text available. Run OCR first.');
  const blob = new Blob([scan.ocrText], { type: 'text/plain;charset=utf-8' });
  saveAs(blob, `${sanitizeFilename(scan.name)}.txt`);
}

export async function exportAsMarkdown(scan: Scan): Promise<void> {
  if (!scan.ocrText) throw new Error('No OCR text available. Run OCR first.');
  const md = `# ${scan.name}\n\n_Scanned on ${scan.createdAt.toLocaleDateString()}_\n\n---\n\n${scan.ocrText}`;
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  saveAs(blob, `${sanitizeFilename(scan.name)}.md`);
}

export async function exportAsJSON(scan: Scan): Promise<void> {
  const payload = {
    id: scan.id,
    name: scan.name,
    createdAt: scan.createdAt,
    documentType: scan.documentType,
    tags: scan.tags,
    ocrText: scan.ocrText ?? null,
    pageCount: scan.pages.length,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  saveAs(blob, `${sanitizeFilename(scan.name)}.json`);
}

export async function exportAsZIP(
  scans: Scan[],
  imgOpts: ImageExportOptions = { quality: 0.92, format: 'jpg' }
): Promise<void> {
  const zip = new JSZip();
  for (const scan of scans) {
    const folder = zip.folder(sanitizeFilename(scan.name));
    if (!folder) continue;
    for (let i = 0; i < scan.pages.length; i++) {
      const blob = await pageToBlob(scan.pages[i], imgOpts);
      const arr = await blob.arrayBuffer();
      const ext = imgOpts.format === 'jpg' ? 'jpg' : imgOpts.format;
      folder.file(`page_${i + 1}.${ext}`, arr);
    }
    if (scan.ocrText) {
      folder.file('ocr_text.txt', scan.ocrText);
    }
  }
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const label = scans.length === 1 ? sanitizeFilename(scans[0].name) : 'scans_export';
  saveAs(zipBlob, `${label}.zip`);
}

export async function exportAllAsZIP(
  scans: Scan[],
  imgOpts: ImageExportOptions = { quality: 0.92, format: 'jpg' },
  includePDF = true,
  pdfOpts: PDFOptions = defaultPDFOptions
): Promise<void> {
  const zip = new JSZip();
  for (const scan of scans) {
    const folder = zip.folder(sanitizeFilename(scan.name));
    if (!folder) continue;
    // Images
    for (let i = 0; i < scan.pages.length; i++) {
      const blob = await pageToBlob(scan.pages[i], imgOpts);
      const arr = await blob.arrayBuffer();
      const ext = imgOpts.format === 'jpg' ? 'jpg' : imgOpts.format;
      folder.file(`page_${i + 1}.${ext}`, arr);
    }
    // PDF
    if (includePDF) {
      const pdfBlob = await generatePDF(scan, pdfOpts);
      folder.file(`${sanitizeFilename(scan.name)}.pdf`, await pdfBlob.arrayBuffer());
    }
    // OCR text
    if (scan.ocrText) {
      folder.file('ocr_text.txt', scan.ocrText);
    }
  }
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  saveAs(zipBlob, `docscanner_export_${Date.now()}.zip`);
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-z0-9_\-. ]/gi, '_').replace(/\s+/g, '_').slice(0, 100);
}
