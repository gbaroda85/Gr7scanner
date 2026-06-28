import { createContext, useContext, useCallback, useEffect, useState } from 'react';
import { db, Scan, ScanPage, PageEdits, DEFAULT_EDITS, getSettings, AppSettings, DEFAULT_SETTINGS } from '../lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { generateThumbnail } from '../lib/imageProcessor';

interface ScanContextType {
  scans: Scan[];
  currentScan: Scan | null;
  setCurrentScan: (scan: Scan | null) => void;
  scanningState: 'idle' | 'capturing' | 'processing' | 'done';
  setScanningState: (s: 'idle' | 'capturing' | 'processing' | 'done') => void;
  settings: AppSettings;
  reloadSettings: () => Promise<void>;
  addScan: (scan: Omit<Scan, 'id'>) => Promise<number>;
  updateScan: (id: number, changes: Partial<Scan>) => Promise<void>;
  deleteScan: (id: number) => Promise<void>;
  restoreScan: (id: number) => Promise<void>;
  permanentlyDeleteScan: (id: number) => Promise<void>;
  toggleFavorite: (id: number) => Promise<void>;
  togglePin: (id: number) => Promise<void>;
  toggleArchive: (id: number) => Promise<void>;
  moveScanToFolder: (id: number, folderId: number | undefined) => Promise<void>;
  duplicateScan: (id: number) => Promise<number>;
  batchDelete: (ids: number[]) => Promise<void>;
  batchFavorite: (ids: number[], favorite: boolean) => Promise<void>;
  batchMove: (ids: number[], folderId: number | undefined) => Promise<void>;
  emptyTrash: () => Promise<void>;
}

const ScanContext = createContext<ScanContextType | undefined>(undefined);

