import Dexie, { Table } from 'dexie';

export type FilterMode =
  | 'original' | 'document' | 'photo' | 'photocopy' | 'grayscale'
  | 'sepia' | 'bw' | 'magic_color' | 'id_card' | 'receipt';

export type DocumentType =
  | 'document' | 'id_card' | 'receipt' | 'passport' | 'business_card'
  | 'notes' | 'invoice' | 'book' | 'photo' | 'magazine' | 'newspaper';

export type QualityPreset = 'fast' | 'standard' | 'high' | 'ultra_hd';

export interface PageEdits {
  brightness: number;   // 0-200, default 100
  contrast: number;     // 0-200, default 100
  saturation: number;   // 0-200, default 100
  shadows: number;      // -100 to 100, default 0
  highlights: number;   // -100 to 100, default 0
  temperature: number;  // -100 to 100, default 0 (negative=cool, positive=warm)
  tint: number;         // -100 to 100, default 0 (negative=green, positive=magenta)
  gamma: number;        // 0.1-3.0, default 1.0
  exposure: number;     // -3 to 3 stops, default 0
  sharpen: number;      // 0-100, default 0
  blur: number;         // 0-100, default 0
  denoise: number;      // 0-100, default 0
  vignette: number;     // 0-100, default 0
  filterMode: FilterMode;
  rotation: number;     // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
  cropRect?: { x: number; y: number; width: number; height: number };
  perspectiveCorners?: { x: number; y: number }[]; // [TL, TR, BR, BL]
}

export const DEFAULT_EDITS: PageEdits = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  shadows: 0,
  highlights: 0,
  temperature: 0,
  tint: 0,
  gamma: 1,
  exposure: 0,
  sharpen: 0,
  blur: 0,
  denoise: 0,
  vignette: 0,
  filterMode: 'original',
  rotation: 0,
  flipH: false,
  flipV: false,
};

export interface ScanPage {
  id: string;
  imageData: string;           // current (processed) image as base64 data URL
  originalImageData: string;   // original capture, never mutated
  width: number;
  height: number;
  edits: PageEdits;
  order: number;
  ocrText?: string;
}

export interface Scan {
  id?: number;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  folderId?: number;
  pages: ScanPage[];
  tags: string[];
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  deletedAt?: Date;
  documentType: DocumentType;
  ocrText?: string;           // concatenated OCR from all pages
  ocrLanguage?: string;
  ocrCompleted: boolean;
  thumbnail: string;          // base64 data URL (small)
  quality: QualityPreset;
  notes?: string;
}

export interface Folder {
  id?: number;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  color: string;  // hex color
  icon: string;   // lucide icon name
}

export interface AppSettings {
  id?: number;
  theme: 'dark' | 'light' | 'system';
  ocrLanguage: string;
  defaultPaperSize: string;
  defaultDPI: number;
  defaultQuality: number;
  defaultOrientation: 'portrait' | 'landscape';
  autoEnhance: boolean;
  autoOCR: boolean;
  compactMode: boolean;
  onboardingCompleted: boolean;
}

export const DEFAULT_SETTINGS: Omit<AppSettings, 'id'> = {
  theme: 'dark',
  ocrLanguage: 'eng',
  defaultPaperSize: 'a4',
  defaultDPI: 200,
  defaultQuality: 0.92,
  defaultOrientation: 'portrait',
  autoEnhance: false,
  autoOCR: false,
  compactMode: false,
  onboardingCompleted: false,
};

export class DocScannerDB extends Dexie {
  scans!: Table<Scan>;
  folders!: Table<Folder>;
  settings!: Table<AppSettings>;

  constructor() {
    super('DocScannerDB');
    this.version(2).stores({
      scans: '++id, createdAt, updatedAt, folderId, isFavorite, isDeleted, isArchived, documentType, ocrCompleted',
      folders: '++id, name, createdAt',
      settings: '++id',
    });
  }
}

export const db = new DocScannerDB();

// ─── Settings helpers ─────────────────────────────────────────────────────────

export async function getSettings(): Promise<AppSettings> {
  const all = await db.settings.toArray();
  if (all.length > 0) return all[0];
  const id = await db.settings.add({ ...DEFAULT_SETTINGS } as AppSettings);
  return { ...DEFAULT_SETTINGS, id };
}

export async function saveSettings(changes: Partial<AppSettings>): Promise<void> {
  const all = await db.settings.toArray();
  if (all.length > 0) {
    await db.settings.update(all[0].id!, changes);
  } else {
    await db.settings.add({ ...DEFAULT_SETTINGS, ...changes } as AppSettings);
  }
}

// ─── Storage analytics ────────────────────────────────────────────────────────

export async function getStorageStats(): Promise<{
  scanCount: number;
  totalBytes: number;
  favoriteCount: number;
  folderCount: number;
  ocrCount: number;
}> {
  const scans = await db.scans.filter(s => !s.isDeleted).toArray();
  const folders = await db.folders.count();
  let totalBytes = 0;
  for (const scan of scans) {
    for (const page of scan.pages) {
      totalBytes += page.imageData.length * 0.75; // base64 -> bytes
    }
    totalBytes += (scan.thumbnail?.length ?? 0) * 0.75;
  }
  return {
    scanCount: scans.length,
    totalBytes,
    favoriteCount: scans.filter(s => s.isFavorite).length,
    folderCount: folders,
    ocrCount: scans.filter(s => s.ocrCompleted).length,
  };
}
