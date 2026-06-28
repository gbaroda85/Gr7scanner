import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { useScanContext } from '@/contexts/ScanContext';
import { getSettings, saveSettings, getStorageStats, AppSettings } from '@/lib/db';
import { SUPPORTED_LANGUAGES } from '@/lib/ocrService';
import { db } from '@/lib/db';
import { Trash2, HardDrive, RefreshCw, Info, Keyboard } from 'lucide-react';

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b/1024).toFixed(1)} KB`;
  return `${(b/1048576).toFixed(1)} MB`;
}

const SHORTCUTS = [
  ['Ctrl+U', 'Upload file'],
  ['Ctrl+S', 'Save (in editor)'],
  ['Ctrl+Z', 'Undo (in editor)'],
  ['Ctrl+Y / Ctrl+Shift+Z', 'Redo (in editor)'],
  ['Ctrl+V', 'Paste image from clipboard'],
  ['+/-', 'Zoom in/out (in editor)'],
  ['0', 'Reset zoom'],
  ['Escape', 'Cancel / Close'],
];

export default function Settings() {
  const { toast } = useToast();
  const { reloadSettings } = useScanContext();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [stats, setStats] = useState({ scanCount: 0, totalBytes: 0, favoriteCount: 0, folderCount: 0, ocrCount: 0 });
  const [clearingTrash, setClearingTrash] = useState(false);

  useEffect(() => {
    getSettings().then(setSettings);
    getStorageStats().then(setStats);
  }, []);

  const update = async (changes: Partial<AppSettings>) => {
    if (!settings) return;
    const next = { ...settings, ...changes };
    setSettings(next);
    await saveSettings(changes);
    await reloadSettings();
  };

  const handleEmptyTrash = async () => {
    setClearingTrash(true);
    try {
      const trashedIds = await db.scans.filter(s => !!s.isDeleted).primaryKeys();
      await db.scans.bulkDelete(trashedIds as number[]);
      await getStorageStats().then(setStats);
      toast({ title: 'Trash emptied' });
    } finally {
      setClearingTrash(false);
    }
  };

  const STORAGE_MAX = 500 * 1024 * 1024; // 500 MB notional max
  const pct = Math.min(100, (stats.totalBytes / STORAGE_MAX) * 100);

  if (!settings) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-48">
          <div className="w-8 h-8 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24 md:pb-8 space-y-8">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

        {/* Appearance */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Appearance</h2>
          <GlassCard className="p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Theme</p>
              <p className="text-xs text-muted-foreground">Choose your color scheme</p>
            </div>
            <ThemeToggle />
          </GlassCard>
        </section>

        {/* OCR */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Text Recognition (OCR)</h2>
          <GlassCard className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Default Language</p>
                <p className="text-xs text-muted-foreground">Used when running OCR</p>
              </div>
              <Select value={settings.ocrLanguage} onValueChange={v => update({ ocrLanguage: v })}>
                <SelectTrigger className="w-40" data-testid="select-ocr-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_LANGUAGES.map(l => (
                    <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Auto OCR</p>
                <p className="text-xs text-muted-foreground">Extract text automatically after scanning</p>
              </div>
              <Switch checked={settings.autoOCR} onCheckedChange={v => update({ autoOCR: v })} data-testid="switch-auto-ocr" />
            </div>
          </GlassCard>
        </section>

        {/* Export Defaults */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Export Defaults</h2>
          <GlassCard className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Paper Size</p>
              </div>
              <Select value={settings.defaultPaperSize} onValueChange={v => update({ defaultPaperSize: v })}>
                <SelectTrigger className="w-32" data-testid="select-paper-size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['a4','letter','legal','a3','a5'].map(s => (
                    <SelectItem key={s} value={s}>{s.toUpperCase()}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">DPI</p>
                <p className="text-xs text-muted-foreground">Resolution for PDF export</p>
              </div>
              <Select value={String(settings.defaultDPI)} onValueChange={v => update({ defaultDPI: Number(v) })}>
                <SelectTrigger className="w-28" data-testid="select-dpi">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['72','150','200','300','600'].map(d => (
                    <SelectItem key={d} value={d}>{d} DPI</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Orientation</p>
              </div>
              <Select value={settings.defaultOrientation} onValueChange={v => update({ defaultOrientation: v as 'portrait' | 'landscape' })}>
                <SelectTrigger className="w-36" data-testid="select-orientation">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portrait">Portrait</SelectItem>
                  <SelectItem value="landscape">Landscape</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </GlassCard>
        </section>

        {/* Scanning */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Scanning</h2>
          <GlassCard className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Auto Enhance</p>
                <p className="text-xs text-muted-foreground">Automatically optimize images after capture</p>
              </div>
              <Switch checked={settings.autoEnhance} onCheckedChange={v => update({ autoEnhance: v })} data-testid="switch-auto-enhance" />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Compact Mode</p>
                <p className="text-xs text-muted-foreground">Smaller card previews in the grid</p>
              </div>
              <Switch checked={settings.compactMode} onCheckedChange={v => update({ compactMode: v })} data-testid="switch-compact-mode" />
            </div>
          </GlassCard>
        </section>

        {/* Storage */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <HardDrive size={14} />Storage
          </h2>
          <GlassCard className="p-4 space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="font-medium">{formatBytes(stats.totalBytes)} used</span>
                <span className="text-muted-foreground">{stats.scanCount} scans</span>
              </div>
              <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">{stats.favoriteCount} favorites · {stats.folderCount} folders · {stats.ocrCount} with OCR</p>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Empty Trash</p>
                <p className="text-xs text-muted-foreground">Permanently delete trashed scans</p>
              </div>
              <Button variant="destructive" size="sm" onClick={handleEmptyTrash} disabled={clearingTrash} data-testid="button-empty-trash">
                {clearingTrash ? <RefreshCw size={14} className="animate-spin mr-1" /> : <Trash2 size={14} className="mr-1" />}
                Empty
              </Button>
            </div>
          </GlassCard>
        </section>

        {/* Keyboard shortcuts */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Keyboard size={14} />Keyboard Shortcuts
          </h2>
          <GlassCard className="p-4">
            <div className="space-y-2">
              {SHORTCUTS.map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground text-xs font-mono border border-border">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </GlassCard>
        </section>

        {/* About */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Info size={14} />About
          </h2>
          <GlassCard className="p-4 space-y-1">
            <p className="font-semibold gradient-text inline-block">DocScanner Pro</p>
            <p className="text-xs text-muted-foreground">Version 1.0.0 · Runs entirely in your browser</p>
            <p className="text-xs text-muted-foreground">All data stored locally via IndexedDB. Nothing leaves your device.</p>
          </GlassCard>
        </section>
      </div>
    </AppLayout>
  );
}