function generateDocumentImage(type: string, title: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 800; canvas.height = 1050;
  const ctx = canvas.getContext('2d')!;
  // White background
  ctx.fillStyle = '#f8f8f8';
  ctx.fillRect(0, 0, 800, 1050);
  // Header bar
  ctx.fillStyle = type === 'invoice' ? '#1e40af' : type === 'passport' ? '#166534' : '#374151';
  ctx.fillRect(0, 0, 800, 80);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(title, 40, 52);
  // Body lines
  ctx.fillStyle = '#e5e7eb';
  for (let i = 0; i < 18; i++) {
    const y = 120 + i * 48;
    const w = 80 + Math.random() * 640;
    ctx.fillRect(40, y, w, 18);
  }
  // Footer
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(40, 980, 720, 2);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '20px sans-serif';
  ctx.fillText('DocScanner Pro', 40, 1020);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function ScanProvider({ children }: { children: React.ReactNode }) {
  const scans = useLiveQuery(
    () => db.scans.orderBy('createdAt').filter(s => !s.isDeleted).reverse().toArray(),
    []
  ) ?? [];

  const [currentScan, setCurrentScan] = useState<Scan | null>(null);
  const [scanningState, setScanningState] = useState<'idle' | 'capturing' | 'processing' | 'done'>('idle');
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS, id: undefined as unknown as number });

  const reloadSettings = useCallback(async () => {
    const s = await getSettings();
    setSettings(s);
  }, []);

  useEffect(() => { reloadSettings(); }, [reloadSettings]);

  // Seed demo data on first run
  useEffect(() => {
    (async () => {
      const count = await db.scans.count();
      if (count > 0) return;
      const demos: { type: string; title: string; docType: Scan['documentType']; name: string; tags: string[] }[] = [
        { type: 'invoice', title: 'Invoice #4821', docType: 'invoice', name: 'Invoice_April_2025', tags: ['finance', 'invoice'] },
        { type: 'passport', title: 'Travel Document', docType: 'passport', name: 'Passport_Copy', tags: ['id', 'travel'] },
        { type: 'notes', title: 'Project Meeting Notes', docType: 'notes', name: 'Meeting_Notes_Q2', tags: ['work', 'notes'] },
      ];
      for (let i = 0; i < demos.length; i++) {
        const d = demos[i];
        const imgData = generateDocumentImage(d.type, d.title);
        const thumb = await generateThumbnail(imgData, 300);
        const page: ScanPage = {
          id: crypto.randomUUID(),
          imageData: imgData,
          originalImageData: imgData,
          width: 800, height: 1050,
          edits: { ...DEFAULT_EDITS, filterMode: d.docType === 'notes' ? 'document' : 'original' },
          order: 0,
        };
        await db.scans.add({
          name: d.name,
          createdAt: new Date(Date.now() - i * 86400000 * 2),
          updatedAt: new Date(Date.now() - i * 86400000 * 2),
          tags: d.tags,
          isFavorite: i === 1,
          isPinned: false,
          isArchived: false,
          isDeleted: false,
          documentType: d.docType,
          ocrCompleted: false,
          quality: 'standard',
          thumbnail: thumb,
          pages: [page],
        } as Scan);
      }
    })();
  }, []);

  const addScan = useCallback(async (scan: Omit<Scan, 'id'>): Promise<number> => {
    return db.scans.add(scan as Scan);
  }, []);

  const updateScan = useCallback(async (id: number, changes: Partial<Scan>): Promise<void> => {
    await db.scans.update(id, { ...changes, updatedAt: new Date() });
    setCurrentScan(prev => prev?.id === id ? { ...prev, ...changes, updatedAt: new Date() } : prev);
  }, []);

  const deleteScan = useCallback(async (id: number): Promise<void> => {
    await db.scans.update(id, { isDeleted: true, deletedAt: new Date() });
    if (currentScan?.id === id) setCurrentScan(null);
  }, [currentScan]);

  const restoreScan = useCallback(async (id: number): Promise<void> => {
    await db.scans.update(id, { isDeleted: false, deletedAt: undefined });
  }, []);

  const permanentlyDeleteScan = useCallback(async (id: number): Promise<void> => {
    await db.scans.delete(id);
    if (currentScan?.id === id) setCurrentScan(null);
  }, [currentScan]);

  const toggleFavorite = useCallback(async (id: number): Promise<void> => {
    const scan = await db.scans.get(id);
    if (scan) await db.scans.update(id, { isFavorite: !scan.isFavorite, updatedAt: new Date() });
  }, []);

  const togglePin = useCallback(async (id: number): Promise<void> => {
    const scan = await db.scans.get(id);
    if (scan) await db.scans.update(id, { isPinned: !scan.isPinned, updatedAt: new Date() });
  }, []);

  const toggleArchive = useCallback(async (id: number): Promise<void> => {
    const scan = await db.scans.get(id);
    if (scan) await db.scans.update(id, { isArchived: !scan.isArchived, updatedAt: new Date() });
  }, []);

  const moveScanToFolder = useCallback(async (id: number, folderId: number | undefined): Promise<void> => {
    await db.scans.update(id, { folderId, updatedAt: new Date() });
  }, []);

  const duplicateScan = useCallback(async (id: number): Promise<number> => {
    const scan = await db.scans.get(id);
    if (!scan) throw new Error('Scan not found');
    const { id: _id, ...rest } = scan;
    const copy: Omit<Scan, 'id'> = {
      ...rest,
      name: `${scan.name}_copy`,
      createdAt: new Date(),
      updatedAt: new Date(),
      pages: scan.pages.map(p => ({ ...p, id: crypto.randomUUID() })),
    };
    return db.scans.add(copy as Scan);
  }, []);

  const batchDelete = useCallback(async (ids: number[]): Promise<void> => {
    await db.scans.where('id').anyOf(ids).modify({ isDeleted: true, deletedAt: new Date() });
  }, []);

  const batchFavorite = useCallback(async (ids: number[], favorite: boolean): Promise<void> => {
    await db.scans.where('id').anyOf(ids).modify({ isFavorite: favorite, updatedAt: new Date() });
  }, []);

  const batchMove = useCallback(async (ids: number[], folderId: number | undefined): Promise<void> => {
    await db.scans.where('id').anyOf(ids).modify({ folderId, updatedAt: new Date() });
  }, []);

  const emptyTrash = useCallback(async (): Promise<void> => {
    const ids = await db.scans.filter(s => !!s.isDeleted).primaryKeys();
    await db.scans.bulkDelete(ids as number[]);
  }, []);

  return (
    <ScanContext.Provider value={{
      scans, currentScan, setCurrentScan,
      scanningState, setScanningState,
      settings, reloadSettings,
      addScan, updateScan, deleteScan, restoreScan, permanentlyDeleteScan,
      toggleFavorite, togglePin, toggleArchive,
      moveScanToFolder, duplicateScan,
      batchDelete, batchFavorite, batchMove, emptyTrash,
    }}>
      {children}
    </ScanContext.Provider>
  );
}

export function useScanContext() {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error('useScanContext must be used within ScanProvider');
  return ctx;
}
