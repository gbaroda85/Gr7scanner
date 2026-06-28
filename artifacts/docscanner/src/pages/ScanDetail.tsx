import React, { useEffect, useState } from 'react';
import { useRoute, Link, useLocation } from 'wouter';
import { AppLayout } from '@/components/layout/AppLayout';
import { db, Scan } from '@/lib/db';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Edit2, Share2, Trash2, Download, Copy, FileText, FileImage, FolderInput } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { exportAsPDF, exportAsJPG, exportAsText } from '@/lib/exportService';
import { extractText } from '@/lib/ocrService';
import { useToast } from '@/hooks/use-toast';

export default function ScanDetail() {
  const [match, params] = useRoute('/scan/:id');
  const id = params?.id ? parseInt(params.id, 10) : null;
  const [scan, setScan] = useState<Scan | null>(null);
  const [isOCRing, setIsOCRing] = useState(false);
  const { toast } = useToast();
  const [_, setLocation] = useLocation();

  useEffect(() => {
    if (id) {
      db.scans.get(id).then(s => {
        if (s) setScan(s);
      });
    }
  }, [id]);

  const handleExportPDF = async () => {
    if (scan) {
      try {
        await exportAsPDF(scan);
        toast({ title: "Export successful", description: "PDF downloaded" });
      } catch (err) {
        toast({ title: "Export failed", description: "Failed to generate PDF", variant: "destructive" });
      }
    }
  };

  const handleExportJPG = async () => {
    if (scan) {
      try {
        await exportAsJPG(scan);
        toast({ title: "Export successful", description: "Images downloaded" });
      } catch (err) {
        toast({ title: "Export failed", description: "Failed to generate images", variant: "destructive" });
      }
    }
  };

  const runOCR = async () => {
    if (scan && scan.pages.length > 0) {
      setIsOCRing(true);
      try {
        const result = await extractText(scan.pages[0].imageData);
        await db.scans.update(scan.id!, { ocrText: result.text, ocrCompleted: true });
        setScan({ ...scan, ocrText: result.text, ocrCompleted: true });
        toast({ title: "Text Extracted", description: "OCR completed successfully" });
      } catch (err) {
        toast({ title: "OCR Failed", description: "Could not extract text", variant: "destructive" });
      } finally {
        setIsOCRing(false);
      }
    }
  };

  const copyText = () => {
    if (scan?.ocrText) {
      navigator.clipboard.writeText(scan.ocrText);
      toast({ title: "Copied", description: "Text copied to clipboard" });
    }
  };

  const handleDelete = async () => {
    if (scan?.id) {
      await db.scans.update(scan.id, { isDeleted: true });
      toast({ title: "Deleted", description: "Document moved to trash" });
      setLocation("/");
    }
  };

  if (!scan) return <AppLayout><div className="p-8">Loading...</div></AppLayout>;

  return (
    <AppLayout>
      <div className="flex flex-col h-full">
        {/* Header */}
        <header className="h-16 border-b border-border bg-card flex items-center justify-between px-4 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="ghost" size="icon"><ArrowLeft size={20} /></Button>
            </Link>
            <div>
              <h1 className="font-medium text-sm md:text-base">{scan.name}</h1>
              <p className="text-xs text-muted-foreground">{format(scan.createdAt, "MMM d, yyyy • h:mm a")}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link href={`/edit/${scan.id}`}>
              <Button variant="outline" size="sm" className="hidden md:flex"><Edit2 size={16} className="mr-2" /> Edit</Button>
            </Link>
            <Button variant="ghost" size="icon" onClick={handleDelete}><Trash2 size={20} className="text-destructive" /></Button>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Main View */}
          <div className="flex-1 bg-black/5 flex items-center justify-center p-4 md:p-8 overflow-y-auto">
            <div className="max-w-2xl w-full">
              <img 
                src={scan.pages[0].imageData} 
                alt={scan.name} 
                className="w-full h-auto rounded-lg shadow-xl object-contain border border-border bg-card" 
              />
            </div>
          </div>

          {/* Details Panel */}
          <div className="w-full md:w-80 lg:w-96 border-t md:border-t-0 md:border-l border-border bg-card flex flex-col h-[50vh] md:h-auto overflow-hidden">
            <Tabs defaultValue="actions" className="w-full flex-1 flex flex-col">
              <TabsList className="w-full rounded-none border-b border-border bg-transparent justify-start px-4 h-12">
                <TabsTrigger value="actions" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none">Actions</TabsTrigger>
                <TabsTrigger value="ocr" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none">Text</TabsTrigger>
                <TabsTrigger value="details" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none">Info</TabsTrigger>
              </TabsList>
              
              <div className="flex-1 overflow-y-auto p-4">
                <TabsContent value="actions" className="m-0 space-y-6">
                  <div>
                    <h3 className="text-sm font-medium mb-3 text-muted-foreground uppercase tracking-wider">Export</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <Button variant="outline" className="justify-start" onClick={handleExportPDF}>
                        <FileText size={16} className="mr-2" /> as PDF
                      </Button>
                      <Button variant="outline" className="justify-start" onClick={handleExportJPG}>
                        <FileImage size={16} className="mr-2" /> as JPG
                      </Button>
                    </div>
                  </div>
                  
                  <div>
                    <h3 className="text-sm font-medium mb-3 text-muted-foreground uppercase tracking-wider">Organize</h3>
                    <div className="space-y-2">
                      <Button variant="outline" className="w-full justify-start">
                        <FolderInput size={16} className="mr-2" /> Move to Folder
                      </Button>
                      <Button variant="outline" className="w-full justify-start">
                        <Share2 size={16} className="mr-2" /> Share Link
                      </Button>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="ocr" className="m-0 h-full flex flex-col">
                  {!scan.ocrCompleted ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                      <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-2">
                        <FileText size={32} />
                      </div>
                      <p className="text-sm text-muted-foreground max-w-[200px]">Extract text from this document to make it searchable and copyable.</p>
                      <Button onClick={runOCR} disabled={isOCRing}>
                        {isOCRing ? "Extracting..." : "Extract Text"}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col h-full">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-medium bg-primary/20 text-primary px-2 py-1 rounded">English</span>
                        <Button variant="ghost" size="sm" onClick={copyText}><Copy size={14} className="mr-1" /> Copy</Button>
                      </div>
                      <textarea 
                        className="flex-1 w-full bg-[var(--glass-bg)] border border-[var(--glass-border)] rounded-md p-3 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                        defaultValue={scan.ocrText}
                      />
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="details" className="m-0 space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">Document Type</span>
                    <p className="text-sm font-medium capitalize">{scan.documentType}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">Created</span>
                    <p className="text-sm font-medium">{format(scan.createdAt, "MMMM d, yyyy 'at' h:mm a")}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">Pages</span>
                    <p className="text-sm font-medium">{scan.pages.length}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">Quality</span>
                    <p className="text-sm font-medium capitalize">{scan.quality}</p>
                  </div>
                </TabsContent>
              </div>
            </Tabs>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
