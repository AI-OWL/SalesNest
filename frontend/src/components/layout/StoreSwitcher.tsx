'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Loader2, Plus, Store } from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DIALOG_BTN,
  DIALOG_SHELL,
  DIALOG_TITLE,
  EDGE,
  FOCUS_RING,
  InlineError,
  PRIMARY_BTN,
  QUIET_BTN,
} from '@/components/overview/huddleUi';
import { unwrap } from '@/features/call-review/api';
import { api } from '@/lib/api/authFetch';
import { LIBRARY_CHAT_DRAFT_KEY } from '@/lib/library/libraryChatCreateDraft';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

type StoreList = {
  stores: { id: string; name: string; location: string | null; is_home: boolean }[];
  active_id: string;
  can_add: boolean;
  max_stores: number;
};

const BASE = '/api/v1/admin/stores';
const SWITCH_KEY = 'sn-store-switched';
const STORE_SCOPED = /^(sn-hatch-research-v1|sn_company_dna_resume_strip_dismissed_at|last_sync_|last_deals_)/;
/** Pages that show the same thing for any store. Anything deeper may point at one store's record. */
const KEEP_PATH = /^\/(workspace|team|companydna|analytics|library|training|training\/history|home\/call-insights|home\/deal-risk|settings|settings\/integrations|billing|admin(\/[a-z-]+){1,2})\/?$/;

function reloadIntoStore(path: string) {
  try {
    sessionStorage.clear();
    for (const key of Object.keys(localStorage)) {
      if (STORE_SCOPED.test(key) || key === LIBRARY_CHAT_DRAFT_KEY) localStorage.removeItem(key);
    }
    localStorage.setItem(SWITCH_KEY, String(Date.now()));
  } catch {
    /* storage blocked */
  }
  // A full load drops every in-memory cache that still holds the previous store.
  window.location.assign(path);
}

export function useAdminStores(enabled: boolean) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: ['admin-stores', userId],
    queryFn: () => unwrap(api.get<StoreList>(BASE)),
    enabled: Boolean(userId && enabled),
    staleTime: 300_000,
    retry: 1,
  });
}

const MENU_ITEM =
  'gap-2.5 rounded-lg px-2.5 py-2 text-[color:var(--t1)] data-[selected=true]:bg-[color:var(--s3)] data-[selected=true]:text-[color:var(--t1)]';

/** Store labels always start with an uppercase letter, even when the saved name does not. */
export function displayStoreName(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : trimmed;
}

function AddStoreDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.post<StoreList>(BASE, {
          name: displayStoreName(name),
          city: city.trim() || null,
          region: region.trim() || null,
        }),
      ),
    onSuccess: () => reloadIntoStore('/workspace'),
  });
  const busy = create.isPending || create.isSuccess;
  const valid = name.trim().length >= 2;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && !busy) create.mutate();
  };
  const field = (label: string, value: string, set: (v: string) => void, placeholder: string, required = false) => (
    <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-[color:var(--t1)]">
      <span>
        {label}
        {required ? null : <span className="font-normal text-[color:var(--t2)]"> (optional)</span>}
      </span>
      <Input
        value={value}
        onChange={(e) => {
          set(e.target.value);
          if (create.isError) create.reset();
        }}
        placeholder={placeholder}
        maxLength={120}
        required={required}
        autoFocus={required}
        disabled={busy}
        className="h-10 font-normal"
      />
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className={cn(DIALOG_SHELL, 'sm:max-w-md')}>
        <form onSubmit={submit} className="flex flex-col">
          <div className="px-6 pb-4 pt-6 pr-12">
            <DialogTitle className={DIALOG_TITLE}>Add a store</DialogTitle>
            <DialogDescription className="mt-1.5 text-[13px] text-[color:var(--t2)]">
              Each store has its own team, Company DNA, calls, and billing. You can switch between stores at any time.
            </DialogDescription>
          </div>
          <div className="flex flex-col gap-4 px-6 pb-6">
            {field('Store name', name, setName, 'e.g. Summit Toyota North', true)}
            <div className="grid grid-cols-2 gap-3">
              {field('City', city, setCity, 'e.g. Austin')}
              {field('State', region, setRegion, 'e.g. TX')}
            </div>
            {create.error ? <InlineError message={create.error.message} /> : null}
          </div>
          <div className={cn('flex justify-end gap-2 border-t px-6 py-4', EDGE)}>
            <button type="button" className={cn(QUIET_BTN, DIALOG_BTN)} disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <button type="submit" className={cn(PRIMARY_BTN, DIALOG_BTN)} disabled={!valid || busy}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {busy ? 'Adding store' : 'Add store'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StoreSwitcher({ collapsed }: { collapsed: boolean }) {
  const { data, isLoading } = useAdminStores(true);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const pick = useMutation({
    mutationFn: (id: string) => unwrap(api.put<StoreList>(`${BASE}/active`, { store_id: id })),
    onSuccess: () => {
      const path = window.location.pathname;
      reloadIntoStore(KEEP_PATH.test(path) ? path : '/workspace');
    },
  });

  // The selection is shared by every tab, so tabs left open follow along.
  useEffect(() => {
    const follow = (e: StorageEvent) => {
      if (e.key !== SWITCH_KEY) return;
      const path = window.location.pathname;
      window.location.assign(KEEP_PATH.test(path) ? path : '/workspace');
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, []);

  const needle = query.trim().toLowerCase();
  const visibleStores = useMemo(() => {
    const stores = data?.stores ?? [];
    if (!needle) return stores;
    return stores.filter((s) => {
      const hay = [displayStoreName(s.name), s.name, s.location, s.is_home ? 'Main store' : '']
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [data?.stores, needle]);

  const shell = cn('shrink-0 px-[7px] pt-2', collapsed && 'flex justify-center');
  if (isLoading) {
    return (
      <div className={shell} aria-hidden>
        <div className={cn('sn-sk rounded-[10px]', collapsed ? 'size-10' : 'h-[50px] w-full')} />
      </div>
    );
  }
  const active = data?.stores.find((s) => s.id === data.active_id);
  if (!data || !active) return null;

  const busy = pick.isPending || pick.isSuccess;
  const count = data.stores.length;
  const activeLabel = displayStoreName(active.name);
  const sub = busy ? 'Switching store' : active.location || (count > 1 ? `${count} stores` : '1 store');
  const Chevron = busy ? Loader2 : ChevronsUpDown;

  return (
    <div className={cn(shell, 'flex flex-col gap-2')}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
          if (!next) setQuery('');
        }}
        modal={false}
      >
        <PopoverTrigger asChild disabled={busy}>
          <button
            type="button"
            aria-label={`Store: ${activeLabel}. Switch or add a store`}
            title={collapsed ? activeLabel : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-[10px] border bg-[color:var(--s2)] text-left transition-colors hover:bg-[color:var(--s3)] data-[state=open]:bg-[color:var(--s3)]',
              collapsed ? 'size-10 justify-center self-center' : 'w-full px-2.5 py-2',
              EDGE,
              FOCUS_RING,
            )}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--bt)] text-[color:var(--blue)]">
              {collapsed && busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Store className="size-4" aria-hidden />}
            </span>
            {collapsed ? null : (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold leading-tight text-[color:var(--t1)]">{activeLabel}</span>
                  <span className="mt-0.5 block truncate text-[11px] leading-tight text-[color:var(--t2)]">{sub}</span>
                </span>
                <Chevron className={cn('size-4 shrink-0 text-[color:var(--t2)]', busy && 'animate-spin')} aria-hidden />
              </>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          side={collapsed ? 'right' : 'bottom'}
          align="start"
          sideOffset={6}
          className="z-[70] w-60 gap-0 rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 text-[color:var(--t1)] shadow-md ring-0"
        >
          <Command
            shouldFilter={false}
            className="bg-transparent"
            label="Search stores"
          >
            <p className="px-2.5 pb-1 pt-0.5 text-[11px] font-medium text-[color:var(--t2)]">Your stores</p>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Search stores"
              aria-label="Search stores"
              className="h-9 text-[13px] placeholder:text-[color:var(--t3)]"
            />
            <CommandList className="max-h-60">
              <CommandEmpty className="px-2.5 py-4 text-center text-[12px] text-[color:var(--t2)]">
                No stores match that search.
              </CommandEmpty>
              <CommandGroup className="p-0">
                {visibleStores.map((s) => {
                  const label = displayStoreName(s.name);
                  return (
                    <CommandItem
                      key={s.id}
                      value={s.id}
                      className={MENU_ITEM}
                      onSelect={() => {
                        setOpen(false);
                        setQuery('');
                        if (s.id !== active.id) pick.mutate(s.id);
                      }}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{label}</span>
                        {s.location || s.is_home ? (
                          <span className="block truncate text-[11px] text-[color:var(--t2)]">
                            {[s.is_home ? 'Main store' : null, s.location].filter(Boolean).join(' · ')}
                          </span>
                        ) : null}
                      </span>
                      {s.id === active.id ? <Check className="text-[color:var(--blue)]" aria-label="Current store" /> : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
          <div className="my-1 h-px bg-[color:var(--line2)]" />
          {data.can_add ? (
            <button
              type="button"
              className={cn(
                MENU_ITEM,
                'flex w-full items-center text-[13px] font-medium hover:bg-[color:var(--s3)]',
                FOCUS_RING,
              )}
              onClick={() => {
                setOpen(false);
                setQuery('');
                setAdding(true);
              }}
            >
              <Plus className="size-4 text-[color:var(--blue)]" aria-hidden />
              Add new store
            </button>
          ) : (
            <p className="px-2.5 py-2 text-[12px] text-[color:var(--t2)]">You have reached the limit of {data.max_stores} stores.</p>
          )}
        </PopoverContent>
      </Popover>
      {pick.error && !collapsed ? <InlineError message={pick.error.message} onDismiss={() => pick.reset()} /> : null}
      <AddStoreDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}
