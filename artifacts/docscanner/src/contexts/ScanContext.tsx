import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { db, Scan, ScanPage, PageEdits } from '../lib/db';
import { useLiveQuery } from 'dexie-react-hooks';

interface ScanContextType {
  scans: Scan[];
  currentScan: Scan | null;
  setCurrentScan: (scan: Scan | null) => void;
  scanningState: 'idle' | 'capturing' | 'processing' | 'done';
  setScanningState: (state: 'idle' | 'capturing' | 'processing' | 'done') => void;
  addScan: (scan: Omit<Scan, 'id'>) => Promise<number>;
  updateScan: (id: number, changes: Partial<Scan>) => Promise<void>;
  deleteScan: (id: number) => Promise<void>;
  toggleFavorite: (id: number) => Promise<void>;
  seedDemoData: () => Promise<void>;
}

const ScanContext = createContext<ScanContextType | undefined>(undefined);

export function ScanProvider({ children }: { children: React.ReactNode }) {
  const scans = useLiveQuery(() => db.scans.where('isDeleted').equals(0).reverse().sortBy('createdAt')) || [];
  const [currentScan, setCurrentScan] = useState<Scan | null>(null);
  const [scanningState, setScanningState] = useState<'idle' | 'capturing' | 'processing' | 'done'>('idle');

  const addScan = useCallback(async (scan: Omit<Scan, 'id'>) => {
    return await db.scans.add(scan as Scan);
  }, []);

  const updateScan = useCallback(async (id: number, changes: Partial<Scan>) => {
    await db.scans.update(id, { ...changes, updatedAt: new Date() });
    if (currentScan?.id === id) {
      setCurrentScan(prev => prev ? { ...prev, ...changes, updatedAt: new Date() } : null);
    }
  }, [currentScan]);

  const deleteScan = useCallback(async (id: number) => {
    await db.scans.update(id, { isDeleted: true, deletedAt: new Date() });
    if (currentScan?.id === id) setCurrentScan(null);
  }, [currentScan]);

  const toggleFavorite = useCallback(async (id: number) => {
    const scan = await db.scans.get(id);
    if (scan) {
      await updateScan(id, { isFavorite: !scan.isFavorite });
    }
  }, [updateScan]);

  const generatePlaceholderImage = (text: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 800, 1000);
      ctx.fillStyle = '#333333';
      ctx.font = '40px sans-serif';
      ctx.fillText(text, 50, 100);
      
      // Draw some fake lines
      ctx.lineWidth = 2;
      for (let i = 0; i < 15; i++) {
        ctx.beginPath();
        ctx.moveTo(50, 150 + i * 50);
        ctx.lineTo(750, 150 + i * 50);
        ctx.stroke();
      }
    }
    return canvas.toDataURL('image/jpeg');
  };

  const seedDemoData = useCallback(async () => {
    const count = await db.scans.count();
    if (count === 0) {
      const defaultEdits: PageEdits = {
        brightness: 100, contrast: 100, saturation: 100, shadows: 0, highlights: 0,
        temperature: 0, tint: 0, gamma: 1, exposure: 0, sharpen: 0, blur: 0, denoise: 0, vignette: 0,
        filterMode: 'document', rotation: 0, flipH: false, flipV: false
      };

      const demoScans: Omit<Scan, 'id'>[] = [
        {
          name: "Invoice_March_2025",
          createdAt: new Date(),
          updatedAt: new Date(),
          tags: ["invoice", "finance"],
          isFavorite: false,
          isPinned: false,
          isArchived: false,
          isDeleted: false,
          documentType: "invoice",
          ocrCompleted: false,
          quality: "standard",
          thumbnail: generatePlaceholderImage("Invoice #12345"),
          pages: [{
            id: crypto.randomUUID(),
            imageData: generatePlaceholderImage("Invoice #12345"),
            originalImageData: generatePlaceholderImage("Invoice #12345"),
            width: 800,
            height: 1000,
            edits: { ...defaultEdits },
            order: 0
          }]
        },
        {
          name: "Passport_Scan",
          createdAt: new Date(Date.now() - 86400000),
          updatedAt: new Date(Date.now() - 86400000),
          tags: ["id", "travel"],
          isFavorite: true,
          isPinned: true,
          isArchived: false,
          isDeleted: false,
          documentType: "passport",
          ocrCompleted: false,
          quality: "high",
          thumbnail: generatePlaceholderImage("Passport MRZ..."),
          pages: [{
            id: crypto.randomUUID(),
            imageData: generatePlaceholderImage("Passport MRZ..."),
            originalImageData: generatePlaceholderImage("Passport MRZ..."),
            width: 800,
            height: 1000,
            edits: { ...defaultEdits },
            order: 0
          }]
        },
        {
          name: "Meeting_Notes",
          createdAt: new Date(Date.now() - 86400000 * 2),
          updatedAt: new Date(Date.now() - 86400000 * 2),
          tags: ["work", "notes"],
          isFavorite: false,
          isPinned: false,
          isArchived: false,
          isDeleted: false,
          documentType: "notes",
          ocrCompleted: false,
          quality: "fast",
          thumbnail: generatePlaceholderImage("Project Alpha Sync"),
          pages: [{
            id: crypto.randomUUID(),
            imageData: generatePlaceholderImage("Project Alpha Sync"),
            originalImageData: generatePlaceholderImage("Project Alpha Sync"),
            width: 800,
            height: 1000,
            edits: { ...defaultEdits },
            order: 0
          }]
        }
      ];

      for (const scan of demoScans) {
        await db.scans.add(scan as Scan);
      }
    }
  }, []);

  useEffect(() => {
    seedDemoData();
  }, [seedDemoData]);

  return (
    <ScanContext.Provider value={{
      scans,
      currentScan,
      setCurrentScan,
      scanningState,
      setScanningState,
      addScan,
      updateScan,
      deleteScan,
      toggleFavorite,
      seedDemoData
    }}>
      {children}
    </ScanContext.Provider>
  );
}

export function useScanContext() {
  const context = useContext(ScanContext);
  if (context === undefined) {
    throw new Error('useScanContext must be used within a ScanProvider');
  }
  return context;
}
