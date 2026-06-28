import { jsPDF } from 'jspdf';
import { Scan } from './db';

export async function generatePDF(scan: Scan, options?: any): Promise<Blob> {
  const pdf = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  for (let i = 0; i < scan.pages.length; i++) {
    const page = scan.pages[i];
    if (i > 0) pdf.addPage();

    // Simplified logic: scale to fit A4 width
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    // Extract basic image dimensions from base64 string
    // In a real app we would load the image to get exact dimensions
    pdf.addImage(page.imageData, 'JPEG', 0, 0, pageWidth, pageHeight);
  }

  pdf.setProperties({
    title: scan.name,
    creator: 'DocScanner Pro',
  });

  return pdf.output('blob');
}
