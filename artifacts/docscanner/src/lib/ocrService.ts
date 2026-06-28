import Tesseract from 'tesseract.js';
import { db } from './db';

export async function extractText(
  imageData: string,
  language: string = 'eng',
  onProgress?: (progress: number) => void
): Promise<string> {
  try {
    const worker = await Tesseract.createWorker(language, 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress) {
          onProgress(m.progress);
        }
      },
    });

    const { data: { text } } = await worker.recognize(imageData);
    await worker.terminate();
    return text;
  } catch (error) {
    console.error('OCR Error:', error);
    throw error;
  }
}
