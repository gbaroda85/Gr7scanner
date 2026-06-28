import { useState } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { saveSettings } from '@/lib/db';
import { Camera, FileText, Download, Search, ChevronRight, Check } from 'lucide-react';

const SLIDES = [
  {
    icon: Camera,
    title: 'Scan Anything',
    body: 'Use your camera to capture documents, receipts, IDs, or anything else. Edge detection automatically finds document corners.',
    color: 'from-violet-600 to-purple-600',
  },
  {
    icon: FileText,
    title: 'Extract Text',
    body: 'Tesseract OCR reads text from your scans in English, Hindi, Gujarati, and 8 more languages — entirely offline.',
    color: 'from-cyan-500 to-blue-600',
  },
  {
    icon: Search,
    title: 'Search Everything',
    body: 'Full-text search across all your scans. Find that invoice or note instantly by searching for any word it contains.',
    color: 'from-emerald-500 to-teal-600',
  },
  {
    icon: Download,
    title: 'Export Anywhere',
    body: 'Export as PDF, JPG, PNG, WEBP, TIFF, plain text, or ZIP. All processing happens in your browser — your data stays private.',
    color: 'from-orange-500 to-rose-600',
  },
];

export default function Onboarding() {
  const [, setLocation] = useLocation();
  const [idx, setIdx] = useState(0);

  const next = async () => {
    if (idx < SLIDES.length - 1) {
      setIdx(idx + 1);
    } else {
      await saveSettings({ onboardingCompleted: true });
      setLocation('/');
    }
  };

  const skip = async () => {
    await saveSettings({ onboardingCompleted: true });
    setLocation('/');
  };

  const slide = SLIDES[idx];

  return (
    <div className="fixed inset-0 bg-background flex flex-col items-center justify-center p-6 overflow-hidden">
      {/* Background glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 rounded-full bg-accent/10 blur-3xl" />
      </div>

      {/* Skip button */}
      {idx < SLIDES.length - 1 && (
        <button
          onClick={skip}
          className="absolute top-6 right-6 text-sm text-muted-foreground hover:text-foreground transition-colors"
          data-testid="button-skip"
        >
          Skip
        </button>
      )}

      <div className="relative z-10 max-w-sm w-full flex flex-col items-center text-center">
        {/* Icon */}
        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.2, opacity: 0 }}
            transition={{ duration: 0.35, type: 'spring', stiffness: 200 }}
            className={`w-28 h-28 rounded-3xl bg-gradient-to-br ${slide.color} flex items-center justify-center mb-8 shadow-2xl`}
          >
            <slide.icon size={52} className="text-white" strokeWidth={1.5} />
          </motion.div>
        </AnimatePresence>

        {/* Text */}
        <AnimatePresence mode="wait">
          <motion.div
            key={idx + '-text'}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="space-y-3"
          >
            <h1 className="text-3xl font-bold tracking-tight">{slide.title}</h1>
            <p className="text-muted-foreground leading-relaxed">{slide.body}</p>
          </motion.div>
        </AnimatePresence>

        {/* Dots */}
        <div className="flex gap-2 mt-10 mb-8">
          {SLIDES.map((_, i) => (
            <button key={i} onClick={() => setIdx(i)}
              className={`rounded-full transition-all ${i === idx ? 'w-6 h-2 bg-primary' : 'w-2 h-2 bg-muted-foreground/30 hover:bg-muted-foreground/50'}`}
              data-testid={`dot-${i}`}
            />
          ))}
        </div>

        {/* CTA */}
        <Button
          size="lg"
          onClick={next}
          className="w-full h-14 text-base font-semibold shadow-[var(--neon-glow-purple)]"
          data-testid="button-next"
        >
          {idx === SLIDES.length - 1 ? (
            <><Check size={18} className="mr-2" />Get Started</>
          ) : (
            <>Next<ChevronRight size={18} className="ml-2" /></>
          )}
        </Button>
      </div>
    </div>
  );
}
