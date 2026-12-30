'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { PROJECT_CATEGORIES, PROJECT_MAX_IMAGES, type ProjectImageInfo } from '@masaqy/contracts';
import { Button, Checkbox, cn, Field, Input, Select, Textarea } from '@masaqy/ui';
import { submitProjectAction, type ProjectState } from '@/app/[lang]/kids/learn/actions';
import type { Dictionary } from '@/lib/i18n';

type T = Dictionary['kids']['projects'];

/**
 * A new project: photos go up as soon as they are chosen (metadata such as location is removed
 * by the service), then the whole project is sent for review.
 */
export function ProjectForm(props: { t: T; categories: Dictionary['projectCategories'] }) {
  // each round is a fresh form; "add another" starts the next one
  const [round, setRound] = useState(0);
  return <ProjectFormRound key={round} {...props} onAnother={() => setRound((r) => r + 1)} />;
}

function ProjectFormRound({
  t,
  categories,
  onAnother,
}: {
  t: T;
  categories: Dictionary['projectCategories'];
  onAnother: () => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ProjectState, FormData>(submitProjectAction, {
    status: 'idle',
  });
  const [photos, setPhotos] = useState<ProjectImageInfo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (state.status === 'sent') router.refresh();
  }, [state, router]);

  async function upload(file: File) {
    setUploading(true);
    setUploadError(null);
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await fetch('/api/learn/project-images', { method: 'POST', body });
      const json = (await res.json()) as ProjectImageInfo & { detail?: string };
      if (!res.ok) setUploadError(json.detail ?? t.error);
      else setPhotos((xs) => [...xs, json]);
    } catch {
      setUploadError(t.error);
    } finally {
      setUploading(false);
    }
  }

  if (state.status === 'sent')
    return (
      <div className="space-y-4">
        <p
          role="status"
          className="rounded-2xl bg-success-bg p-4 text-lg font-semibold text-success"
        >
          {t.sent}
        </p>
        <Button type="button" intent="outline" onClick={onAnother}>
          {t.another}
        </Button>
      </div>
    );

  return (
    <form action={action} className="space-y-5">
      {photos.map((p) => (
        <input key={p.id} type="hidden" name="imageIds" value={p.id} />
      ))}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t.titleField} required>
          {(p) => <Input {...p} name="title" minLength={2} maxLength={120} required />}
        </Field>
        <Field label={t.category} required>
          {(p) => (
            <Select {...p} name="category" defaultValue="INVENTIONS" required>
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {categories[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={t.description}>
        {(p) => <Textarea {...p} name="description" rows={4} maxLength={2000} />}
      </Field>

      <div className="space-y-3">
        <p className="font-semibold">{t.photos}</p>
        <p className="text-sm text-ink-soft">{t.photosHint}</p>
        {photos.length ? (
          <ul className="flex flex-wrap gap-3">
            {photos.map((p) => (
              <li key={p.id} className="relative">
                <img
                  src={`/api/learn/project-images/${p.id}`}
                  alt=""
                  className="size-28 rounded-2xl object-cover ring-1 ring-line"
                />
                <button
                  type="button"
                  onClick={() => setPhotos((xs) => xs.filter((x) => x.id !== p.id))}
                  aria-label={t.remove}
                  className="absolute -top-2 -end-2 grid size-9 place-items-center rounded-full bg-white text-danger shadow ring-1 ring-line"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {photos.length < PROJECT_MAX_IMAGES ? (
          <label
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-full bg-lilac-100 px-5 py-3 font-semibold text-plum-700 hover:bg-plum-100',
              uploading && 'opacity-60',
            )}
          >
            <ImagePlus aria-hidden="true" className="size-5" />
            {uploading ? t.uploading : t.addPhoto}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void upload(f);
              }}
            />
          </label>
        ) : null}
        {uploadError ? (
          <p role="alert" className="text-danger">
            {uploadError}
          </p>
        ) : null}
      </div>

      <Checkbox name="showName" label={t.showName} />

      {state.status === 'error' || state.status === 'tooMany' ? (
        <p role="alert" className="rounded-2xl bg-danger-bg p-4 text-danger">
          {state.status === 'tooMany' ? t.tooMany : photos.length ? t.error : t.needPhoto}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || uploading || !photos.length}>
        {t.send}
      </Button>
    </form>
  );
}
