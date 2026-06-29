import { useEffect, useState, useRef, useCallback } from 'react';
import { useRoute, useLocation } from 'wouter';
import { useScanContext } from '@/contexts/ScanContext';
import { db, PageEdits, DEFAULT_EDITS, ScanPage, FilterMode } from '@/lib/db';
import { applyEdits, generateThumbnail, autoEnhance } from '@/lib/imageProcessor';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft, Save, Undo2, Redo2, RotateCw, RotateCcw,
  FlipHorizontal, FlipVertical, Crop, ZoomIn, ZoomOut,
  Maximize2, Sparkles, Check, X, ChevronDown, ChevronUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const FILTERS: { id: FilterMode; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'document', label: 'Document' },
  { id: 'photo', label: 'Photo' },
  { id: 'photocopy', label: 'Photocopy' },
  { id: 'grayscale', label: 'Grayscale' },
  { id: 'bw', label: 'B & W' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'magic_color', label: 'Magic Color' },
  { id: 'id_card', label: 'ID Card' },
  { id: 'receipt', label: 'Receipt' },
];

interface SliderDef {
  key: keyof PageEdits;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  format?: (v: number) => string;
}

const ADJUSTMENTS: SliderDef[] = [
  { key: 'brightness',  label: 'Brightness',  min: 0,    max: 200,  step: 1,   default: 100, format: v => `${v}%` },
  { key: 'contrast',    label: 'Contrast',    min: 0,    max: 200,  step: 1,   default: 100, format: v => `${v}%` },
  { key: 'saturation',  label: 'Saturation',  min: 0,    max: 200,  step: 1,   default: 100, format: v => `${v}%` },
  { key: 'exposure',    label: 'Exposure',    min: -3,   max: 3,    step: 0.1, default: 0,   format: v => `${v > 0 ? '+' : ''}${v.toFixed(1)}` },
  { key: 'shadows',     label: 'Shadows',     min: -100, max: 100,  step: 1,   default: 0 },
  { key: 'highlights',  label: 'Highlights',  min: -100, max: 100,  step: 1,   default: 0 },
  { key: 'temperature', label: 'Temperature', min: -100, max: 100,  step: 1,   default: 0 },
  { key: 'tint',        label: 'Tint',        min: -100, max: 100,  step: 1,   default: 0 },
  { key: 'gamma',       label: 'Gamma',       min: 0.1,  max: 3,    step: 0.05,default: 1,   format: v => v.toFixed(2) },
  { key: 'sharpen',     label: 'Sharpen',     min: 0,    max: 100,  step: 1,   default: 0 },
  { key: 'denoise',     label: 'Denoise',     min: 0,    max: 100,  step: 1,   default: 0 },
  { key: 'vignette',    label: 'Vignette',    min: 0,    max: 100,  step: 1,   default: 0 },
  { key: 'blur',        label: 'Blur',        min: 0,    max: 100,  step: 1,   default: 0 },
];

interface CropHandle {
  id: string;
  cursor: string;
  xProp: 'left' | 'right' | 'center';
  yProp: 'top' | 'bottom' | 'center';
}

const CROP_HANDLES: CropHandle[] = [
  { id: 'nw', cursor: 'nw-resize', xProp: 'left', yProp: 'top' },
  { id: 'n',  cursor: 'n-resize',  xProp: 'center', yProp: 'top' },
  { id: 'ne', cursor: 'ne-resize', xProp: 'right', yProp: 'top' },
  { id: 'e',  cursor: 'e-resize',  xProp: 'right', yProp: 'center' },
  { id: 'se', cursor: 'se-resize', xProp: 'right', yProp: 'bottom' },
  { id: 's',  cursor: 's-resize',  xProp: 'center', yProp: 'bottom' },
  { id: 'sw', cursor: 'sw-resize', xProp: 'left', yProp: 'bottom' },
  { id: 'w',  cursor: 'w-resize',  xProp: 'left', yProp: 'center' },
];

