'use client';

import { AlertDialog, Dialog as Radix } from 'radix-ui';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './button.js';
import type { Tone } from './tone.js';

/** `site` is for the Studio, where the style of the match tools would reach into the portal. */
const OVERLAY = 'site fixed inset-0 z-40 bg-page/80';
const PANEL =
  'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-1/2 gap-4 overflow-auto rounded-xl border border-line bg-surface p-6';

const SIDE =
  'site fixed inset-y-0 right-0 z-50 grid w-full max-w-xl content-start gap-4 overflow-auto border-l border-line bg-surface p-6';

/** A window over the page, opened by `trigger`, or by the page itself with `open`. */
export function Dialog({
  trigger,
  title,
  side = false,
  hasToolLook = false,
  open,
  onOpenChange,
  children,
}: {
  trigger?: ReactNode;
  title: string;
  /** Along the right side, for something long to read. */
  side?: boolean;
  /** The content has the look of the match tools, such as `SettingsView`, and not that of the site. */
  hasToolLook?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Radix.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
    >
      {trigger !== undefined && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={OVERLAY} />
        <Radix.Content
          aria-describedby={undefined}
          className={
            side
              ? SIDE
              : hasToolLook
                ? `${PANEL} content-start max-w-3xl`
                : `site ${PANEL} max-w-lg`
          }
        >
          <div className="site flex items-start justify-between gap-4">
            <Radix.Title className="text-[22px] leading-tight">{title}</Radix.Title>
            <Radix.Close asChild>
              <Button look="ghost" size="icon" aria-label="Close" className="-mt-2 -mr-2">
                <X aria-hidden />
              </Button>
            </Radix.Close>
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Asks before something that others notice or that cannot be undone. The safe answer has the focus. */
export function Confirm({
  trigger,
  title,
  text,
  action,
  cancel = 'Cancel',
  look = 'danger',
  tone,
  open,
  onOpenChange,
  onConfirm,
}: {
  /** What opens it. Without one, the page does, with `open`. */
  trigger?: ReactNode;
  title: string;
  /** What will happen, and whether it can be undone. */
  text: ReactNode;
  action: string;
  cancel?: string;
  /** `main` for an action that takes nothing away. */
  look?: 'danger' | 'main';
  tone?: Tone;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
    >
      {trigger !== undefined && <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={OVERLAY} />
        <AlertDialog.Content className={`site ${PANEL} max-w-md`}>
          <AlertDialog.Title className="text-[22px] leading-tight">{title}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="grid gap-2.5 text-quiet">{text}</div>
          </AlertDialog.Description>
          <div className="flex flex-wrap justify-end gap-2.5">
            <AlertDialog.Cancel asChild>
              <Button>{cancel}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button look={look} tone={tone} onClick={onConfirm}>
                {action}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
