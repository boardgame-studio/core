'use client';

import { ContextMenu as Context, DropdownMenu } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn.js';

const PANEL = 'site z-50 min-w-56 rounded-lg border border-line bg-raised p-1';
const ITEM =
  'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-[15px] outline-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-ink/10 [&_svg]:size-4.5';

/** A menu that opens from `trigger`, a button. */
export function Menu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={PANEL}>
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MenuItem({ className, ...props }: ComponentProps<typeof DropdownMenu.Item>) {
  return <DropdownMenu.Item className={cn(ITEM, className)} {...props} />;
}

/** The menu of a right click, or of a long touch, on `children`. */
export function ContextMenu({ menu, children }: { menu: ReactNode; children: ReactNode }) {
  return (
    <Context.Root>
      <Context.Trigger asChild>{children}</Context.Trigger>
      <Context.Portal>
        <Context.Content className={PANEL}>{menu}</Context.Content>
      </Context.Portal>
    </Context.Root>
  );
}

export function ContextItem({ className, ...props }: ComponentProps<typeof Context.Item>) {
  return <Context.Item className={cn(ITEM, 'min-h-9 text-sm', className)} {...props} />;
}
