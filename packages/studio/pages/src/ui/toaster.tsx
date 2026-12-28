'use client';

import { Toaster as Sonner } from 'sonner';

/** Where `toast(...)` of sonner shows: only for what the page does not show by itself. */
export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      toastOptions={{
        style: {
          background: 'var(--color-raised)',
          borderColor: 'var(--color-line)',
          color: 'var(--color-ink)',
          fontFamily: 'var(--font-sans)',
          fontSize: 15,
        },
      }}
    />
  );
}
