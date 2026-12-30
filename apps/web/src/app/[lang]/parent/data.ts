import 'server-only';
import { notFound } from 'next/navigation';
import { asParent } from '@/lib/session';
import type { ChildData } from './forms';

export async function getChildren(): Promise<ChildData[]> {
  const res = await asParent<ChildData[]>('/children');
  if (!res.ok) throw new Error(`children: ${res.status}`);
  return res.data;
}

/** Another parent's child, or a bad id, is simply "not found". */
export async function getChild(id: string): Promise<ChildData> {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const res = await asParent<ChildData>(`/children/${id}`);
  if (!res.ok) notFound();
  return res.data;
}

export async function getConsents(id: string) {
  const res = await asParent<{
    current: Record<string, boolean>;
    history: { type: string; granted: boolean; createdAt: string }[];
  }>(`/children/${id}/consents`);
  if (!res.ok) notFound();
  return res.data;
}
