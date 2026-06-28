import Tesseract, { Worker, RecognizeResult } from 'tesseract.js';

export interface OCRResult {
  text: string;
  confidence: number;
  paragraphs: string[];
  words: { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[];
}

export interface OCRProgress {
  status: string;
  progress: number;
}

const LANGUAGE_LABELS: Record<string, string> = {
  eng: 'English',
  hin: 'Hindi',
  guj: 'Gujarati',
  spa: 'Spanish',
  fra: 'French',
  deu: 'German',
  chi_sim: 'Chinese (Simplified)',
  jpn: 'Japanese',
  por: 'Portuguese',
  ita: 'Italian',
  rus: 'Russian',
  ara: 'Arabic',
};

export const SUPPORTED_LANGUAGES = Object.entries(LANGUAGE_LABELS).map(([code, label]) => ({
  code,
  label,
}));

let workerCache: Map<string, Worker> = new Map();

async function getWorker(language: string): Promise<Worker> {
  if (workerCache.has(language)) {
    return workerCache.get(language)!;
  }
  const worker = await Tesseract.createWorker(language, 1, {
    logger: () => {},
  });
  workerCache.set(language, worker);
  return worker;
}

export async function extractText(
  imageData: string,
  language = 'eng',
  onProgress?: (p: OCRProgress) => void
): Promise<OCRResult> {
  onProgress?.({ status: 'initializing', progress: 0 });

  const worker = await Tesseract.createWorker(language, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.({ status: 'recognizing', progress: m.progress });
      } else if (m.status === 'loading tesseract core') {
        onProgress?.({ status: 'loading OCR engine', progress: m.progress * 0.3 });
      } else if (m.status === 'loading language traineddata') {
        onProgress?.({ status: `loading ${LANGUAGE_LABELS[language] ?? language} language data`, progress: 0.3 + m.progress * 0.4 });
      }
    },
  });

  try {
    onProgress?.({ status: 'processing image', progress: 0.7 });
    const result: RecognizeResult = await worker.recognize(imageData);
    onProgress?.({ status: 'complete', progress: 1 });

    const { data } = result;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dataAny = data as any;
    const paragraphs = ((dataAny.paragraphs ?? []) as { text: string }[])
      .map((p) => p.text.trim())
      .filter((t) => t.length > 0);

    const words = ((dataAny.words ?? []) as { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[]).map((w) => ({
      text: w.text,
      confidence: w.confidence,
      bbox: w.bbox,
    }));

    return {
      text: data.text,
      confidence: data.confidence,
      paragraphs,
      words,
    };
  } finally {
    await worker.terminate();
  }
}

export async function extractTextMultiPage(
  pages: string[],
  language = 'eng',
  onProgress?: (page: number, total: number, p: OCRProgress) => void
): Promise<OCRResult[]> {
  const results: OCRResult[] = [];
  for (let i = 0; i < pages.length; i++) {
    const result = await extractText(pages[i], language, (p) => {
      onProgress?.(i, pages.length, p);
    });
    results.push(result);
  }
  return results;
}

export async function detectLanguage(imageData: string): Promise<string> {
  // Run quick recognition with OSD (orientation and script detection)
  try {
    const worker = await Tesseract.createWorker('osd', 1, { logger: () => {} });
    const result = await worker.detect(imageData);
    await worker.terminate();
    const script = (result.data as { script?: string }).script;
    if (!script) return 'eng';
    const scriptToLang: Record<string, string> = {
      Latin: 'eng',
      Devanagari: 'hin',
      Gujarati: 'guj',
      Arabic: 'ara',
      Han: 'chi_sim',
      Hiragana: 'jpn',
      Katakana: 'jpn',
      Cyrillic: 'rus',
    };
    return scriptToLang[script] ?? 'eng';
  } catch {
    return 'eng';
  }
}

export function terminateAllWorkers(): void {
  for (const worker of workerCache.values()) {
    worker.terminate().catch(() => {});
  }
  workerCache = new Map();
}

export { LANGUAGE_LABELS };
