import { AlertDialog } from 'radix-ui';
import type { ReactNode } from 'react';

/**
 * A button of the tools that asks before it takes something away, with the look of `Confirm` in
 * `studio-pages/ui`. The safe answer has the focus.
 */
export function ConfirmButton({
  children,
  label,
  disabled = false,
  title,
  text,
  action,
  cancel = 'Keep it',
  onConfirm,
}: {
  children: ReactNode;
  /** What a screen reader says, when the text of the button is not enough. */
  label?: string;
  disabled?: boolean;
  title: string;
  /** What will happen, and whether it can be undone. */
  text: string;
  action: string;
  cancel?: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger className="danger" aria-label={label} disabled={disabled}>
        {children}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        {/* `tools.css` has a style only for what is inside `studio-tools`. */}
        <div className="studio-tools" style={{ display: 'contents' }}>
          <AlertDialog.Overlay className="confirm-shade" />
          <AlertDialog.Content className="confirm">
            <AlertDialog.Title>{title}</AlertDialog.Title>
            <AlertDialog.Description>{text}</AlertDialog.Description>
            <div className="answers">
              <AlertDialog.Cancel>{cancel}</AlertDialog.Cancel>
              <AlertDialog.Action className="danger" onClick={onConfirm}>
                {action}
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </div>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
