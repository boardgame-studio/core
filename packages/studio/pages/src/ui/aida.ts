'use client';

import { createLucideIcon } from 'lucide-react';

/** The assistant of the Studio, with the same name in the Studio and on the website. */
export const AIDA = { name: 'AIDA', title: 'AI Design Assistant' } as const;

/** The mark of AIDA: a pawn whose head is a spark. */
export const AidaIcon = createLucideIcon('aida', [
  [
    'path',
    {
      d: 'M12 1.8c.7 3.3 2.1 4.7 5.4 5.4-3.3.7-4.7 2.1-5.4 5.4-.7-3.3-2.1-4.7-5.4-5.4 3.3-.7 4.7-2.1 5.4-5.4z',
      key: 'spark',
    },
  ],
  [
    'path',
    {
      d: 'M9.8 14.2c-.3 2.7-1.5 4.9-3.8 6.8h12c-2.3-1.9-3.5-4.1-3.8-6.8',
      key: 'body',
    },
  ],
]);
