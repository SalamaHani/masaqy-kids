import type { ActivitiesConfig } from '../config';

/** A reference picture sent with a drawing request (the first page, or the child's photo). */
export interface RefImage {
  data: Buffer;
  mimeType: string;
  name: string;
}

/** Draws one picture. Returns a PNG. Throws ImageAiError with a short, safe reason. */
export interface ImageAi {
  readonly ready: boolean;
  draw(prompt: string, refs: RefImage[]): Promise<Buffer>;
}

export const IMAGE_AI = Symbol('IMAGE_AI');

export class ImageAiError extends Error {
  constructor(
    message: string,
    /** false: retrying the same prompt will not help (refused by the safety system, bad key) */
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/** A tall page, close to A4 (the PDF scales it to fit). */
const SIZE = '1024x1536';

/**
 * OpenAI's image API: /images/generations for a fresh picture, /images/edits when reference
 * pictures are given (it accepts several and keeps faces, characters and style from them).
 */
export function openAiImages(config: ActivitiesConfig): ImageAi {
  const key = config.OPENAI_API_KEY?.trim();
  const base = config.OPENAI_BASE_URL.replace(/\/$/, '');

  async function call(path: string, init: RequestInit): Promise<Buffer> {
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        ...init,
        headers: { authorization: `Bearer ${key}`, ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(240_000),
      });
    } catch {
      throw new ImageAiError('The drawing service did not answer.', true);
    }
    const body = (await res.json().catch(() => null)) as {
      data?: { b64_json?: string }[];
      error?: { code?: string; type?: string };
    } | null;
    if (!res.ok) {
      const code = body?.error?.code ?? body?.error?.type ?? String(res.status);
      if (code === 'moderation_blocked' || code === 'content_policy_violation')
        throw new ImageAiError('This idea cannot be drawn. Try different words.', false);
      if (res.status === 401 || res.status === 403)
        throw new ImageAiError('The drawing service key is not valid.', false);
      if (res.status === 400)
        throw new ImageAiError('The drawing service refused the request.', false);
      throw new ImageAiError('The drawing service is busy. Try again soon.', true);
    }
    const b64 = body?.data?.[0]?.b64_json;
    if (!b64) throw new ImageAiError('The drawing service sent no picture.', true);
    return Buffer.from(b64, 'base64');
  }

  return {
    ready: !!key,
    async draw(prompt, refs) {
      if (!key) throw new ImageAiError('AI drawing is not set up yet.', false);
      if (!refs.length) {
        return call('/images/generations', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: config.OPENAI_IMAGE_MODEL,
            prompt,
            size: SIZE,
            quality: config.OPENAI_IMAGE_QUALITY,
            n: 1,
          }),
        });
      }
      const form = new FormData();
      form.set('model', config.OPENAI_IMAGE_MODEL);
      form.set('prompt', prompt);
      form.set('size', SIZE);
      form.set('quality', config.OPENAI_IMAGE_QUALITY);
      form.set('n', '1');
      for (const r of refs)
        form.append('image[]', new Blob([new Uint8Array(r.data)], { type: r.mimeType }), r.name);
      return call('/images/edits', { method: 'POST', body: form });
    },
  };
}
