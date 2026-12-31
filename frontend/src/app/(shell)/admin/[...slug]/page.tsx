import { notFound, redirect } from 'next/navigation';
import { AdminView } from '@/features/admin-portal/AdminView';
import { findNav } from '@/features/admin-portal/nav';
import { RENAMED } from '@/features/admin-portal/routes';

export default function AdminPage({ params, searchParams }: { params: { slug: string[] }; searchParams: Record<string, string | string[]> }) {
  const path = params.slug.join('/');
  const moved = RENAMED[path];
  if (moved) {
    const [to, fixed] = moved.split('?');
    const q = new URLSearchParams(fixed);
    for (const [k, v] of Object.entries(searchParams)) for (const one of [v].flat()) q.append(k, one);
    redirect(q.size ? `${to}?${q}` : to);
  }
  if (!findNav(`/admin/${path}`)?.link) notFound();
  return <AdminView key={path} path={path} />;
}
