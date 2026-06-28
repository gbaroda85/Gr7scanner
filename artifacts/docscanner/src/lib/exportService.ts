import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import { Scan } from './db';
import { generatePDF } from './pdfService';

export async function exportAsPDF(scan: Scan) {
  const blob = await generatePDF(scan);
  saveAs(blob, `${scan.name}.pdf`);
}

export async function exportAsJPG(scan: Scan) {
  if (scan.pages.length === 1) {
    saveAs(scan.pages[0].imageData, `${scan.name}.jpg`);
  } else {
    const zip = new JSZip();
    scan.pages.forEach((page, index) => {
      // remove data:image/jpeg;base64,
      const base64Data = page.imageData.split(',')[1];
      zip.file(`${scan.name}_page_${index + 1}.jpg`, base64Data, { base64: true });
    });
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, `${scan.name}.zip`);
  }
}

export async function exportAsText(scan: Scan) {
  if (!scan.ocrText) {
    throw new Error('No OCR text available');
  }
  const blob = new Blob([scan.ocrText], { type: 'text/plain;charset=utf-8' });
  saveAs(blob, `${scan.name}.txt`);
}
