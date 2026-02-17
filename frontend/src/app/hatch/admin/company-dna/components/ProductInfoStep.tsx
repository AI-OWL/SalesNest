'use client';

import { useState, useCallback } from 'react';
import { Upload, FileText, X, Loader2, CheckCircle2 } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { extractDocument } from '@/features/hatch-admin/api/companyAnalyzer';

interface ProductInfoStepProps {
  productDescription: string;
  valueProposition: string;
  documentText: string;
  onProductDescriptionChange: (value: string) => void;
  onValuePropositionChange: (value: string) => void;
  onDocumentTextChange: (value: string) => void;
}

export function ProductInfoStep({
  productDescription,
  valueProposition,
  documentText,
  onProductDescriptionChange,
  onValuePropositionChange,
  onDocumentTextChange,
}: ProductInfoStepProps) {
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = useCallback(
    async (file: File) => {
      setUploading(true);
      setUploadError(null);

      const result = await extractDocument(file);

      if (result.error) {
        setUploadError(result.error);
        setUploading(false);
        return;
      }

      if (result.data) {
        onDocumentTextChange(result.data.text);
        setUploadedFileName(file.name);
      }
      setUploading(false);
    },
    [onDocumentTextChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const clearDocument = () => {
    onDocumentTextChange('');
    setUploadedFileName(null);
    setUploadError(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="product_description">What do you sell?</Label>
        <textarea
          id="product_description"
          value={productDescription}
          onChange={(e) => onProductDescriptionChange(e.target.value)}
          placeholder="Describe your product or service..."
          rows={4}
          className="flex min-h-[100px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="value_proposition">Core Value Proposition</Label>
        <textarea
          id="value_proposition"
          value={valueProposition}
          onChange={(e) => onValuePropositionChange(e.target.value)}
          placeholder="What makes your offering unique? Why do customers choose you?"
          rows={3}
          className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      {/* File Upload Zone */}
      <div className="space-y-2">
        <Label>Upload a document (optional)</Label>
        <p className="text-xs text-muted-foreground mb-2">
          PDF, TXT, or MD with product info, pitch decks, or one-pagers.
        </p>

        {documentText && uploadedFileName ? (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 p-3">
            <CheckCircle2 className="h-5 w-5 text-success flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{uploadedFileName}</p>
              <p className="text-xs text-muted-foreground">
                {documentText.length.toLocaleString()} characters extracted
              </p>
            </div>
            <button
              onClick={clearDocument}
              className="p-1 rounded hover:bg-muted transition-colors"
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`relative flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors cursor-pointer ${
              dragOver
                ? 'border-primary bg-primary/5'
                : 'border-border hover:border-muted-foreground/50'
            }`}
          >
            <input
              type="file"
              accept=".pdf,.txt,.md,.csv"
              onChange={handleFileSelect}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            {uploading ? (
              <>
                <Loader2 className="h-8 w-8 text-muted-foreground animate-spin mb-2" />
                <p className="text-sm text-muted-foreground">Extracting text...</p>
              </>
            ) : (
              <>
                <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">
                  Drop a file here or click to browse
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  PDF, TXT, MD, CSV up to 10MB
                </p>
              </>
            )}
          </div>
        )}

        {uploadError && (
          <p className="text-sm text-destructive">{uploadError}</p>
        )}
      </div>
    </div>
  );
}
