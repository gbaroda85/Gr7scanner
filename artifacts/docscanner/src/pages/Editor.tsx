import React, { useEffect, useState, useRef } from 'react';
import { useRoute, useLocation } from 'wouter';
import { useScanContext } from '@/contexts/ScanContext';
import { db, PageEdits } from '@/lib/db';
import { AppLayout } from '@/components/layout/AppLayout';
import { applyEdits } from '@/lib/imageProcessor';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Save, Undo, Redo, RotateCw, RotateCcw, FlipHorizontal, FlipVertical } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function Editor() {
  const [match, params] = useRoute('/edit/:id');
  const id = params?.id ? parseInt(params.id, 10) : null;
  const { currentScan, setCurrentScan, updateScan } = useScanContext();
  const [_, setLocation] = useLocation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [edits, setEdits] = useState<PageEdits | null>(null);
  const [originalImage, setOriginalImage] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      db.scans.get(id).then(scan => {
        if (scan) {
          setCurrentScan(scan);
          if (scan.pages.length > 0) {
            setEdits(scan.pages[0].edits);
            setOriginalImage(scan.pages[0].originalImageData);
          }
        }
      });
    }
  }, [id, setCurrentScan]);

  useEffect(() => {
    if (canvasRef.current && originalImage && edits) {
      applyEdits(canvasRef.current, originalImage, edits);
    }
  }, [edits, originalImage]);

  const handleSave = async () => {
    if (currentScan && edits && id) {
      const updatedPages = [...currentScan.pages];
      updatedPages[0].edits = edits;
      // In a real app we'd also update the imageData by reading from canvas
      if (canvasRef.current) {
        updatedPages[0].imageData = canvasRef.current.toDataURL('image/jpeg', 0.9);
      }
      await updateScan(id, { pages: updatedPages });
      setLocation(`/scan/${id}`);
    }
  };

  const updateEdit = (key: keyof PageEdits, value: any) => {
    if (edits) {
      setEdits({ ...edits, [key]: value });
    }
  };

  if (!currentScan || !edits) return <div className="p-8 text-center">Loading editor...</div>;

  return (
    <div className="fixed inset-0 bg-background flex flex-col md:flex-row z-50">
      {/* Top Bar (Mobile) / Left Sidebar (Desktop) */}
      <div className="h-16 md:h-full md:w-80 border-b md:border-r border-border bg-card flex flex-row md:flex-col items-center md:items-stretch justify-between md:justify-start px-4 md:p-0">
        <div className="flex items-center gap-4 md:p-4 md:border-b border-border">
          <Button variant="ghost" size="icon" onClick={() => setLocation(`/scan/${id}`)}>
            <ArrowLeft size={20} />
          </Button>
          <span className="font-medium truncate flex-1">{currentScan.name}</span>
          <Button className="md:hidden" size="sm" onClick={handleSave}>Save</Button>
        </div>

        <div className="hidden md:flex flex-1 overflow-y-auto p-4 flex-col gap-6">
          <Tabs defaultValue="adjust" className="w-full">
            <TabsList className="w-full grid grid-cols-3">
              <TabsTrigger value="adjust">Adjust</TabsTrigger>
              <TabsTrigger value="filter">Filter</TabsTrigger>
              <TabsTrigger value="crop">Transform</TabsTrigger>
            </TabsList>
            
            <TabsContent value="adjust" className="space-y-6 mt-4">
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span>Brightness</span>
                  <span className="text-muted-foreground">{edits.brightness}%</span>
                </div>
                <Slider 
                  value={[edits.brightness]} 
                  min={0} max={200} step={1}
                  onValueChange={(val) => updateEdit('brightness', val[0])}
                />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span>Contrast</span>
                  <span className="text-muted-foreground">{edits.contrast}%</span>
                </div>
                <Slider 
                  value={[edits.contrast]} 
                  min={0} max={200} step={1}
                  onValueChange={(val) => updateEdit('contrast', val[0])}
                />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span>Saturation</span>
                  <span className="text-muted-foreground">{edits.saturation}%</span>
                </div>
                <Slider 
                  value={[edits.saturation]} 
                  min={0} max={200} step={1}
                  onValueChange={(val) => updateEdit('saturation', val[0])}
                />
              </div>
            </TabsContent>

            <TabsContent value="filter" className="space-y-2 mt-4">
              {['original', 'document', 'grayscale', 'bw', 'sepia'].map((f) => (
                <Button 
                  key={f}
                  variant={edits.filterMode === f ? "default" : "outline"}
                  className="w-full justify-start capitalize"
                  onClick={() => updateEdit('filterMode', f)}
                >
                  {f}
                </Button>
              ))}
            </TabsContent>

            <TabsContent value="crop" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => updateEdit('rotation', (edits.rotation - 90) % 360)}>
                  <RotateCcw size={16} className="mr-2" /> Left
                </Button>
                <Button variant="outline" onClick={() => updateEdit('rotation', (edits.rotation + 90) % 360)}>
                  <RotateCw size={16} className="mr-2" /> Right
                </Button>
                <Button variant="outline" onClick={() => updateEdit('flipH', !edits.flipH)}>
                  <FlipHorizontal size={16} className="mr-2" /> Flip H
                </Button>
                <Button variant="outline" onClick={() => updateEdit('flipV', !edits.flipV)}>
                  <FlipVertical size={16} className="mr-2" /> Flip V
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <div className="hidden md:block p-4 border-t border-border">
          <Button className="w-full" onClick={handleSave}>
            <Save size={16} className="mr-2" /> Save Changes
          </Button>
        </div>
      </div>

      {/* Main Canvas Area */}
      <div className="flex-1 bg-black/5 relative overflow-hidden flex items-center justify-center p-4">
        <div className="absolute top-4 right-4 flex gap-2 z-10">
          <Button variant="secondary" size="icon" className="rounded-full shadow-md"><Undo size={16} /></Button>
          <Button variant="secondary" size="icon" className="rounded-full shadow-md"><Redo size={16} /></Button>
        </div>
        <div className="w-full h-full max-w-4xl max-h-full flex items-center justify-center relative shadow-2xl bg-card rounded-lg overflow-hidden border border-border">
          <canvas 
            ref={canvasRef} 
            className="max-w-full max-h-full object-contain"
          />
        </div>
      </div>

      {/* Mobile Tools */}
      <div className="md:hidden h-20 border-t border-border bg-card flex items-center justify-around px-2">
        <Button variant="ghost" className="flex flex-col items-center gap-1 h-auto py-2 px-4" onClick={() => updateEdit('filterMode', 'grayscale')}>
          <div className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs">F</div>
          <span className="text-[10px]">Filter</span>
        </Button>
        <Button variant="ghost" className="flex flex-col items-center gap-1 h-auto py-2 px-4" onClick={() => updateEdit('rotation', (edits.rotation + 90) % 360)}>
          <RotateCw size={20} />
          <span className="text-[10px]">Rotate</span>
        </Button>
      </div>
    </div>
  );
}
