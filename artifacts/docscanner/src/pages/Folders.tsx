import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useScanContext } from '@/contexts/ScanContext';
import { db, Folder } from '@/lib/db';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { useLocation } from 'wouter';
import { FolderPlus, Folder as FolderIcon, MoreVertical, Edit2, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';

const FOLDER_COLORS = [
  '#8b5cf6','#3b82f6','#06b6d4','#10b981',
  '#f59e0b','#ef4444','#ec4899','#64748b',
];

export default function Folders() {
  const { scans } = useScanContext();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Folder | null>(null);
  const [formName, setFormName] = useState('');
  const [formColor, setFormColor] = useState(FOLDER_COLORS[0]);

  const loadFolders = async () => {
    const all = await db.folders.orderBy('name').toArray();
    setFolders(all);
  };

  useEffect(() => { loadFolders(); }, []);

  const getScanCount = (folderId?: number) =>
    scans.filter(s => s.folderId === folderId && !s.isArchived).length;

  const handleCreate = async () => {
    if (!formName.trim()) return;
    await db.folders.add({
      name: formName.trim(), createdAt: new Date(), updatedAt: new Date(),
      color: formColor, icon: 'Folder',
    } as Folder);
    toast({ title: 'Folder created', description: formName.trim() });
    setFormName(''); setFormColor(FOLDER_COLORS[0]);
    setShowCreate(false);
    loadFolders();
  };

  const handleEdit = async () => {
    if (!editing?.id || !formName.trim()) return;
    await db.folders.update(editing.id, { name: formName.trim(), color: formColor, updatedAt: new Date() });
    toast({ title: 'Folder updated' });
    setEditing(null); setFormName(''); setFormColor(FOLDER_COLORS[0]);
    loadFolders();
  };

  const handleDelete = async (folder: Folder) => {
    if (!folder.id) return;
    await db.scans.where('folderId').equals(folder.id).modify({ folderId: undefined });
    await db.folders.delete(folder.id);
    toast({ title: 'Folder deleted', description: 'Scans moved to root.' });
    loadFolders();
  };

  const openEdit = (f: Folder) => {
    setEditing(f); setFormName(f.name); setFormColor(f.color);
  };

  const closeDialog = () => {
    setShowCreate(false); setEditing(null); setFormName('');
  };

  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-4xl mx-auto pb-24 md:pb-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Folders</h1>
          <Button onClick={() => setShowCreate(true)} size="sm" data-testid="button-create-folder">
            <FolderPlus size={16} className="mr-2" />New Folder
          </Button>
        </div>

        <GlassCard className="p-4 flex items-center gap-3 cursor-pointer hover:border-primary/40 transition-colors"
          onClick={() => setLocation('/')}>
          <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center">
            <FolderIcon size={20} className="text-muted-foreground" />
          </div>
          <div className="flex-1">
            <p className="font-medium text-sm">All Scans</p>
            <p className="text-xs text-muted-foreground">{getScanCount(undefined)} documents</p>
          </div>
          <Badge variant="secondary">{getScanCount(undefined)}</Badge>
        </GlassCard>

        {folders.length === 0 ? (
          <GlassCard className="py-16 flex flex-col items-center gap-3 text-center">
            <FolderIcon size={40} className="text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No folders yet. Create one to organize your scans.</p>
          </GlassCard>
        ) : (
          <motion.div className="grid grid-cols-1 md:grid-cols-2 gap-3"
            initial="hidden" animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}>
            {folders.map(folder => (
              <motion.div key={folder.id} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
                <GlassCard className="p-4 flex items-center gap-3 group" data-testid={`folder-${folder.id}`}>
                  <div className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: `${folder.color}22`, border: `2px solid ${folder.color}44` }}>
                    <FolderIcon size={20} style={{ color: folder.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{folder.name}</p>
                    <p className="text-xs text-muted-foreground">{getScanCount(folder.id)} documents</p>
                  </div>
                  <Badge variant="secondary">{getScanCount(folder.id)}</Badge>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-white/10 text-muted-foreground">
                        <MoreVertical size={15} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => openEdit(folder)}>
                        <Edit2 size={13} className="mr-2" />Rename
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(folder)}>
                        <Trash2 size={13} className="mr-2" />Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </GlassCard>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>

      <Dialog open={showCreate || !!editing} onOpenChange={open => { if (!open) closeDialog(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Folder' : 'Create Folder'}</DialogTitle>
            <DialogDescription>Name your folder and pick a color.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Name</label>
              <Input value={formName} onChange={e => setFormName(e.target.value)}
                placeholder="e.g. Work Documents"
                onKeyDown={e => { if (e.key === 'Enter') editing ? handleEdit() : handleCreate(); }}
                autoFocus data-testid="input-folder-name" />
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Color</label>
              <div className="flex gap-2 flex-wrap">
                {FOLDER_COLORS.map(c => (
                  <button key={c} onClick={() => setFormColor(c)} style={{ background: c }}
                    className={`w-8 h-8 rounded-full transition-all ${formColor === c ? 'ring-2 ring-offset-2 ring-primary scale-110' : ''}`} />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={editing ? handleEdit : handleCreate} data-testid="button-save-folder">
              {editing ? 'Save' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
