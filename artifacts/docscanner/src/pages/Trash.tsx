import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useScanContext } from '@/contexts/ScanContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { Trash2, RotateCcw, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';

export default function Trash() {
  const { restoreScan, permanentlyDeleteScan, emptyTrash } = useScanContext();
  const { toast } = useToast();
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const trashedScans = useLiveQuery(
    () => db.scans.filter(s => !!s.isDeleted).reverse().sortBy('deletedAt'),
    []
  ) ?? [];

  const toggleSelect = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleRestore = async (id: number, name: string) => {
    await restoreScan(id);
    toast({ title: 'Restored', description: `"${name}" moved back to your library.` });
  };

  const handleDelete = async (id: number, name: string) => {
    await permanentlyDeleteScan(id);
    toast({ title: 'Permanently deleted', description: name });
  };

  const handleEmptyTrash = async () => {
    await emptyTrash();
    setConfirmEmpty(false);
    toast({ title: 'Trash emptied', description: 'All items permanently deleted.' });
  };

  const handleBatchRestore = async () => {
    for (const id of selected) await restoreScan(id);
    toast({ title: `Restored ${selected.size} items` });
    setSelected(new Set());
  };

  const handleBatchDelete = async () => {
    for (const id of selected) await permanentlyDeleteScan(id);
    toast({ title: `Permanently deleted ${selected.size} items` });
    setSelected(new Set());
  };

  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-4xl mx-auto pb-24 md:pb-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Trash2 size={20} className="text-muted-foreground" />Trash
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">{trashedScans.length} item{trashedScans.length !== 1 ? 's' : ''}</p>
          </div>
          {trashedScans.length > 0 && (
            <Button variant="destructive" size="sm" onClick={() => setConfirmEmpty(true)} data-testid="button-empty-trash">
              <Trash2 size={14} className="mr-2" />Empty Trash
            </Button>
          )}
        </div>

        {/* Batch actions */}
        {selected.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 p-3 rounded-xl bg-primary/10 border border-primary/20"
          >
            <span className="text-sm font-medium flex-1">{selected.size} selected</span>
            <Button size="sm" variant="outline" onClick={handleBatchRestore} data-testid="button-batch-restore">
              <RotateCcw size={14} className="mr-1" />Restore
            </Button>
            <Button size="sm" variant="destructive" onClick={handleBatchDelete} data-testid="button-batch-delete">
              <Trash2 size={14} className="mr-1" />Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Cancel</Button>
          </motion.div>
        )}

        {/* Notice */}
        {trashedScans.length > 0 && (
          <GlassCard className="flex items-start gap-2 p-3 border-yellow-500/20 bg-yellow-500/5">
            <AlertTriangle size={14} className="text-yellow-500 mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground">
              Items in Trash are stored locally. Clearing your browser data will permanently remove them.
              Tap to select multiple items.
            </p>
          </GlassCard>
        )}

        {/* Empty state */}
        {trashedScans.length === 0 ? (
          <GlassCard className="py-20 flex flex-col items-center gap-3 text-center">
            <Trash2 size={44} className="text-muted-foreground/30" />
            <p className="font-medium">Trash is empty</p>
            <p className="text-sm text-muted-foreground">Deleted scans will appear here.</p>
          </GlassCard>
        ) : (
          <motion.div className="space-y-2" initial="hidden" animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}>
            {trashedScans.map(scan => {
              const isSelected = scan.id !== undefined && selected.has(scan.id);
              return (
                <motion.div key={scan.id}
                  variants={{ hidden: { opacity: 0, x: -12 }, show: { opacity: 1, x: 0 } }}>
                  <GlassCard
                    className={`flex items-center gap-3 p-3 cursor-pointer transition-all ${isSelected ? 'border-primary/50 bg-primary/5' : 'hover:border-primary/30'}`}
                    onClick={() => scan.id && toggleSelect(scan.id)}
                    data-testid={`trash-item-${scan.id}`}
                  >
                    {/* Checkbox */}
                    <div className={`w-4 h-4 rounded border-2 flex-shrink-0 flex items-center justify-center transition-all ${isSelected ? 'bg-primary border-primary' : 'border-muted-foreground/40'}`}>
                      {isSelected && <div className="w-2 h-2 rounded-sm bg-white" />}
                    </div>

                    {/* Thumbnail */}
                    <img src={scan.thumbnail} alt={scan.name}
                      className="w-10 h-14 object-cover rounded border border-border flex-shrink-0 opacity-70" />

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate opacity-70">{scan.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Deleted {scan.deletedAt ? format(scan.deletedAt, 'MMM d, yyyy') : 'recently'}
                      </p>
                      <div className="flex gap-1 mt-1">
                        <Badge variant="secondary" className="text-[9px] px-1.5 py-0 capitalize">{scan.documentType}</Badge>
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0">{scan.pages.length}p</Badge>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                      <Button size="sm" variant="outline" className="h-7 text-[11px] px-2"
                        onClick={() => scan.id && handleRestore(scan.id, scan.name)}
                        data-testid={`btn-restore-${scan.id}`}>
                        <RotateCcw size={11} className="mr-1" />Restore
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 text-[11px] px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => scan.id && handleDelete(scan.id, scan.name)}
                        data-testid={`btn-perm-delete-${scan.id}`}>
                        <Trash2 size={11} className="mr-1" />Delete
                      </Button>
                    </div>
                  </GlassCard>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

      {/* Confirm empty trash */}
      <AlertDialog open={confirmEmpty} onOpenChange={setConfirmEmpty}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all {trashedScans.length} item{trashedScans.length !== 1 ? 's' : ''} in Trash.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleEmptyTrash} className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="confirm-empty-trash">
              Empty Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
