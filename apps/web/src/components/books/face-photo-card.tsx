'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { FACE_PHOTO_MAX_BYTES } from '@masaqy/contracts';
import { Button } from '@masaqy/ui';
import type { Dictionary } from '@/lib/i18n';

type FaceT = Dictionary['parent']['face'];
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** The parent adds, replaces or deletes the photo used to draw the child into coloring books. */
export function FacePhotoCard({
  t,
  childId,
  name,
  hasFace,
  updatedAt,
}: {
  t: FaceT;
  childId: string;
  name: string;
  hasFace: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [version, setVersion] = useState(updatedAt ?? '');

  async function upload(e: FormEvent) {
    e.preventDefault();
    const file = input.current?.files?.[0];
    if (!file || !TYPES.includes(file.type) || file.size > FACE_PHOTO_MAX_BYTES) {
      setMessage({ ok: false, text: t.error });
      return;
    }
    setBusy(true);
    setMessage(null);
    const form = new FormData();
    form.set('file', file);
    const res = await fetch(`/api/parent/faces/${childId}`, { method: 'PUT', body: form }).catch(
      () => null,
    );
    setBusy(false);
    if (res?.ok) {
      const body = (await res.json()) as { updatedAt: string };
      setVersion(body.updatedAt);
      setMessage({ ok: true, text: t.saved });
      if (input.current) input.current.value = '';
      router.refresh();
    } else setMessage({ ok: false, text: t.error });
  }

  async function remove() {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/parent/faces/${childId}`, { method: 'DELETE' }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setMessage({ ok: true, text: t.removed });
      router.refresh();
    } else setMessage({ ok: false, text: t.error });
  }

  return (
    <section
      aria-labelledby="face-title"
      className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-line"
    >
      <h2 id="face-title" className="text-xl font-bold text-plum-700">
        {t.title}
      </h2>
      <p className="max-w-[70ch] text-ink-soft">{t.lead.replace('{name}', name)}</p>
      <p className="flex max-w-[70ch] gap-2 rounded-2xl bg-blue-100/50 p-3 text-sm text-ink-soft">
        <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-blue-700" />
        {t.privacy}
      </p>
      <div className="flex flex-wrap items-start gap-5">
        <div className="grid size-32 shrink-0 place-items-center overflow-hidden rounded-2xl bg-plum-50 ring-1 ring-line">
          {hasFace ? (
            <img
              src={`/api/parent/faces/${childId}/image?v=${encodeURIComponent(version)}`}
              alt={t.alt.replace('{name}', name)}
              className="size-full object-cover"
            />
          ) : (
            <UserRound aria-label={t.none} className="size-12 text-plum-300" />
          )}
        </div>
        <form onSubmit={upload} className="min-w-0 flex-1 space-y-3">
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t.choose}</span>
            <input
              ref={input}
              type="file"
              name="file"
              accept={TYPES.join(',')}
              required
              className="block w-full text-sm file:me-3 file:rounded-xl file:border-0 file:bg-plum-50 file:px-4 file:py-2 file:font-semibold file:text-plum-700"
            />
          </label>
          <p className="text-sm text-ink-muted">{t.tips}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              <Camera aria-hidden="true" />
              {busy ? t.uploading : hasFace ? t.replace : t.upload}
            </Button>
            {hasFace ? (
              <Button type="button" intent="ghost" disabled={busy} onClick={remove}>
                <Trash2 aria-hidden="true" />
                {t.remove}
              </Button>
            ) : null}
          </div>
          {message ? (
            <p
              role={message.ok ? 'status' : 'alert'}
              className={message.ok ? 'font-semibold text-success' : 'text-danger'}
            >
              {message.text}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
