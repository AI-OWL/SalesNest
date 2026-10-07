'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/authFetch';
import { getMyGamification } from '@/features/gamification/api';
import { floorInitials, floorProfileLine } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { useAuthStore } from '@/store/authStore';

function accountLabel(role: string | null | undefined): string {
  if (role === 'admin') return 'Admin';
  if (role === 'owner') return 'Owner';
  return 'Sales rep';
}

export function FlockAccount() {
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const role = useAuthStore((state) => state.role);
  const fetchProfile = useAuthStore((state) => state.fetchProfile);
  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const xp = useQuery({
    queryKey: ['flock', 'account-xp', user?.id],
    queryFn: getMyGamification,
    enabled: Boolean(user?.id),
  });

  useEffect(() => {
    const stored =
      profile?.onboarding_data && typeof profile.onboarding_data === 'object' && !Array.isArray(profile.onboarding_data)
        ? (profile.onboarding_data as Record<string, unknown>)
        : {};
    const fromProfile = typeof profile?.full_name === 'string' ? profile.full_name.trim() : '';
    const fromAuth = typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
    setName(fromProfile || fromAuth);
    setJobTitle(typeof stored.job_title === 'string' ? stored.job_title : '');
  }, [profile, user]);

  const email = user?.email || (typeof profile?.email === 'string' ? profile.email : '');
  const avatar = typeof user?.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : '';
  const account = accountLabel(role);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Add your name first.');
      return;
    }
    const stored =
      profile?.onboarding_data && typeof profile.onboarding_data === 'object' && !Array.isArray(profile.onboarding_data)
        ? (profile.onboarding_data as Record<string, unknown>)
        : {};
    const difficulty = profile?.default_difficulty;
    setSaving(true);
    setError(null);
    setNotice(null);
    const { error: saveError } = await api.patch('/api/auth/me/profile', {
      full_name: name.trim(),
      job_title: jobTitle.trim(),
      phone: typeof stored.phone === 'string' ? stored.phone : '',
      timezone: typeof stored.timezone === 'string' ? stored.timezone : '',
      language: typeof stored.language === 'string' ? stored.language : 'en',
      default_difficulty:
        difficulty === 'beginner' || difficulty === 'intermediate' || difficulty === 'advanced'
          ? difficulty
          : 'intermediate',
    });
    setSaving(false);
    if (saveError) {
      setError(saveError);
      return;
    }
    await fetchProfile();
    setNotice(flockCopy.profileSaved);
  }

  return (
    <section className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 sm:p-6">
      <div className="flex items-center gap-4">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element -- avatar from the auth provider
          <img src={avatar} alt="" className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-sky-600 text-lg font-semibold text-white">
            {floorInitials(name || email)}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-[color:var(--t1)]">{flockCopy.profileHeading}</h2>
          <p className="mt-1 text-sm text-[color:var(--t2)]">{floorProfileLine(jobTitle || account, xp.data?.xp_total ?? 0)}</p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[color:var(--t2)]">{flockCopy.profileLede}</p>
      <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
        <label className="flex flex-col gap-1.5 text-sm text-[color:var(--t2)]">
          {flockCopy.profileName}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="rounded-xl border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2.5 text-base text-[color:var(--t1)]"
            autoComplete="name"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-[color:var(--t2)]">
          {flockCopy.profileRole}
          <input
            value={jobTitle}
            onChange={(event) => setJobTitle(event.target.value)}
            placeholder={account}
            className="rounded-xl border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2.5 text-base text-[color:var(--t1)]"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-[color:var(--t2)]">
          {flockCopy.profileAccount}
          <input
            value={account}
            readOnly
            className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2.5 text-base text-[color:var(--t2)]"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-[color:var(--t2)]">
          {flockCopy.profileEmail}
          <input
            value={email}
            readOnly
            className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2.5 text-base text-[color:var(--t2)]"
          />
        </label>
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[color:var(--blue)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? flockCopy.profileSaving : flockCopy.profileSave}
          </button>
          {notice ? <p className="text-sm text-[color:var(--t1)]">{notice}</p> : null}
          {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
        </div>
      </form>
    </section>
  );
}
