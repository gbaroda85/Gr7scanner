import Dexie, { Table } from 'dexie';

export type FilterMode = 'original' | 'document' | 'photo' | 'photocopy' | 'grayscale' | 'sepia' | 'bw' | 'magic_color' | 'id_card' | 'receipt';
export type DocumentType = 'document' | 'id_card' | 'receipt' | 'passport' | 'business_card' | 'notes' | 'invoice' | 'book' | 'photo';
export type QualityPreset = 'fast' | 'standard' | 'high' | 'ultra_hd';

export interface PageEdits {
  brightness: number; // 0-200, default 100
  contrast: number;
  saturation: number;
  shadows: number;
  highlights: number;
  temperature: number;
  tint: number;
  gamma: number;
  exposure: number;
  sharpen: number;
  blur: number;
  denoise: number;
  vignette: number;
  filterMode: FilterMode;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  cropRect?: { x: number; y: number; width: number; height: number };
}

export interface ScanPage {
  id: string;
  imageData: string; // base64 data URL
  originalImageData: string; // original before edits
  width: number;
  height: number;
  edits: PageEdits;
  order: number;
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
  ocrText?: string;
  ocrLanguage?: string;
  ocrCompleted: boolean;
  thumbnail: string; // base64 data URL
  quality: QualityPreset;
}

export interface Folder {
  id?: number;
  name: string;
  createdAt: Date;
  color: string;
  icon: string;
  scanCount: number;
}

export class DocScannerDB extends Dexie {
  scans!: Table<Scan>;
  folders!: Table<Folder>;

  constructor() {
    super('DocScannerDB');
    this.version(1).stores({
      scans: '++id, createdAt, folderId, isFavorite, isDeleted, documentType, ocrCompleted',
      folders: '++id, name, createdAt',
    });
  }
}

export const db = new DocScannerDB();
