'use client';

import { useState } from 'react';
import { PIN_LENGTH, PIN_PICTURES } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import { KidIcon } from './kid-icon';

export interface PicturePadText {
  /** "{n} of 4 chosen" */
  chosen: string;
  clear: string;
  pictures: Record<string, string>;
}

/**
 * The picture PIN pad: 9 big picture buttons, 4 slots. Posts the PIN as four hidden "pin" inputs.
 * Works with touch, mouse and keyboard; each picture has a spoken name.
 */
export function PicturePad({ text, name = 'pin' }: { text: PicturePadText; name?: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const full = picked.length >= PIN_LENGTH;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol
          className="flex gap-2 sm:gap-3"
          aria-label={text.chosen.replace('{n}', String(picked.length))}
        >
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <li
              key={i}
              className={cn(
                'flex size-12 items-center justify-center rounded-2xl border-[3px] sm:size-14',
                picked[i] ? 'border-blue-500 bg-white' : 'border-dashed border-line-strong',
              )}
            >
              {picked[i] ? <KidIcon name={picked[i]} className="size-9 sm:size-11" /> : null}
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => setPicked([])}
          className="rounded-full px-4 py-2 font-semibold text-plum-700 hover:bg-plum-50 disabled:opacity-40"
          disabled={picked.length === 0}
        >
          {text.clear}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {text.chosen.replace('{n}', String(picked.length))}
      </p>

      <div className="grid min-w-0 grid-cols-3 gap-2 sm:gap-4">
        {PIN_PICTURES.map((key) => (
          <button
            key={key}
            type="button"
            disabled={full}
            onClick={() => setPicked((p) => (p.length < PIN_LENGTH ? [...p, key] : p))}
            aria-label={text.pictures[key] ?? key}
            className="rounded-3xl p-1 transition-transform active:scale-95 disabled:opacity-50"
          >
            <KidIcon name={key} className="aspect-square w-full" />
          </button>
        ))}
      </div>

      {picked.map((key, i) => (
        <input key={i} type="hidden" name={name} value={key} />
      ))}
    </div>
  );
}
