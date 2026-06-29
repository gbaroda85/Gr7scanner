import { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { useScanContext } from '@/contexts/ScanContext';
import { generateThumbnail, detectDocumentCorners, applyPerspectiveTransform } from '@/lib/imageProcessor';
import { DEFAULT_EDITS, DocumentType, QualityPreset, ScanPage } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import {
  X, Camera, Image as ImageIcon, Zap, ZapOff, ChevronDown, ChevronUp,
  Upload, ClipboardPaste, Settings2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const DOC_TYPES: { id: DocumentType; label: string }[] = [
  { id: 'document',      label: 'Document' },
  { id: 'id_card',       label: 'ID Card' },
  { id: 'receipt',       label: 'Receipt' },
  { id: 'passport',      label: 'Passport' },
  { id: 'business_card', label: 'Business Card' },
  { id: 'notes',         label: 'Notes' },
  { id: 'invoice',       label: 'Invoice' },
  { id: 'book',          label: 'Book' },
  { id: 'photo',         label: 'Photo' },
];

const QUALITY_PRESETS: { id: QualityPreset; label: string; jpeg: number }[] = [
  { id: 'fast',     label: 'Fast',  jpeg: 0.70 },
  { id: 'standard', label: 'Std',   jpeg: 0.85 },
  { id: 'high',     label: 'High',  jpeg: 0.92 },
  { id: 'ultra_hd', label: 'Ultra', jpeg: 1.00 },
];

interface Point { x: number; y: number; }

function clampPoint(p: Point, vw: number, vh: number): Point {
  return { x: Math.max(0, Math.min(vw, p.x)), y: Math.max(0, Math.min(vh, p.y)) };
}

/** Convert video-space corners → overlay-canvas-space corners */
function toCanvas(corners: Point[], vw: number, vh: number, cw: number, ch: number): Point[] {
  return corners.map(c => ({ x: c.x * cw / vw, y: c.y * ch / vh }));
}

/** Convert overlay-canvas-space point → video-space */
function toVideo(p: Point, vw: number, vh: number, cw: number, ch: number): Point {
  return { x: p.x * vw / cw, y: p.y * vh / ch };
}

export default function Scanner() {
  const [, setLocation] = useLocation();
  const { addScan } = useScanContext();
  const { toast } = useToast();

  // Camera
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [autoDetect, setAutoDetect] = useState(true);

  // Corners are stored in VIDEO pixel space
  const [corners, setCorners] = useState<Point[]>([]);
  // Which corner index is being dragged (-1 = none)
  const draggingIdx = useRef<number>(-1);
  // Pause auto-detect while user is manually dragging
  const isDragging = useRef(false);

  // UI state
  const [isCapturing, setIsCapturing] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [docType, setDocType] = useState<DocumentType>('document');
  const [quality, setQuality] = useState<QualityPreset>('high');

  // File input
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // ── Camera start ────────────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => setCameraReady(true);
      }
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Camera access denied');
    }
  }, []);

  useEffect(() => {
    startCamera();
    return () => { streamRef.current?.getTracks().forEach(t => t.stop()); };
  }, [startCamera]);

  // ── Canvas size sync ────────────────────────────────────────────────────────
  const syncOverlaySize = useCallback(() => {
    const vid = videoRef.current, oc = overlayCanvasRef.current;
    if (!vid || !oc) return;
    const { width, height } = vid.getBoundingClientRect();
    if (width > 0 && height > 0) {
      oc.width = Math.round(width);
      oc.height = Math.round(height);
    }
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const obs = new ResizeObserver(syncOverlaySize);
    obs.observe(vid);
    return () => obs.disconnect();
  }, [syncOverlaySize]);

  // ── Set default corners as soon as camera is ready ─────────────────────────
  useEffect(() => {
    if (!cameraReady) return;
    // Small delay to ensure video dimensions are populated
    const t = setTimeout(() => {
      const vid = videoRef.current;
      if (!vid) return;
      syncOverlaySize();
      const vw = vid.videoWidth || 1280;
      const vh = vid.videoHeight || 720;
      const pad = 0.1; // 10% inset from edges
      setCorners([
        { x: vw * pad,       y: vh * pad       }, // TL
        { x: vw * (1 - pad), y: vh * pad       }, // TR
        { x: vw * (1 - pad), y: vh * (1 - pad) }, // BR
        { x: vw * pad,       y: vh * (1 - pad) }, // BL
      ]);
    }, 200);
    return () => clearTimeout(t);
  }, [cameraReady, syncOverlaySize]);

  // ── Auto edge detection every 700 ms ───────────────────────────────────────
  useEffect(() => {
    if (!cameraReady || !autoDetect) return;
    const run = () => {
      if (isDragging.current) return; // don't override manual corners while dragging
      const vid = videoRef.current;
      if (!vid || vid.readyState < 2) return;
      const vw = vid.videoWidth, vh = vid.videoHeight;
      if (!vw || !vh) return;
      const tmp = document.createElement('canvas');
      tmp.width = vw; tmp.height = vh;
      tmp.getContext('2d')!.drawImage(vid, 0, 0);
      const detected = detectDocumentCorners(tmp);
      if (detected.length === 4) setCorners(detected);
    };
    run();
    const id = window.setInterval(run, 700);
    return () => clearInterval(id);
  }, [cameraReady, autoDetect]);

  // ── Draw overlay ────────────────────────────────────────────────────────────
  useEffect(() => {
    const oc = overlayCanvasRef.current;
    const vid = videoRef.current;
    if (!oc || !vid || corners.length !== 4) return;
    const vw = vid.videoWidth || 1, vh = vid.videoHeight || 1;
    const cw = oc.width, ch = oc.height;
    const sc = toCanvas(corners, vw, vh, cw, ch);
    const ctx = oc.getContext('2d')!;
    ctx.clearRect(0, 0, cw, ch);

    // Filled polygon
    ctx.beginPath();
    ctx.moveTo(sc[0].x, sc[0].y);
    sc.forEach((p, i) => { if (i > 0) ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = 'rgba(139,92,246,0.15)';
    ctx.fill();
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corner handles — larger so they're easier to tap
    sc.forEach((p, i) => {
      // Outer ring
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.fillStyle = draggingIdx.current === i ? 'rgba(34,211,238,0.25)' : 'rgba(139,92,246,0.2)';
      ctx.fill();
      // Inner dot
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = draggingIdx.current === i ? '#22d3ee' : '#8b5cf6';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });
  }, [corners]);

  // ── Unified pointer drag (works for mouse AND touch) ────────────────────────
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (corners.length !== 4) return;
    const oc = overlayCanvasRef.current;
    const vid = videoRef.current;
    if (!oc || !vid) return;

    const rect = oc.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (oc.width / rect.width);
    const py = (e.clientY - rect.top) * (oc.height / rect.height);

    const vw = vid.videoWidth || 1, vh = vid.videoHeight || 1;
    const sc = toCanvas(corners, vw, vh, oc.width, oc.height);

    // Hit test — 44px tap target radius (Apple HIG recommendation)
    const hit = sc.findIndex(p => Math.hypot(p.x - px, p.y - py) < 44);
    if (hit < 0) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId); // keeps events flowing even when pointer leaves canvas
    draggingIdx.current = hit;
    isDragging.current = true;
  }, [corners]);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingIdx.current < 0) return;
    const oc = overlayCanvasRef.current;
    const vid = videoRef.current;
    if (!oc || !vid) return;

    e.preventDefault();
    const rect = oc.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (oc.width / rect.width);
    const py = (e.clientY - rect.top) * (oc.height / rect.height);

    const vw = vid.videoWidth || 1, vh = vid.videoHeight || 1;
    const newVidPoint = clampPoint(toVideo({ x: px, y: py }, vw, vh, oc.width, oc.height), vw, vh);

    setCorners(prev => {
      const next = [...prev];
      next[draggingIdx.current] = newVidPoint;
      return next;
    });
  }, []);

  const onPointerUp = useCallback(() => {
    draggingIdx.current = -1;
    // Keep isDragging.current = true for 1.5s so auto-detect doesn't immediately reset
    setTimeout(() => { isDragging.current = false; }, 1500);
  }, []);

  // ── Reset corners to full frame ─────────────────────────────────────────────
  const resetCorners = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const vw = vid.videoWidth || 1280, vh = vid.videoHeight || 720;
    const pad = 0.05;
    setCorners([
      { x: vw * pad,       y: vh * pad       },
      { x: vw * (1 - pad), y: vh * pad       },
      { x: vw * (1 - pad), y: vh * (1 - pad) },
      { x: vw * pad,       y: vh * (1 - pad) },
    ]);
  }, []);

  // ── Capture ─────────────────────────────────────────────────────────────────
  const captureFrame = useCallback(async (sourceImageUrl?: string): Promise<string> => {
    let imgUrl = sourceImageUrl;
    if (!imgUrl) {
      const vid = videoRef.current;
      if (!vid) throw new Error('No camera');
      const vw = vid.videoWidth, vh = vid.videoHeight;
      const tmp = document.createElement('canvas');
      tmp.width = vw; tmp.height = vh;
      tmp.getContext('2d')!.drawImage(vid, 0, 0);
      const jq = QUALITY_PRESETS.find(q => q.id === quality)?.jpeg ?? 0.92;
      if (corners.length === 4) {
        const corrected = applyPerspectiveTransform(tmp, corners);
        imgUrl = corrected.toDataURL('image/jpeg', jq);
      } else {
        imgUrl = tmp.toDataURL('image/jpeg', jq);
      }
    }
    return imgUrl;
  }, [corners, quality]);

  const saveScanAndNavigate = useCallback(async (imageUrl: string) => {
    const thumb = await generateThumbnail(imageUrl, 300);
    const page: ScanPage = {
      id: crypto.randomUUID(),
      imageData: imageUrl,
      originalImageData: imageUrl,
      width: 800, height: 600,
      edits: { ...DEFAULT_EDITS },
      order: 0,
    };
    const scanId = await addScan({
      name: `Scan_${new Date().toLocaleDateString('en', { month: 'short', day: '2-digit' })}_${Date.now().toString(36).slice(-4).toUpperCase()}`,
      createdAt: new Date(), updatedAt: new Date(),
      tags: [], isFavorite: false, isPinned: false,
      isArchived: false, isDeleted: false,
      documentType: docType, ocrCompleted: false,
      quality, thumbnail: thumb, pages: [page],
    });
    setLocation(`/edit/${scanId}`);
  }, [addScan, docType, quality, setLocation]);

  const handleCapture = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    try {
      const imgUrl = await captureFrame();
      await saveScanAndNavigate(imgUrl);
    } catch (err) {
      toast({ title: 'Capture failed', description: String(err), variant: 'destructive' });
      setIsCapturing(false);
    }
  }, [isCapturing, captureFrame, saveScanAndNavigate, toast]);

  // ── File / paste / drop ─────────────────────────────────────────────────────
  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      toast({ title: 'Unsupported file', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }
    const url = await new Promise<string>((res, rej) => {
      const reader = new FileReader();
      reader.onload = e => res(e.target!.result as string);
      reader.onerror = rej;
      reader.readAsDataURL(file);
    });
    await saveScanAndNavigate(url);
  }, [saveScanAndNavigate, toast]);

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const f of files) await processFile(f);
    e.target.value = '';
  }, [processFile]);

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      for (const item of Array.from(e.clipboardData?.items ?? [])) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) { await processFile(file); break; }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [processFile]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setIsDraggingFile(false);
    for (const f of Array.from(e.dataTransfer.files)) await processFile(f);
  };

  return (
    <div
      className={`fixed inset-0 bg-black z-50 flex flex-col ${isDraggingFile ? 'ring-4 ring-primary' : ''}`}
      onDragOver={e => { e.preventDefault(); setIsDraggingFile(true); }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <input ref={fileInputRef} type="file" accept="image/*,application/pdf" multiple
        className="sr-only" onChange={handleFileChange} />

      {/* Top bar */}
      <div className="flex-shrink-0 h-16 flex items-center justify-between px-4 z-10
                      bg-gradient-to-b from-black/80 to-transparent absolute top-0 inset-x-0">
        <Button variant="ghost" size="icon"
          className="rounded-full bg-black/40 text-white hover:bg-black/60"
          onClick={() => setLocation('/')}>
          <X size={22} />
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon"
            className="rounded-full bg-black/40 text-white hover:bg-black/60"
            onClick={() => setAutoDetect(v => !v)}
            title={autoDetect ? 'Auto-detect on' : 'Auto-detect off'}>
            {autoDetect ? <Zap size={18} className="text-primary" /> : <ZapOff size={18} />}
          </Button>
          {/* Reset corners button */}
          {corners.length === 4 && (
            <Button variant="ghost" size="sm"
              className="rounded-full bg-black/40 text-white hover:bg-black/60 text-xs px-3"
              onClick={resetCorners}>
              Reset
            </Button>
          )}
          <Button variant="ghost" size="icon"
            className="rounded-full bg-black/40 text-white hover:bg-black/60"
            onClick={() => setShowControls(v => !v)}>
            <Settings2 size={18} />
          </Button>
        </div>
      </div>

      {/* Viewfinder */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center">
        {cameraError ? (
          <div className="flex flex-col items-center gap-4 text-white text-center p-8">
            <Camera size={48} className="opacity-50" />
            <p className="text-sm opacity-70">{cameraError}</p>
            <p className="text-xs opacity-50">Camera permission required, or upload a file instead.</p>
            <Button variant="outline" className="text-white border-white/40"
              onClick={() => fileInputRef.current?.click()}>
              <Upload size={16} className="mr-2" />Upload File
            </Button>
          </div>
        ) : (
          <>
            <video ref={videoRef} autoPlay playsInline muted
              className="w-full h-full object-cover" />

            {/* Edge detection overlay — handles ALL pointer interaction */}
            <canvas
              ref={overlayCanvasRef}
              className="absolute inset-0 w-full h-full"
              style={{ touchAction: 'none', cursor: corners.length === 4 ? 'crosshair' : 'default' }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />

            {/* Guide corners when no detection yet */}
            {corners.length === 0 && (
              <div className="absolute inset-6 pointer-events-none flex flex-col justify-between">
                <div className="flex justify-between">
                  <div className="w-8 h-8 border-t-4 border-l-4 border-primary/70 rounded-tl" />
                  <div className="w-8 h-8 border-t-4 border-r-4 border-primary/70 rounded-tr" />
                </div>
                <div className="flex justify-center">
                  <motion.div
                    animate={{ opacity: [0.4, 0.9, 0.4] }}
                    transition={{ repeat: Infinity, duration: 2.5 }}
                    className="px-3 py-1 rounded-full bg-black/60 backdrop-blur text-white/80 text-xs tracking-wider"
                  >
                    Position document in frame
                  </motion.div>
                </div>
                <div className="flex justify-between">
                  <div className="w-8 h-8 border-b-4 border-l-4 border-primary/70 rounded-bl" />
                  <div className="w-8 h-8 border-b-4 border-r-4 border-primary/70 rounded-br" />
                </div>
              </div>
            )}

            {/* Hint label when corners are shown */}
            {corners.length === 4 && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none">
                <div className="px-3 py-1 rounded-full bg-black/60 backdrop-blur text-white/70 text-xs">
                  Drag corners to adjust crop area
                </div>
              </div>
            )}

            {/* Capture flash */}
            <AnimatePresence>
              {isCapturing && (
                <motion.div
                  initial={{ opacity: 0.9 }} animate={{ opacity: 0 }}
                  exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
                  className="absolute inset-0 bg-white pointer-events-none z-20"
                />
              )}
            </AnimatePresence>

            {/* Drop overlay */}
            <AnimatePresence>
              {isDraggingFile && (
                <motion.div
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-primary/20 border-4 border-primary flex items-center justify-center z-30"
                >
                  <div className="text-white text-center">
                    <Upload size={40} className="mx-auto mb-2" />
                    <p className="text-lg font-medium">Drop image here</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {/* Controls panel */}
        <AnimatePresence>
          {showControls && (
            <motion.div
              initial={{ y: 200, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              exit={{ y: 200, opacity: 0 }}
              className="absolute bottom-0 left-0 right-0 bg-black/90 backdrop-blur-lg p-4
                         rounded-t-2xl border-t border-white/10 z-30"
            >
              <div className="space-y-4">
                <div>
                  <p className="text-white/50 text-xs mb-2">Document Type</p>
                  <div className="flex flex-wrap gap-2">
                    {DOC_TYPES.map(t => (
                      <button key={t.id} onClick={() => setDocType(t.id)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                          docType === t.id
                            ? 'bg-primary border-primary text-white'
                            : 'border-white/20 text-white/60 hover:border-white/40'
                        }`}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-white/50 text-xs mb-2">Quality</p>
                  <div className="flex gap-2">
                    {QUALITY_PRESETS.map(q => (
                      <button key={q.id} onClick={() => setQuality(q.id)}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                          quality === q.id
                            ? 'bg-primary/80 border-primary text-white'
                            : 'border-white/20 text-white/60 hover:border-white/40'
                        }`}>
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom bar */}
      <div className="flex-shrink-0 h-28 bg-black flex items-center justify-between px-6">
        {/* Upload / paste */}
        <div className="flex flex-col gap-2">
          <Button variant="ghost" size="icon"
            className="rounded-xl bg-white/10 text-white w-12 h-12"
            onClick={() => fileInputRef.current?.click()}>
            <ImageIcon size={22} />
          </Button>
          <Button variant="ghost" size="icon"
            className="rounded-xl bg-white/10 text-white w-12 h-12"
            onClick={() => toast({ title: 'Paste', description: 'Use Ctrl+V / Cmd+V to paste.' })}>
            <ClipboardPaste size={20} />
          </Button>
        </div>

        {/* Shutter */}
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={handleCapture}
          disabled={isCapturing || !!cameraError}
          className="w-20 h-20 rounded-full border-4 border-white/40 p-1.5
                     flex items-center justify-center disabled:opacity-50 scan-pulse"
        >
          <div className="w-full h-full rounded-full bg-gradient-to-br
                          from-[var(--neon-purple)] to-[var(--neon-cyan)]
                          shadow-[var(--neon-glow-purple)]" />
        </motion.button>

        {/* Controls toggle */}
        <Button variant="ghost" size="icon"
          className="rounded-xl bg-white/10 text-white w-12 h-12"
          onClick={() => setShowControls(v => !v)}>
          {showControls ? <ChevronDown size={22} /> : <ChevronUp size={22} />}
        </Button>
      </div>
    </div>
  );
}
