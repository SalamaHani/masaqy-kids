'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@masaqy/ui';

/** The sticky header frame: transparent glass at the top, a soft shadow once the page scrolls. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b bg-white/85 backdrop-blur-xl transition-[box-shadow,border-color] duration-300',
        scrolled ? 'border-line shadow-lg shadow-plum-900/5' : 'border-transparent',
      )}
    >
      {children}
    </header>
  );
}
