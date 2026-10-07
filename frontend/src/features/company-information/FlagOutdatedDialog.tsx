'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  fetchCompanyFields,
  flagFieldOutdated,
  type CompanyFieldOption,
  type FlagOrigin,
} from '@/lib/api/companyInformation';
import {
  FLAG_CORRECTION_MAX,
  FLAG_REASON_MAX,
  flagFormError,
  flagResultMessage,
} from '@/features/company-information/fieldFlagging';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  origin: FlagOrigin;
  /** Pre-selected field; the person can still change it. */
  defaultFieldKey?: string | null;
  /** Locks the field (admin view flags one specific field). */
  lockField?: boolean;
  scenarioId?: string | null;
  title?: string;
  onFlagged?: (fieldKey: string) => void;
};

const inputClass =
  'w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:outline-none focus:ring-2 focus:ring-[color:var(--blue)]/40 disabled:opacity-60';

/** Flags a Company Information field as outdated. Never edits the value; an admin decides. */
export function FlagOutdatedDialog({
  open,
  onOpenChange,
  origin,
  defaultFieldKey,
  lockField = false,
  scenarioId,
  title = "This doesn't match what I hear in the field",
  onFlagged,
}: Props) {
  const [fields, setFields] = useState<CompanyFieldOption[] | null>(null);
  const [fieldsError, setFieldsError] = useState<string | null>(null);
  const [fieldKey, setFieldKey] = useState('');
  const [reason, setReason] = useState('');
  const [correction, setCorrection] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFieldKey(defaultFieldKey ?? '');
    setReason('');
    setCorrection('');
    setError(null);
    setDone(null);
  }, [open, defaultFieldKey]);

  useEffect(() => {
    if (!open || fields) return;
    let cancelled = false;
    setFieldsError(null);
    void fetchCompanyFields().then(({ data, error: err }) => {
      if (cancelled) return;
      if (err || !data) setFieldsError('Could not load the field list. Close and try again.');
      else setFields(data.fields);
    });
    return () => {
      cancelled = true;
    };
  }, [open, fields]);

  const fieldLabel = fields?.find((f) => f.field_key === fieldKey)?.field_label;

  const submit = async () => {
    const problem = flagFormError({ fieldKey, reason, correction });
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    const { data, error: err } = await flagFieldOutdated(fieldKey, {
      reason: reason.trim(),
      origin,
      ...(correction.trim() ? { suggested_correction: correction.trim() } : {}),
      ...(scenarioId ? { scenario_id: scenarioId } : {}),
    });
    setSubmitting(false);
    if (err || !data) {
      setError(err || 'Could not send the flag. Try again.');
      return;
    }
    setDone(flagResultMessage(data));
    onFlagged?.(fieldKey);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="z-[601] sm:max-w-md" overlayClassName="z-[600]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Nothing changes until an admin reviews it. They will confirm the current answer or update it.
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <p className="text-sn-sm text-[color:var(--t1)]" role="status">
            {done}
          </p>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="flag-field" className="text-sn-xs font-semibold text-[color:var(--t2)]">
                Which answer looks wrong?
              </label>
              {lockField && fieldKey ? (
                <p id="flag-field" className="text-sn-sm font-medium text-[color:var(--t1)]">
                  {fieldLabel ?? fieldKey}
                </p>
              ) : fieldsError ? (
                <p className="text-sn-xs text-[hsl(var(--destructive))]" role="alert">
                  {fieldsError}
                </p>
              ) : !fields ? (
                <p className="flex items-center gap-2 text-sn-xs text-[color:var(--t3)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Loading fields…
                </p>
              ) : (
                <select
                  id="flag-field"
                  value={fieldKey}
                  disabled={submitting}
                  onChange={(e) => setFieldKey(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Choose a field</option>
                  {fields.map((f) => (
                    <option key={f.field_key} value={f.field_key}>
                      {f.field_label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="flag-reason" className="text-sn-xs font-semibold text-[color:var(--t2)]">
                What are you hearing instead?
              </label>
              <textarea
                id="flag-reason"
                rows={3}
                value={reason}
                maxLength={FLAG_REASON_MAX}
                disabled={submitting}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Buyers keep asking about annual contracts, not monthly"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="flag-correction" className="text-sn-xs font-semibold text-[color:var(--t2)]">
                Suggested correction (optional)
              </label>
              <textarea
                id="flag-correction"
                rows={2}
                value={correction}
                maxLength={FLAG_CORRECTION_MAX}
                disabled={submitting}
                onChange={(e) => setCorrection(e.target.value)}
                className={inputClass}
              />
            </div>

            {error ? (
              <p className="text-sn-xs text-[hsl(var(--destructive))]" role="alert">
                {error}
              </p>
            ) : null}
          </form>
        )}

        <DialogFooter>
          {done ? (
            <Button type="button" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          ) : (
            <>
              <Button type="button" variant="ghost" disabled={submitting} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={submitting || !reason.trim() || !fieldKey} onClick={() => void submit()}>
                {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                Send to admins
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
