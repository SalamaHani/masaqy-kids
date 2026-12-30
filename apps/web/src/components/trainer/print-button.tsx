'use client';

import { Printer } from 'lucide-react';
import { Button } from '@masaqy/ui';

/** Opens the browser's print dialog (the page hides its menus when printed). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button
      type="button"
      intent="outline"
      size="sm"
      onClick={() => window.print()}
      className="gap-2 print:hidden"
    >
      <Printer aria-hidden="true" className="size-4" />
      {label}
    </Button>
  );
}