export default function Editor() {
  const [, params] = useRoute('/edit/:id');
  const id = params?.id ? parseInt(params.id, 10) : null;
  const { updateScan } = useScanContext();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderRef = useRef<number>(0);

  const [scan, setScan] = useState<{ name: string; pages: ScanPage[] } | null>(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [originalImage, setOriginalImage] = useState<string>('');

  // Undo/redo history per page
  const [history, setHistory] = useState<PageEdits[][]>([[{ ...DEFAULT_EDITS }]]);
  const [histIdxArr, setHistIdxArr] = useState<number[]>([0]);
  const [edits, setEdits] = useState<PageEdits>({ ...DEFAULT_EDITS });
  const [saving, setSaving] = useState(false);

  // Zoom & pan
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  // Mobile panel collapse
  const [showPanel, setShowPanel] = useState(false);

  // Crop mode
  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState({ x: 0, y: 0, w: 1, h: 1 }); // fractions 0-1
  const [activeCropHandle, setActiveCropHandle] = useState<string | null>(null);
  const cropDragStart = useRef<{ mx: number; my: number; rect: typeof cropRect } | null>(null);

  // Load scan
  useEffect(() => {
    if (!id) return;
    db.scans.get(id).then(s => {
      if (!s) return;
      setScan({ name: s.name, pages: s.pages });
      const page = s.pages[0];
      setOriginalImage(page.originalImageData);
      const startEdits = { ...DEFAULT_EDITS, ...page.edits };
      setEdits(startEdits);
      setHistory([[startEdits]]);
      setHistIdxArr([0]);
    });
  }, [id]);

  // Switch page
  useEffect(() => {
    if (!scan) return;
    const page = scan.pages[pageIdx];
    setOriginalImage(page.originalImageData);
    const startEdits = { ...DEFAULT_EDITS, ...page.edits };
    setEdits(startEdits);
  }, [pageIdx, scan]);

  // Render canvas with debounce via requestAnimationFrame
  const renderTimerRef = useRef<number>(0);
  useEffect(() => {
    if (!canvasRef.current || !originalImage) return;
    cancelAnimationFrame(renderRef.current);
    renderRef.current = requestAnimationFrame(async () => {
      if (!canvasRef.current) return;
      try {
        await applyEdits(canvasRef.current, originalImage, edits);
      } catch (e) { /* silent */ }
    });
  }, [edits, originalImage]);

  const histIdx = histIdxArr[pageIdx] ?? 0;
  const pageHistory = history[pageIdx] ?? [{ ...DEFAULT_EDITS }];

  const pushHistory = useCallback((newEdits: PageEdits) => {
    setHistory(prev => {
      const pg = [...(prev[pageIdx] ?? []).slice(0, (histIdxArr[pageIdx] ?? 0) + 1), newEdits];
      const next = [...prev];
      next[pageIdx] = pg;
      return next;
    });
    setHistIdxArr(prev => {
      const next = [...prev];
      next[pageIdx] = Math.min((prev[pageIdx] ?? 0) + 1, (history[pageIdx]?.length ?? 0));
      return next;
    });
  }, [pageIdx, histIdxArr, history]);

  const undo = useCallback(() => {
    const idx = histIdx - 1;
    if (idx < 0) return;
    setHistIdxArr(prev => { const n = [...prev]; n[pageIdx] = idx; return n; });
    setEdits({ ...pageHistory[idx] });
  }, [histIdx, pageHistory, pageIdx]);

  const redo = useCallback(() => {
    const idx = histIdx + 1;
    if (idx >= pageHistory.length) return;
    setHistIdxArr(prev => { const n = [...prev]; n[pageIdx] = idx; return n; });
    setEdits({ ...pageHistory[idx] });
  }, [histIdx, pageHistory, pageIdx]);

  // Live update (no history push)
  const setEdit = useCallback(<K extends keyof PageEdits>(key: K, val: PageEdits[K]) => {
    setEdits(prev => ({ ...prev, [key]: val }));
  }, []);

  // Commit on slider release
  const commitEdit = useCallback(() => {
    setEdits(prev => { pushHistory({ ...prev }); return prev; });
  }, [pushHistory]);

  // Discrete edits always push history immediately
  const applyDiscreteEdit = useCallback(<K extends keyof PageEdits>(key: K, val: PageEdits[K]) => {
    setEdits(prev => {
      const next = { ...prev, [key]: val };
      pushHistory(next);
      return next;
    });
  }, [pushHistory]);

  const handleAutoEnhance = useCallback(() => {
    if (!canvasRef.current) return;
    const suggested = autoEnhance(canvasRef.current);
    const next: PageEdits = { ...edits, ...suggested };
    setEdits(next);
    pushHistory(next);
    toast({ title: 'Auto-enhanced', description: 'Adjustments applied automatically.' });
  }, [edits, pushHistory, toast]);

  const handleResetAll = useCallback(() => {
    const next: PageEdits = { ...DEFAULT_EDITS };
    setEdits(next);
    pushHistory(next);
  }, [pushHistory]);

  const handleResetKey = useCallback((key: keyof PageEdits, def: number) => {
    applyDiscreteEdit(key, def as PageEdits[typeof key]);
  }, [applyDiscreteEdit]);

  // Crop operations
  const applyCrop = useCallback(() => {
    if (!canvasRef.current) return;
    const cw = canvasRef.current.width, ch = canvasRef.current.height;
    const x = Math.round(cropRect.x * cw);
    const y = Math.round(cropRect.y * ch);
    const width = Math.round(cropRect.w * cw);
    const height = Math.round(cropRect.h * ch);
    applyDiscreteEdit('cropRect', { x, y, width, height });
    setCropMode(false);
    toast({ title: 'Crop applied' });
  }, [cropRect, applyDiscreteEdit, toast]);

  const cancelCrop = useCallback(() => {
    setCropMode(false);
    setCropRect({ x: 0, y: 0, w: 1, h: 1 });
  }, []);

  const startCropMode = useCallback(() => {
    // If there's already a cropRect in edits, restore it as fraction
    if (edits.cropRect && canvasRef.current) {
      const cw = canvasRef.current.width || 1;
      const ch = canvasRef.current.height || 1;
      setCropRect({
        x: edits.cropRect.x / cw,
        y: edits.cropRect.y / ch,
        w: edits.cropRect.width / cw,
        h: edits.cropRect.height / ch,
      });
    } else {
      setCropRect({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
    }
    setCropMode(true);
  }, [edits.cropRect]);

  // Crop handle — unified pointer interaction (mouse + touch via setPointerCapture)
  const onCropHandlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>, handleId: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveCropHandle(handleId);
    cropDragStart.current = { mx: e.clientX, my: e.clientY, rect: { ...cropRect } };
  }, [cropRect]);

  const onCropHandlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>, handleId: string) => {
    if (!cropDragStart.current || !canvasRef.current) return;
    e.preventDefault();
    const cw = canvasRef.current.getBoundingClientRect().width || 1;
    const ch = canvasRef.current.getBoundingClientRect().height || 1;
    const dx = (e.clientX - cropDragStart.current.mx) / cw;
    const dy = (e.clientY - cropDragStart.current.my) / ch;
    const r = { ...cropDragStart.current.rect };
    const h = handleId;
    if (h.includes('w')) { r.x = Math.max(0, Math.min(r.x + dx, r.x + r.w - 0.05)); r.w = cropDragStart.current.rect.w - dx; }
    if (h.includes('e')) { r.w = Math.min(1 - r.x, Math.max(0.05, cropDragStart.current.rect.w + dx)); }
    if (h.includes('n')) { r.y = Math.max(0, Math.min(r.y + dy, r.y + r.h - 0.05)); r.h = cropDragStart.current.rect.h - dy; }
    if (h.includes('s')) { r.h = Math.min(1 - r.y, Math.max(0.05, cropDragStart.current.rect.h + dy)); }
    r.x = Math.max(0, Math.min(0.95, r.x));
    r.y = Math.max(0, Math.min(0.95, r.y));
    r.w = Math.max(0.05, Math.min(1 - r.x, r.w));
    r.h = Math.max(0.05, Math.min(1 - r.y, r.h));
    setCropRect(r);
  }, []);

  const onCropHandlePointerUp = useCallback(() => {
    setActiveCropHandle(null);
    cropDragStart.current = null;
  }, []);

  // Save all pages
  const handleSave = useCallback(async () => {
    if (!scan || !id) return;
    setSaving(true);
    try {
      const updatedPages = scan.pages.map((p, i) => {
        if (i === pageIdx && canvasRef.current) {
          return { ...p, edits, imageData: canvasRef.current.toDataURL('image/jpeg', 0.92) };
        }
        return p;
      });
      const firstImage = updatedPages[0].imageData;
      const thumb = await generateThumbnail(firstImage, 300);
      await updateScan(id, { pages: updatedPages, thumbnail: thumb, updatedAt: new Date() });
      setScan(prev => prev ? { ...prev, pages: updatedPages } : null);
      toast({ title: 'Saved', description: 'Document updated successfully.' });
      setLocation(`/scan/${id}`);
    } catch {
      toast({ title: 'Save failed', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }, [scan, id, pageIdx, edits, updateScan, toast, setLocation]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if (ctrl && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      if (ctrl && e.key === 's') { e.preventDefault(); handleSave(); }
      if (e.key === '+' || e.key === '=') { setZoom(z => Math.min(5, z + 0.25)); }
      if (e.key === '-') { setZoom(z => Math.max(0.1, z - 0.25)); }
      if (e.key === '0') { setZoom(1); setPan({ x: 0, y: 0 }); }
      if (e.key === 'Escape' && cropMode) cancelCrop();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo, handleSave, cropMode, cancelCrop]);

  if (!scan) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="w-10 h-10 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-background flex flex-col md:flex-row z-50 overflow-hidden">
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 w-full md:w-72 border-b md:border-b-0 md:border-r border-border bg-card flex flex-col md:max-h-none md:h-full overflow-hidden">
        {/* Top bar */}
        <div className="h-14 flex items-center justify-between px-3 border-b border-border flex-shrink-0">
          <Button variant="ghost" size="icon" onClick={() => setLocation(`/scan/${id}`)}>
            <ArrowLeft size={18} />
          </Button>
          <span className="font-medium text-sm truncate max-w-[100px]">{scan.name}</span>
          <div className="flex items-center gap-1">
            <Button size="sm" onClick={handleSave} disabled={saving} className="shrink-0">
              {saving ? <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <><Save size={14} className="mr-1" />Save</>}
            </Button>
            {/* Mobile toggle */}
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setShowPanel(p => !p)}>
              {showPanel ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </Button>
          </div>
        </div>

        {/* Collapsible panel content — always visible on desktop, toggled on mobile */}
        <div className={`${showPanel ? 'flex' : 'hidden'} md:flex flex-col flex-1 overflow-hidden`}>

        {/* Undo/Redo + Auto + Reset */}
        <div className="flex items-center gap-1 px-3 py-2 border-b border-border flex-shrink-0">
          <Button variant="ghost" size="icon" onClick={undo} disabled={histIdx <= 0} title="Undo (Ctrl+Z)">
            <Undo2 size={16} />
          </Button>
          <Button variant="ghost" size="icon" onClick={redo} disabled={histIdx >= pageHistory.length - 1} title="Redo (Ctrl+Y)">
            <Redo2 size={16} />
          </Button>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" onClick={handleAutoEnhance} className="text-xs h-7">
            <Sparkles size={13} className="mr-1" />Auto
          </Button>
          <Button variant="ghost" size="sm" onClick={handleResetAll} className="text-xs h-7">
            Reset
          </Button>
        </div>

        {/* Tools */}
        <div className="flex-1 overflow-y-auto">
          <Tabs defaultValue="adjust">
            <TabsList className="w-full grid grid-cols-4 rounded-none border-b border-border h-9 bg-transparent">
              {[['adjust','Adjust'],['filter','Filter'],['crop','Crop'],['transform','Transform']].map(([v,l]) => (
                <TabsTrigger key={v} value={v} className="text-[11px] data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none data-[state=active]:shadow-none data-[state=active]:bg-transparent h-9">
                  {l}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* Adjust */}
            <TabsContent value="adjust" className="m-0 px-3 py-3 space-y-4">
              {ADJUSTMENTS.map(def => {
                const val = (edits[def.key] as number) ?? def.default;
                const isDirty = Math.abs(val - def.default) > 0.001;
                return (
                  <div key={def.key} className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-medium">{def.label}</span>
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground font-mono w-12 text-right">
                          {def.format ? def.format(val) : val}
                        </span>
                        {isDirty && (
                          <button onClick={() => handleResetKey(def.key, def.default)} className="text-muted-foreground hover:text-foreground">
                            <X size={10} />
                          </button>
                        )}
                      </div>
                    </div>
                    <Slider
                      value={[val]}
                      min={def.min} max={def.max} step={def.step}
                      onValueChange={([v]) => setEdit(def.key as keyof PageEdits, v as PageEdits[keyof PageEdits])}
                      onValueCommit={commitEdit}
                      data-testid={`slider-${def.key}`}
                    />
                  </div>
                );
              })}
            </TabsContent>

            {/* Filter */}
            <TabsContent value="filter" className="m-0 px-3 py-3">
              <div className="grid grid-cols-2 gap-2">
                {FILTERS.map(f => (
                  <button
                    key={f.id}
                    data-testid={`filter-${f.id}`}
                    onClick={() => applyDiscreteEdit('filterMode', f.id)}
                    className={`relative px-2 py-2.5 rounded-lg text-xs font-medium border transition-all ${
                      edits.filterMode === f.id
                        ? 'border-primary bg-primary/10 text-primary shadow-[var(--neon-glow-purple)]'
                        : 'border-border hover:border-primary/40 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {edits.filterMode === f.id && (
                      <Check size={10} className="absolute top-1 right-1 text-primary" />
                    )}
                    {f.label}
                  </button>
                ))}
              </div>
            </TabsContent>

            {/* Crop */}
            <TabsContent value="crop" className="m-0 px-3 py-4 space-y-3">
              {!cropMode ? (
                <Button onClick={startCropMode} className="w-full" variant="outline" data-testid="button-start-crop">
                  <Crop size={16} className="mr-2" />Enable Crop Tool
                </Button>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Drag the handles on the image to adjust the crop area.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" variant="outline" onClick={cancelCrop} data-testid="button-cancel-crop">
                      <X size={14} className="mr-1" />Cancel
                    </Button>
                    <Button size="sm" onClick={applyCrop} data-testid="button-apply-crop">
                      <Check size={14} className="mr-1" />Apply
                    </Button>
                  </div>
                </div>
              )}
              {edits.cropRect && (
                <Button variant="ghost" size="sm" className="w-full text-xs text-muted-foreground"
                  onClick={() => applyDiscreteEdit('cropRect', undefined)}>
                  Clear crop
                </Button>
              )}
            </TabsContent>

            {/* Transform */}
            <TabsContent value="transform" className="m-0 px-3 py-4 space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-2">Rotate</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" data-testid="button-rotate-ccw"
                    onClick={() => applyDiscreteEdit('rotation', ((edits.rotation - 90) % 360 + 360) % 360)}>
                    <RotateCcw size={14} className="mr-1" />CCW
                  </Button>
                  <Button variant="outline" size="sm" data-testid="button-rotate-cw"
                    onClick={() => applyDiscreteEdit('rotation', (edits.rotation + 90) % 360)}>
                    <RotateCw size={14} className="mr-1" />CW
                  </Button>
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-2">Flip</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" data-testid="button-flip-h"
                    onClick={() => applyDiscreteEdit('flipH', !edits.flipH)}>
                    <FlipHorizontal size={14} className="mr-1" />Horizontal
                  </Button>
                  <Button variant="outline" size="sm" data-testid="button-flip-v"
                    onClick={() => applyDiscreteEdit('flipV', !edits.flipV)}>
                    <FlipVertical size={14} className="mr-1" />Vertical
                  </Button>
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Rotation: {edits.rotation}°</p>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Page strip (multi-page) */}
        {scan.pages.length > 1 && (
          <div className="border-t border-border p-2 flex gap-2 overflow-x-auto flex-shrink-0">
            {scan.pages.map((p, i) => (
              <button key={p.id} onClick={() => setPageIdx(i)}
                className={`flex-shrink-0 w-12 h-16 rounded border-2 overflow-hidden ${pageIdx === i ? 'border-primary' : 'border-border'}`}>
                <img src={p.imageData} alt={`Page ${i+1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
        </div>{/* end collapsible */}
      </div>

      {/* ── Canvas area ──────────────────────────────────────────────────── */}
      <div className="flex-1 relative overflow-hidden bg-[#111] flex flex-col">
        {/* Zoom controls */}
        <div className="absolute top-3 right-3 z-10 flex gap-1">
          <Button variant="secondary" size="icon" className="h-7 w-7 rounded-full shadow" onClick={() => setZoom(z => Math.min(5, +(z+0.25).toFixed(2)))}>
            <ZoomIn size={13} />
          </Button>
          <span className="bg-black/60 text-white text-xs px-2 py-1 rounded-full flex items-center font-mono">{Math.round(zoom*100)}%</span>
          <Button variant="secondary" size="icon" className="h-7 w-7 rounded-full shadow" onClick={() => setZoom(z => Math.max(0.1, +(z-0.25).toFixed(2)))}>
            <ZoomOut size={13} />
          </Button>
          <Button variant="secondary" size="icon" className="h-7 w-7 rounded-full shadow" onClick={() => { setZoom(1); setPan({x:0,y:0}); }}>
            <Maximize2 size={13} />
          </Button>
        </div>

        {/* Canvas container */}
        <div ref={containerRef} className="flex-1 flex items-center justify-center overflow-hidden p-4">
          <div style={{ transform: `scale(${zoom}) translate(${pan.x}px, ${pan.y}px)`, transformOrigin: 'center', position: 'relative', display: 'inline-block' }}>
            <canvas
              ref={canvasRef}
              data-testid="editor-canvas"
              className="max-w-full max-h-[80vh] block shadow-2xl rounded"
              style={{ background: '#fff' }}
            />

            {/* Crop overlay */}
            {cropMode && (
              <div className="absolute inset-0 pointer-events-none">
                {/* Dark overlay outside crop */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{position:'absolute',top:0,left:0}}>
                  <defs>
                    <mask id="crop-mask">
                      <rect width="100%" height="100%" fill="white"/>
                      <rect
                        x={`${cropRect.x * 100}%`} y={`${cropRect.y * 100}%`}
                        width={`${cropRect.w * 100}%`} height={`${cropRect.h * 100}%`}
                        fill="black"
                      />
                    </mask>
                  </defs>
                  <rect width="100%" height="100%" fill="rgba(0,0,0,0.5)" mask="url(#crop-mask)"/>
                  {/* Crop border */}
                  <rect
                    x={`${cropRect.x * 100}%`} y={`${cropRect.y * 100}%`}
                    width={`${cropRect.w * 100}%`} height={`${cropRect.h * 100}%`}
                    fill="none" stroke="white" strokeWidth="1.5" strokeDasharray="4 2"
                  />
                  {/* Rule-of-thirds grid */}
                  {[1/3, 2/3].map(f => (
                    <g key={f}>
                      <line
                        x1={`${(cropRect.x + cropRect.w * f) * 100}%`} y1={`${cropRect.y * 100}%`}
                        x2={`${(cropRect.x + cropRect.w * f) * 100}%`} y2={`${(cropRect.y + cropRect.h) * 100}%`}
                        stroke="white" strokeOpacity="0.2" strokeWidth="0.5"
                      />
                      <line
                        x1={`${cropRect.x * 100}%`} y1={`${(cropRect.y + cropRect.h * f) * 100}%`}
                        x2={`${(cropRect.x + cropRect.w) * 100}%`} y2={`${(cropRect.y + cropRect.h * f) * 100}%`}
                        stroke="white" strokeOpacity="0.2" strokeWidth="0.5"
                      />
                    </g>
                  ))}
                </svg>

                {/* Handles — large tap targets for mobile touch */}
                {CROP_HANDLES.map(h => {
                  const left = h.xProp === 'left' ? cropRect.x * 100
                    : h.xProp === 'right' ? (cropRect.x + cropRect.w) * 100
                    : (cropRect.x + cropRect.w / 2) * 100;
                  const top = h.yProp === 'top' ? cropRect.y * 100
                    : h.yProp === 'bottom' ? (cropRect.y + cropRect.h) * 100
                    : (cropRect.y + cropRect.h / 2) * 100;
                  const isActive = activeCropHandle === h.id;
                  return (
                    <div
                      key={h.id}
                      data-testid={`crop-handle-${h.id}`}
                      onPointerDown={e => onCropHandlePointerDown(e, h.id)}
                      onPointerMove={e => onCropHandlePointerMove(e, h.id)}
                      onPointerUp={onCropHandlePointerUp}
                      onPointerCancel={onCropHandlePointerUp}
                      style={{
                        position: 'absolute',
                        left: `${left}%`, top: `${top}%`,
                        transform: 'translate(-50%,-50%)',
                        cursor: h.cursor,
                        pointerEvents: 'auto',
                        touchAction: 'none',
                        zIndex: 20,
                        // 44px touch target, 20px visible dot
                        width: 44, height: 44,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      <div style={{
                        width: 20, height: 20,
                        borderRadius: '50%',
                        background: isActive ? 'var(--neon-cyan, #22d3ee)' : '#fff',
                        border: `3px solid ${isActive ? '#22d3ee' : 'rgba(139,92,246,0.9)'}`,
                        boxShadow: isActive
                          ? '0 0 0 2px rgba(34,211,238,0.4), 0 2px 8px rgba(0,0,0,0.5)'
                          : '0 0 0 2px rgba(139,92,246,0.3), 0 2px 8px rgba(0,0,0,0.5)',
                        transition: 'background 0.15s, border-color 0.15s',
                      }} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Page indicator */}
        {scan.pages.length > 1 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
            <Badge variant="secondary" className="text-xs">
              Page {pageIdx + 1} / {scan.pages.length}
            </Badge>
          </div>
        )}
      </div>
    </div>
  );
}
