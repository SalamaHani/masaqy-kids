import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
}

/** Native checkbox (keyboard and screen-reader friendly) with a large click area. */
export function Checkbox({ label, className, id, ...props }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <label
      htmlFor={inputId}
      className={cn('flex cursor-pointer items-start gap-3 py-1', className)}
    >
      <input
        id={inputId}
        type="checkbox"
        className="mt-1 size-5 shrink-0 cursor-pointer rounded accent-plum-600"
        {...props}
      />
      <span className="text-ink-soft">{label}</span>
    </label>
  );
}
