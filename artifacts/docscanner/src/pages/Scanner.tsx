import { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { useScanContext } from '@/contexts/ScanContext';
import { generateThumbnail, detectDocumentCorners, applyPerspectiveTransform } from '@/lib/imageProcessor';
import { DEFAULT_EDITS, DocumentType, QualityPreset, ScanPage } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import {
  X, Camera, Image as ImageIcon, Zap, ZapOff, ChevronDown, ChevronUp,
  Upload, FileInput, ClipboardPaste, Settings2,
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
  { id: 'fast',     label: 'Fast',    jpeg: 0.70 },
  { id: 'standard', label: 'Std',     jpeg: 0.85 },
  { id: 'high',     label: 'High',    jpeg: 0.92 },
  { id: 'ultra_hd', label: 'Ultra',   jpeg: 1.00 },
];

interface Point { x: number; y: number; }

function clampPoint(p: Point, vw: number, vh: number): Point {
  return { x: Math.max(0, Math.min(vw, p.x)), y: Math.max(0, Math.min(vh, p.y)) };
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
  const [flashOn, setFlashOn] = useState(false);
  const [autoDetect, setAutoDetect] = useState(true);

  // Edge detection corners (in video pixel space)
  const [corners, setCorners] = useState<Point[]>([]);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);
  const detectionTimer = useRef<number>(0);

  // UI state
  const [isCapturing, setIsCapturing] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [docType, setDocType] = useState<DocumentType>('document');
  const [quality, setQuality] = useState<QualityPreset>('high');

  // File input
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Start camera
  const startCamera = useCallback(async () => {
    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          setCameraReady(true);
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Camera access denied';
      setCameraError(msg);
    }
  }, []);

  useEffect(() => {
    startCamera();
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop());
      clearInterval(detectionTimer.current);
    };
  }, [startCamera]);

  // Auto edge detection every 600ms
  useEffect(() => {
    if (!cameraReady || !autoDetect) return;
    const run = () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      const vw = videoRef.current.videoWidth;
      const vh = videoRef.current.videoHeight;
      if (!vw || !vh) return;
      const tmp = document.createElement('canvas');
      tmp.width = vw; tmp.height = vh;
      tmp.getContext('2d')!.drawImage(videoRef.current, 0, 0);
      const detected = detectDocumentCorners(tmp);
      if (detected.length === 4) setCorners(detected);
    };
    run();
    const id = window.setInterval(run, 700);
    return () => clearInterval(id);
  }, [cameraReady, autoDetect]);

  // Draw edge detection overlay
  useEffect(() => {
    const oc = overlayCanvasRef.current;
    const vid = videoRef.current;
    if (!oc || !vid || corners.length !== 4) return;
    const vw = vid.videoWidth || 1, vh = vid.videoHeight || 1;
    const dw = oc.width, dh = oc.height;
    const scaleX = dw / vw, scaleY = dh / vh;
    const ctx = oc.getContext('2d')!;
    ctx.clearRect(0, 0, dw, dh);
    // Polygon fill
    const sc = corners.map(c => ({ x: c.x * scaleX, y: c.y * scaleY }));
    ctx.beginPath();
    ctx.moveTo(sc[0].x, sc[0].y);
    sc.forEach((p, i) => { if (i > 0) ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = 'rgba(139,92,246,0.12)';
    ctx.fill();
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Corner circles
    sc.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = draggingCorner === i ? '#22d3ee' : '#8b5cf6';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }, [corners, draggingCorner]);

  // Corner dragging
  const getVideoScale = () => {
    if (!videoRef.current || !overlayCanvasRef.current) return { sx: 1, sy: 1 };
    const oc = overlayCanvasRef.current;
    const vw = videoRef.current.videoWidth || 1;
    const vh = videoRef.current.videoHeight || 1;
    return { sx: vw / oc.width, sy: vh / oc.height };
  };

  const onOverlayMouseDown = useCallback((e: React.MouseEvent) => {
    if (corners.length !== 4) return;
    const rect = overlayCanvasRef.current!.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (overlayCanvasRef.current!.width / rect.width);
    const my = (e.clientY - rect.top) * (overlayCanvasRef.current!.height / rect.height);
    const { sx, sy } = getVideoScale();
    const sc = corners.map(c => ({ x: c.x / sx, y: c.y / sy }));
    const hit = sc.findIndex(p => Math.hypot(p.x - mx, p.y - my) < 20);
    if (hit >= 0) {
      setDraggingCorner(hit);
      const onMove = (me: MouseEvent) => {
        if (!overlayCanvasRef.current) return;
        const r2 = overlayCanvasRef.current.getBoundingClientRect();
        const nx = (me.clientX - r2.left) * (overlayCanvasRef.current.width / r2.width);
        const ny = (me.clientY - r2.top) * (overlayCanvasRef.current.height / r2.height);
        const vw = videoRef.current?.videoWidth ?? 1, vh = videoRef.current?.videoHeight ?? 1;
        const { sx: sx2, sy: sy2 } = getVideoScale();
        setCorners(prev => {
          const next = [...prev];
          next[hit] = clampPoint({ x: nx * sx2, y: ny * sy2 }, vw, vh);
          return next;
        });
      };
      const onUp = () => {
        setDraggingCorner(null);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
  }, [corners]);

  // Touch drag for corners
  const onOverlayTouchStart = useCallback((e: React.TouchEvent) => {
    if (corners.length !== 4 || !overlayCanvasRef.current) return;
    const touch = e.touches[0];
    const rect = overlayCanvasRef.current.getBoundingClientRect();
    const mx = (touch.clientX - rect.left) * (overlayCanvasRef.current.width / rect.width);
    const my = (touch.clientY - rect.top) * (overlayCanvasRef.current.height / rect.height);
    const { sx, sy } = getVideoScale();
    const sc = corners.map(c => ({ x: c.x / sx, y: c.y / sy }));
    const hit = sc.findIndex(p => Math.hypot(p.x - mx, p.y - my) < 30);
    if (hit < 0) return;
    setDraggingCorner(hit);
    const onMove = (me: TouchEvent) => {
      if (!overlayCanvasRef.current) return;
      const t = me.touches[0];
      const r2 = overlayCanvasRef.current.getBoundingClientRect();
      const nx = (t.clientX - r2.left) * (overlayCanvasRef.current.width / r2.width);
      const ny = (t.clientY - r2.top) * (overlayCanvasRef.current.height / r2.height);
      const vw = videoRef.current?.videoWidth ?? 1, vh = videoRef.current?.videoHeight ?? 1;
      const { sx: sx2, sy: sy2 } = getVideoScale();
      setCorners(prev => {
        const next = [...prev];
        next[hit] = clampPoint({ x: nx * sx2, y: ny * sy2 }, vw, vh);
        return next;
      });
    };
    const onEnd = () => {
      setDraggingCorner(null);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
  }, [corners]);

  const captureFrame = useCallback(async (sourceImageUrl?: string): Promise<string> => {
    let imgUrl = sourceImageUrl;
    if (!imgUrl) {
      if (!videoRef.current) throw new Error('No camera');
      const vw = videoRef.current.videoWidth, vh = videoRef.current.videoHeight;
      const tmp = document.createElement('canvas');
      tmp.width = vw; tmp.height = vh;
      tmp.getContext('2d')!.drawImage(videoRef.current, 0, 0);
      const jq = QUALITY_PRESETS.find(q => q.id === quality)?.jpeg ?? 0.92;
      // Apply perspective correction if corners detected
      if (corners.length === 4) {
        const corrected = applyPerspectiveTransform(tmp, corners);
        imgUrl = corrected.toDataURL('image/jpeg', jq);
      } else {
        imgUrl = tmp.toDataURL('image/jpeg', jq);
      }
    }
    return imgUrl;
  }, [videoRef, corners, quality]);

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
      createdAt: new Date(),
      updatedAt: new Date(),
      tags: [],
      isFavorite: false,
      isPinned: false,
      isArchived: false,
      isDeleted: false,
      documentType: docType,
      ocrCompleted: false,
      quality,
      thumbnail: thumb,
      pages: [page],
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

  // File upload handler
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
    if (files.length === 0) return;
    for (const f of files) await processFile(f);
    e.target.value = '';
  }, [processFile]);

  // Clipboard paste
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) { await processFile(file); break; }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [processFile]);

  // Drag-and-drop
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    for (const f of files) await processFile(f);
  };

  // Sync overlay canvas size with video display size
  const syncOverlaySize = useCallback(() => {
    const vid = videoRef.current, oc = overlayCanvasRef.current;
    if (!vid || !oc) return;
    oc.width = vid.clientWidth; oc.height = vid.clientHeight;
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const obs = new ResizeObserver(syncOverlaySize);
    obs.observe(vid);
    return () => obs.disconnect();
  }, [syncOverlaySize]);

  return (
    <div
      className={`fixed inset-0 bg-black z-50 flex flex-col ${isDragging ? 'ring-4 ring-primary' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="sr-only"
        onChange={handleFileChange}
        data-testid="file-input"
      />

      {/* Top bar */}
      <div className="flex-shrink-0 h-16 flex items-center justify-between px-4 z-10 bg-gradient-to-b from-black/80 to-transparent absolute top-0 inset-x-0">
        <Button variant="ghost" size="icon" className="rounded-full bg-black/40 text-white hover:bg-black/60"
          onClick={() => setLocation('/')} data-testid="button-close-scanner">
          <X size={22} />
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" className="rounded-full bg-black/40 text-white hover:bg-black/60"
            onClick={() => setAutoDetect(!autoDetect)} data-testid="button-auto-detect">
            {autoDetect ? <Zap size={18} className="text-primary" /> : <ZapOff size={18} />}
          </Button>
          <Button variant="ghost" size="icon" className="rounded-full bg-black/40 text-white hover:bg-black/60"
            onClick={() => setShowControls(!showControls)} data-testid="button-settings">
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
            <p className="text-xs opacity-50">Camera permission is required, or upload a file instead.</p>
            <Button variant="outline" className="text-white border-white/40" onClick={() => fileInputRef.current?.click()}>
              <Upload size={16} className="mr-2" />Upload File
            </Button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay playsInline muted
              className="w-full h-full object-cover"
              data-testid="camera-feed"
            />
            {/* Edge detection overlay */}
            <canvas
              ref={overlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-auto touch-none"
              onMouseDown={onOverlayMouseDown}
              onTouchStart={onOverlayTouchStart}
              data-testid="edge-overlay"
            />
            {/* Document guide corners (when no detection) */}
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
            {/* Drag overlay */}
            <AnimatePresence>
              {isDragging && (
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

        {/* Controls panel (slideup) */}
        <AnimatePresence>
          {showControls && (
            <motion.div
              initial={{ y: 200, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 200, opacity: 0 }}
              className="absolute bottom-0 left-0 right-0 bg-black/90 backdrop-blur-lg p-4 rounded-t-2xl border-t border-white/10 z-30"
            >
              <div className="space-y-4">
                <div>
                  <p className="text-white/50 text-xs mb-2">Document Type</p>
                  <div className="flex flex-wrap gap-2">
                    {DOC_TYPES.map(t => (
                      <button key={t.id} onClick={() => setDocType(t.id)}
                        data-testid={`doctype-${t.id}`}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${docType === t.id ? 'bg-primary border-primary text-white' : 'border-white/20 text-white/60 hover:border-white/40'}`}>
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
                        data-testid={`quality-${q.id}`}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-all ${quality === q.id ? 'bg-primary/80 border-primary text-white' : 'border-white/20 text-white/60 hover:border-white/40'}`}>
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
      <div className="flex-shrink-0 h-28 bg-black flex items-center justify-between px-6 pb-safe">
        {/* Gallery / upload */}
        <div className="flex flex-col gap-2">
          <Button variant="ghost" size="icon" className="rounded-xl bg-white/10 text-white w-12 h-12"
            onClick={() => fileInputRef.current?.click()} data-testid="button-upload">
            <ImageIcon size={22} />
          </Button>
          <Button variant="ghost" size="icon" className="rounded-xl bg-white/10 text-white w-12 h-12"
            onClick={() => { toast({ title: 'Paste', description: 'Use Ctrl+V to paste from clipboard.' }); }}
            data-testid="button-paste">
            <ClipboardPaste size={20} />
          </Button>
        </div>

        {/* Shutter */}
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={handleCapture}
          disabled={isCapturing || !!cameraError}
          data-testid="button-capture"
          className="w-20 h-20 rounded-full border-4 border-white/40 p-1.5 flex items-center justify-center disabled:opacity-50 scan-pulse"
        >
          <div className="w-full h-full rounded-full bg-gradient-to-br from-[var(--neon-purple)] to-[var(--neon-cyan)] shadow-[var(--neon-glow-purple)]" />
        </motion.button>

        {/* Controls toggle */}
        <Button variant="ghost" size="icon" className="rounded-xl bg-white/10 text-white w-12 h-12"
          onClick={() => setShowControls(!showControls)} data-testid="button-controls-toggle">
          {showControls ? <ChevronDown size={22} /> : <ChevronUp size={22} />}
        </Button>
      </div>
    </div>
  );
}
