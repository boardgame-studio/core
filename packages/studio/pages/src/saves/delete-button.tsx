import { ConfirmButton } from '../confirm-button.js';

/** Deletes a match after a question. */
export function DeleteButton({ name, onDelete }: { name: string; onDelete: () => void }) {
  return (
    <ConfirmButton
      label={`Delete ${name}`}
      title="Delete this match?"
      text={`${name} is deleted from this computer. This cannot be undone.`}
      action="Delete it"
      onConfirm={onDelete}
    >
      Delete
    </ConfirmButton>
  );
}
