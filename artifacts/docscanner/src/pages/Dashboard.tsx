import { Link } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { FAB } from "@/components/common/FAB";
import { useScanContext } from "@/contexts/ScanContext";
import { format } from "date-fns";
import { Camera, Upload, Clipboard, Image as ImageIcon, Star, FileText, Search } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Input } from "@/components/ui/input";

export default function Dashboard() {
  const { scans, toggleFavorite } = useScanContext();

  const recentScans = scans.slice(0, 6);
  const favoriteScans = scans.filter(s => s.isFavorite).slice(0, 4);

  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
        
        {/* Header */}
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Good morning</h1>
          <p className="text-muted-foreground">{format(new Date(), "EEEE, MMMM do")}</p>
        </header>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
          <Input 
            placeholder="Search documents, tags, or OCR text..." 
            className="w-full pl-10 h-12 bg-[var(--glass-bg)] border-[var(--glass-border)] backdrop-blur-md rounded-xl"
          />
        </div>

        {/* Quick Actions */}
        <section>
          <h2 className="text-lg font-medium mb-4">Quick Actions</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Link href="/scan">
              <GlassCard hoverEffect className="p-4 flex flex-col items-center justify-center gap-3 cursor-pointer h-32 group">
                <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors shadow-[var(--neon-glow-purple)]">
                  <Camera size={24} />
                </div>
                <span className="font-medium text-sm">Camera Scan</span>
              </GlassCard>
            </Link>
            <GlassCard hoverEffect className="p-4 flex flex-col items-center justify-center gap-3 cursor-pointer h-32">
              <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground">
                <Upload size={24} />
              </div>
              <span className="font-medium text-sm">Upload File</span>
            </GlassCard>
            <GlassCard hoverEffect className="p-4 flex flex-col items-center justify-center gap-3 cursor-pointer h-32">
              <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground">
                <Clipboard size={24} />
              </div>
              <span className="font-medium text-sm">Paste</span>
            </GlassCard>
            <GlassCard hoverEffect className="p-4 flex flex-col items-center justify-center gap-3 cursor-pointer h-32">
              <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground">
                <ImageIcon size={24} />
              </div>
              <span className="font-medium text-sm">Gallery</span>
            </GlassCard>
          </div>
        </section>

        {/* Recent Scans */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-medium">Recent Scans</h2>
            <Link href="/folders" className="text-primary text-sm hover:underline">View all</Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {recentScans.map(scan => (
              <GlassCard key={scan.id} hoverEffect className="overflow-hidden group">
                <Link href={`/scan/${scan.id}`}>
                  <div className="aspect-[3/4] w-full relative bg-black/20">
                    <img src={scan.thumbnail} alt={scan.name} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-white text-sm font-medium bg-black/50 px-3 py-1 rounded-full backdrop-blur-md">View Document</span>
                    </div>
                  </div>
                </Link>
                <div className="p-3">
                  <div className="flex justify-between items-start">
                    <div className="truncate pr-2">
                      <h3 className="font-medium text-sm truncate" title={scan.name}>{scan.name}</h3>
                      <p className="text-xs text-muted-foreground">{format(scan.createdAt, "MMM d, yyyy")}</p>
                    </div>
                    <button 
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(scan.id!); }}
                      className={`p-1 -mr-1 -mt-1 rounded-full hover:bg-white/10 ${scan.isFavorite ? 'text-yellow-500' : 'text-muted-foreground'}`}
                    >
                      <Star size={16} fill={scan.isFavorite ? "currentColor" : "none"} />
                    </button>
                  </div>
                  <div className="flex gap-2 mt-2">
                    <span className="text-[10px] bg-secondary px-2 py-0.5 rounded-sm">{scan.documentType}</span>
                    <span className="text-[10px] bg-secondary px-2 py-0.5 rounded-sm">{scan.pages.length} page{scan.pages.length !== 1 ? 's' : ''}</span>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        </section>

      </div>
      <FAB />
    </AppLayout>
  );
}
