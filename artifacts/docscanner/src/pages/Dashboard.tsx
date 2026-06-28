import { useState, useRef, useCallback, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { AppLayout } from '@/components/layout/AppLayout';
import { useScanContext } from '@/contexts/ScanContext';
import { format } from 'date-fns';
import {
  Camera, Upload, Clipboard, Image as ImageIcon, Star, FileText,
  Search, Folder, Trash2, Archive, HardDrive, MoreVertical,
  Pin, Edit2, FolderInput, Copy,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/hooks/use-toast';
import { generateThumbnail } from '@/lib/imageProcessor';
import { DEFAULT_EDITS, ScanPage } from '@/lib/db';
import { getStorageStats } from '@/lib/db';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

export default function Dashboard() {
  const { scans, toggleFavorite, togglePin, deleteScan, duplicateScan, toggleArchive, addScan } = useScanContext();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [stats, setStats] = useState({ scanCount: 0, totalBytes: 0, favoriteCount: 0, folderCount: 0, ocrCount: 0 });

  useEffect(() => {
    getStorageStats().then(setStats);
  }, [scans]);

  const recentScans = scans.filter(s => !s.isArchived).slice(0, 8);
  const favoriteScans = scans.filter(s => s.isFavorite && !s.isArchived).slice(0, 4);
  const pinnedScans = scans.filter(s => s.isPinned && !s.isArchived);

  const addScanRef = useRef(addScan);
  addScanRef.current = addScan;

  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Unsupported', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }
    const url = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = e => res(e.target!.result as string);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    const thumb = await generateThumbnail(url, 300);
    const page: ScanPage = {
      id: crypto.randomUUID(),
      imageData: url,
      originalImageData: url,
      width: 800, height: 600,
      edits: { ...DEFAULT_EDITS },
      order: 0,
    };
    const scanId = await addScanRef.current({
      name: file.name.replace(/\.[^.]+$/, '') || `Upload_${Date.now()}`,
      createdAt: new Date(), updatedAt: new Date(),
      tags: [], isFavorite: false, isPinned: false,
      isArchived: false, isDeleted: false,
      documentType: 'document', ocrCompleted: false,
      quality: 'high', thumbnail: thumb, pages: [page],
    });
    setLocation(`/edit/${scanId}`);
  }, [setLocation, toast]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const f of files) await processFile(f);
    e.target.value = '';
  };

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

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    for (const f of files) await processFile(f);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) setLocation(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    else setLocation('/search');
  };

  const handleDelete = async (id: number, name: string) => {
    await deleteScan(id);
    toast({ title: 'Moved to Trash', description: name });
  };

  const handleDuplicate = async (id: number) => {
    await duplicateScan(id);
    toast({ title: 'Duplicated', description: 'Copy created.' });
  };

  return (
    <AppLayout>
      <input
        ref={fileInputRef} type="file" accept="image/*" multiple className="sr-only"
        onChange={handleFileChange} data-testid="dashboard-file-input"
      />

      <div
        className={`min-h-full transition-all ${isDragging ? 'ring-4 ring-primary ring-inset' : ''}`}
        onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8 pb-24 md:pb-8">

          {/* Header */}
          <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{getGreeting()}</h1>
            <p className="text-muted-foreground text-sm">{format(new Date(), "EEEE, MMMM do, yyyy")}</p>
          </motion.header>

          {/* Search */}
          <form onSubmit={handleSearchSubmit}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search documents, tags, or OCR text…"
                className="pl-10 h-11 rounded-xl bg-card border-border"
                data-testid="dashboard-search"
              />
            </div>
          </form>

          {/* Stats */}
          <motion.div variants={containerVariants} initial="hidden" animate="show"
            className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { icon: FileText, label: 'Total Scans', value: stats.scanCount, color: 'text-primary' },
              { icon: HardDrive, label: 'Storage Used', value: formatBytes(stats.totalBytes), color: 'text-accent' },
              { icon: Star, label: 'Favorites', value: stats.favoriteCount, color: 'text-yellow-500' },
              { icon: Search, label: 'OCR Complete', value: stats.ocrCount, color: 'text-green-500' },
            ].map(stat => (
              <motion.div key={stat.label} variants={itemVariants}>
                <GlassCard className="p-4 space-y-2">
                  <div className={`${stat.color}`}>
                    <stat.icon size={18} />
                  </div>
                  <p className="text-xl font-bold">{stat.value}</p>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                </GlassCard>
              </motion.div>
            ))}
          </motion.div>

          {/* Quick Actions */}
          <section>
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Quick Actions</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { href: '/scan', icon: Camera, label: 'Camera Scan', neon: true },
                { onClick: () => fileInputRef.current?.click(), icon: Upload, label: 'Upload File' },
                { onClick: () => { toast({ title: 'Paste', description: 'Use Ctrl+V / Cmd+V to paste an image.' }); }, icon: Clipboard, label: 'Paste Image' },
                { onClick: () => fileInputRef.current?.click(), icon: ImageIcon, label: 'From Gallery' },
              ].map(action => {
                const El = action.href ? 'a' : 'button';
                return (
                  <GlassCard key={action.label} hoverEffect className="p-4 cursor-pointer h-28 group" asChild>
                    <El
                      {...(action.href ? { href: action.href } : { onClick: action.onClick })}
                      className="flex flex-col items-center justify-center gap-3 w-full h-full"
                      data-testid={`quick-action-${action.label.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={!action.href ? action.onClick : undefined}
                    >
                      <div className={`h-12 w-12 rounded-full flex items-center justify-center transition-all
                        ${action.neon
                          ? 'bg-primary text-primary-foreground shadow-[var(--neon-glow-purple)] group-hover:scale-110'
                          : 'bg-secondary text-secondary-foreground group-hover:bg-primary/20 group-hover:text-primary'}`}>
                        <action.icon size={22} />
                      </div>
                      <span className="text-sm font-medium">{action.label}</span>
                    </El>
                  </GlassCard>
                );
              })}
            </div>
          </section>

          {/* Drag-drop hint */}
          <AnimatePresence>
            {isDragging && (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
                className="fixed inset-0 z-50 bg-primary/10 border-4 border-primary border-dashed flex items-center justify-center pointer-events-none"
              >
                <div className="text-center">
                  <Upload size={48} className="mx-auto text-primary mb-3" />
                  <p className="text-xl font-semibold text-primary">Drop images to scan</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pinned */}
          {pinnedScans.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                <Pin size={14} /> Pinned
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {pinnedScans.map(scan => <ScanCard key={scan.id} scan={scan} onDelete={handleDelete} onDuplicate={handleDuplicate} onToggleFavorite={toggleFavorite} onTogglePin={togglePin} onToggleArchive={toggleArchive} />)}
              </div>
            </section>
          )}

          {/* Favorites */}
          {favoriteScans.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Star size={14} className="text-yellow-500" /> Favorites
                </h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {favoriteScans.map(scan => <ScanCard key={scan.id} scan={scan} onDelete={handleDelete} onDuplicate={handleDuplicate} onToggleFavorite={toggleFavorite} onTogglePin={togglePin} onToggleArchive={toggleArchive} />)}
              </div>
            </section>
          )}

          {/* Recent Scans */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Recent Scans</h2>
              <Link href="/search" className="text-primary text-xs hover:underline">View all</Link>
            </div>
            {recentScans.length === 0 ? (
              <GlassCard className="py-16 flex flex-col items-center gap-3 text-center">
                <FileText size={40} className="text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">No scans yet. Use Camera Scan or Upload File to get started.</p>
                <Button size="sm" onClick={() => setLocation('/scan')}>
                  <Camera size={14} className="mr-2" />Start Scanning
                </Button>
              </GlassCard>
            ) : (
              <motion.div variants={containerVariants} initial="hidden" animate="show"
                className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {recentScans.map(scan => (
                  <motion.div key={scan.id} variants={itemVariants}>
                    <ScanCard scan={scan} onDelete={handleDelete} onDuplicate={handleDuplicate} onToggleFavorite={toggleFavorite} onTogglePin={togglePin} onToggleArchive={toggleArchive} />
                  </motion.div>
                ))}
              </motion.div>
            )}
          </section>
        </div>
      </div>
    </AppLayout>
  );
}

// ─── ScanCard Component ──────────────────────────────────────────────────────

interface ScanCardProps {
  scan: { id?: number; name: string; thumbnail: string; createdAt: Date; documentType: string; pages: unknown[]; isFavorite: boolean; isPinned: boolean; tags: string[] };
  onDelete: (id: number, name: string) => void;
  onDuplicate: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onTogglePin: (id: number) => void;
  onToggleArchive: (id: number) => void;
}

function ScanCard({ scan, onDelete, onDuplicate, onToggleFavorite, onTogglePin, onToggleArchive }: ScanCardProps) {
  const [, setLocation] = useLocation();
  if (!scan.id) return null;
  const id = scan.id;

  return (
    <GlassCard className="overflow-hidden group" data-testid={`scan-card-${id}`}>
      <div className="relative aspect-[3/4] bg-muted cursor-pointer" onClick={() => setLocation(`/scan/${id}`)}>
        <img src={scan.thumbnail} alt={scan.name} className="w-full h-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <span className="text-white text-xs font-medium bg-black/60 px-2 py-1 rounded-full">Open</span>
        </div>
        {scan.isPinned && (
          <div className="absolute top-1.5 left-1.5">
            <Pin size={12} className="text-primary drop-shadow" />
          </div>
        )}
      </div>
      <div className="p-2.5">
        <div className="flex items-start justify-between gap-1">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium truncate" title={scan.name}>{scan.name}</p>
            <p className="text-[10px] text-muted-foreground">{format(scan.createdAt, 'MMM d, yyyy')}</p>
          </div>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <button
              onClick={e => { e.stopPropagation(); onToggleFavorite(id); }}
              data-testid={`btn-favorite-${id}`}
              className={`p-1 rounded hover:bg-white/10 transition-colors ${scan.isFavorite ? 'text-yellow-500' : 'text-muted-foreground hover:text-yellow-500'}`}
            >
              <Star size={13} fill={scan.isFavorite ? 'currentColor' : 'none'} />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="p-1 rounded hover:bg-white/10 text-muted-foreground" data-testid={`btn-menu-${id}`}>
                  <MoreVertical size={13} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem onClick={() => setLocation(`/scan/${id}`)} data-testid={`menu-view-${id}`}>
                  <FileText size={13} className="mr-2" />View
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setLocation(`/edit/${id}`)} data-testid={`menu-edit-${id}`}>
                  <Edit2 size={13} className="mr-2" />Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onDuplicate(id)} data-testid={`menu-duplicate-${id}`}>
                  <Copy size={13} className="mr-2" />Duplicate
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onTogglePin(id)} data-testid={`menu-pin-${id}`}>
                  <Pin size={13} className="mr-2" />{scan.isPinned ? 'Unpin' : 'Pin'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setLocation('/folders')} data-testid={`menu-move-${id}`}>
                  <FolderInput size={13} className="mr-2" />Move to Folder
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onToggleArchive(id)} data-testid={`menu-archive-${id}`}>
                  <Archive size={13} className="mr-2" />Archive
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onDelete(id, scan.name)}
                  className="text-destructive focus:text-destructive"
                  data-testid={`menu-delete-${id}`}
                >
                  <Trash2 size={13} className="mr-2" />Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="flex flex-wrap gap-1 mt-1.5">
          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">{scan.documentType}</Badge>
          <Badge variant="outline" className="text-[9px] px-1.5 py-0">{(scan.pages as unknown[]).length}p</Badge>
        </div>
      </div>
    </GlassCard>
  );
}
