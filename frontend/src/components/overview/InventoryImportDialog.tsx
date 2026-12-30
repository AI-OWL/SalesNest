'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileUp, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { plural } from '@/components/workspace/AdminOverviewKpis';
import { cn } from '@/lib/utils';
import { EDGE, InlineError, LINK_BTN, PRIMARY_BTN, QUIET_BTN } from './huddleUi';
import { INVENTORY_TEMPLATE, parseInventoryCsv } from './inventoryCsv';
import { HUDDLE_KEY, huddleApi } from './morningHuddleApi';

const TEMPLATE_HREF = `data:text/csv;charset=utf-8,${encodeURIComponent(INVENTORY_TEMPLATE)}`;

export function InventoryImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<{ name: string; units: ReturnType<typeof parseInventoryCsv>['units']; errors: string[] } | null>(null);

  const mutation = useMutation({
    mutationFn: huddleApi.importInventory,
    onSuccess: async ({ imported }) => {
      await queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
      onImported(`Imported ${plural(imported, 'vehicle')}`);
      close(false);
    },
  });

  function close(next: boolean) {
    if (!next) {
      setFile(null);
      mutation.reset();
    }
    onOpenChange(next);
  }

  async function pick(f: File | undefined) {
    if (!f) return;
    mutation.reset();
    const result =
      f.size > 2_000_000 ? { units: [], errors: ['Choose a CSV under 2 MB.'] } : parseInventoryCsv(await f.text());
    setFile({ name: f.name, ...result });
  }

  const ready = Boolean(file?.units.length && !file.errors.length);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import inventory</DialogTitle>
          <DialogDescription>
            Upload a CSV of your vehicles. The ones on the lot longest show up in your huddle. Re-importing updates
            vehicles with the same VIN.
          </DialogDescription>
        </DialogHeader>

        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void pick(e.dataTransfer.files[0]);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-dashed px-4 py-6 text-center transition-colors focus-within:ring-2 focus-within:ring-[color:var(--blue)] hover:border-[color:var(--blue)] hover:bg-[color:var(--s3)]',
            'border-[color:color-mix(in_oklab,var(--t1)_20%,transparent)]',
          )}
        >
          <FileUp className="size-5 text-[color:var(--blue)]" aria-hidden />
          <span className="max-w-full truncate text-sn-sm font-medium text-[color:var(--t1)]">
            {file ? file.name : 'Choose a CSV file or drop it here'}
          </span>
          <span className="text-sn-xs text-[color:var(--t2)]">
            {ready && file ? `${plural(file.units.length, 'vehicle')} ready to import` : 'Needs vin, year, make, model, and days_on_lot'}
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>

        {file?.errors.length ? (
          <InlineError
            message={file.errors.slice(0, 3).join(' · ') + (file.errors.length > 3 ? ` · ${file.errors.length - 3} more` : '')}
          />
        ) : null}
        {mutation.error ? <InlineError message={mutation.error.message} /> : null}

        <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t pt-4', EDGE)}>
          <a href={TEMPLATE_HREF} download="inventory-template.csv" className={LINK_BTN}>
            <Download className="size-3.5" aria-hidden />
            Download template
          </a>
          <div className="flex gap-2">
            <button type="button" className={QUIET_BTN} onClick={() => close(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={PRIMARY_BTN}
              disabled={!ready || mutation.isPending}
              onClick={() => file && mutation.mutate(file.units)}
            >
              {mutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Import
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
