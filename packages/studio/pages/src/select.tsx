import { Check, ChevronDown } from 'lucide-react';
import { Select as Radix } from 'radix-ui';
import { useState } from 'react';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  /** More about it, as a tooltip. */
  readonly hint?: string | undefined;
  readonly isDisabled?: boolean;
}

/** A dropdown with the look of the site. The list of the browser would look like the system. */
export function Select({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id?: string;
  /** Its name, when no label belongs to the `id`. */
  label?: string;
  /** A value that no option has shows as an empty box. */
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
}) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  return (
    <Radix.Root
      value={options.some((option) => option.value === value) ? toItem(value) : ''}
      onValueChange={(item) => {
        // The form around it can report an empty value, which is no choice.
        if (item !== '') onChange(item.slice(1));
      }}
    >
      <Radix.Trigger ref={setTrigger} id={id} aria-label={label} className="select">
        <span className="chosen">
          <Radix.Value />
        </span>
        <Radix.Icon asChild>
          <ChevronDown aria-hidden />
        </Radix.Icon>
      </Radix.Trigger>
      {/* `tools.css` has a style only for what is inside `studio-tools`. */}
      <Radix.Portal container={trigger?.closest<HTMLElement>('.studio-tools') ?? null}>
        <Radix.Content position="popper" sideOffset={6} className="select-list">
          <Radix.Viewport>
            {options.map(({ value: option, label: text, hint, isDisabled = false }) => (
              <Radix.Item key={option} value={toItem(option)} disabled={isDisabled} title={hint}>
                <Radix.ItemText>{text}</Radix.ItemText>
                <Radix.ItemIndicator asChild>
                  <Check aria-hidden />
                </Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** An item must not have an empty value, but "none" is one of our options. */
function toItem(value: string): string {
  return `=${value}`;
}
