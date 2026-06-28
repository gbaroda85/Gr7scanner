import React, { useEffect, useRef, useState } from 'react';
import { useCamera } from '@/hooks/useCamera';
import { Camera, X, Image as ImageIcon, Zap, Settings2 } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { useScanContext } from '@/contexts/ScanContext';
import { generateThumbnail } from '@/lib/imageProcessor';

export default function Scanner() {
  const { stream, startCamera, stopCamera } = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [_, setLocation] = useLocation();
  const { addScan } = useScanContext();
  const [isCapturing, setIsCapturing] = useState(false);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const captureImage = async () => {
    if (!videoRef.current || isCapturing) return;
    setIsCapturing(true);

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      const imageDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      
      const thumb = await generateThumbnail(imageDataUrl);
      
      const id = await addScan({
        name: `Scan_${new Date().getTime()}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        tags: [],
        isFavorite: false,
        isPinned: false,
        isArchived: false,
        isDeleted: false,
        documentType: 'document',
        ocrCompleted: false,
        quality: 'high',
        thumbnail: thumb,
        pages: [{
          id: crypto.randomUUID(),
          imageData: imageDataUrl,
          originalImageData: imageDataUrl,
          width: canvas.width,
          height: canvas.height,
          edits: {
            brightness: 100, contrast: 100, saturation: 100, shadows: 0, highlights: 0,
            temperature: 0, tint: 0, gamma: 1, exposure: 0, sharpen: 0, blur: 0, denoise: 0, vignette: 0,
            filterMode: 'document', rotation: 0, flipH: false, flipV: false
          },
          order: 0
        }]
      });
      
      setLocation(`/edit/${id}`);
    }
    setIsCapturing(false);
  };

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Top Bar */}
      <div className="h-16 flex items-center justify-between px-4 z-10 bg-gradient-to-b from-black/80 to-transparent">
        <Link href="/">
          <button className="p-2 rounded-full bg-black/40 text-white backdrop-blur-md">
            <X size={24} />
          </button>
        </Link>
        <div className="flex gap-2">
          <button className="p-2 rounded-full bg-black/40 text-white backdrop-blur-md">
            <Zap size={20} />
          </button>
          <button className="p-2 rounded-full bg-black/40 text-white backdrop-blur-md">
            <Settings2 size={20} />
          </button>
        </div>
      </div>

      {/* Viewfinder */}
      <div className="flex-1 relative overflow-hidden bg-black flex items-center justify-center">
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          className="w-full h-full object-cover"
        />
        
        {/* Simple Document Guide Overlay */}
        <div className="absolute inset-4 border-2 border-white/30 rounded-xl pointer-events-none flex flex-col justify-between p-4">
          <div className="flex justify-between">
            <div className="w-8 h-8 border-t-4 border-l-4 border-primary rounded-tl-lg" />
            <div className="w-8 h-8 border-t-4 border-r-4 border-primary rounded-tr-lg" />
          </div>
          <div className="flex justify-center">
             <motion.div 
              animate={{ opacity: [0.3, 0.8, 0.3] }} 
              transition={{ repeat: Infinity, duration: 2 }}
              className="px-4 py-1 rounded-full bg-black/50 backdrop-blur text-white/80 text-xs tracking-wider uppercase"
             >
               Position document in frame
             </motion.div>
          </div>
          <div className="flex justify-between">
            <div className="w-8 h-8 border-b-4 border-l-4 border-primary rounded-bl-lg" />
            <div className="w-8 h-8 border-b-4 border-r-4 border-primary rounded-br-lg" />
          </div>
        </div>

        {/* Flash effect on capture */}
        <AnimatePresence>
          {isCapturing && (
            <motion.div 
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
              className="absolute inset-0 bg-white z-20 pointer-events-none"
            />
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Bar */}
      <div className="h-32 bg-black flex items-center justify-between px-8 z-10 pb-safe">
        <button className="p-3 rounded-full bg-white/10 text-white">
          <ImageIcon size={24} />
        </button>

        <motion.button 
          whileTap={{ scale: 0.9 }}
          onClick={captureImage}
          disabled={isCapturing}
          className="w-20 h-20 rounded-full border-4 border-white/50 p-1 relative flex items-center justify-center"
        >
          <div className="w-full h-full bg-white rounded-full flex items-center justify-center">
            <div className="w-14 h-14 bg-gradient-to-br from-[var(--neon-purple)] to-[var(--neon-cyan)] rounded-full shadow-[var(--neon-glow-purple)]" />
          </div>
        </motion.button>

        <div className="w-12" /> {/* Spacer to balance gallery button */}
      </div>
    </div>
  );
}
