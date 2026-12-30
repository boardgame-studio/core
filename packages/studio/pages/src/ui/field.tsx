'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as Radix, Switch } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from './cn.js';

const BOX =
  'min-h-11 w-full rounded-lg border border-edge bg-surface px-3.5 text-base text-ink placeholder:text-quiet aria-invalid:border-bad-ink disabled:opacity-50';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  /** What is wrong, and how to put it right. */
  problem?: string | undefined;
  className?: string;
}

interface Wiring {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

/** The label above a control, and the hint or the problem below it. */
function Field({
  label,
  hint,
  problem,
  className,
  children,
}: FieldProps & { children: (wiring: Wiring) => ReactNode }) {
  const id = useId();
  const below = problem ?? hint;
  return (
    <div className={cn('grid content-start gap-1.5 text-sm', className)}>
      <label htmlFor={id} className="text-quiet">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': below === undefined ? undefined : `${id}-below`,
        'aria-invalid': problem === undefined ? undefined : true,
      })}
      {below !== undefined && (
        <p id={`${id}-below`} className={problem === undefined ? 'text-quiet' : 'text-bad-ink'}>
          {below}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  problem,
  className,
  ...props
}: FieldProps & Omit<ComponentProps<'input'>, 'id'>) {
  return (
    <Field {...{ label, hint, problem }} {...(className === undefined ? {} : { className })}>
      {(wiring) => <input type="text" className={BOX} {...props} {...wiring} />}
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  problem,
  className,
  options,
  placeholder,
  ...props
}: FieldProps &
  ComponentProps<typeof Radix.Root> & {
    options: { value: string; label: string }[];
    placeholder?: string;
  }) {
  return (
    <Field {...{ label, hint, problem }} {...(className === undefined ? {} : { className })}>
      {(wiring) => (
        <Radix.Root {...props}>
          <Radix.Trigger
            {...wiring}
            className={cn(BOX, 'flex items-center justify-between gap-2 text-left')}
          >
            <span className="min-w-0 truncate">
              <Radix.Value placeholder={placeholder} />
            </span>
            <Radix.Icon className="shrink-0">
              <ChevronDown aria-hidden className="size-4 text-quiet" />
            </Radix.Icon>
          </Radix.Trigger>
          <Radix.Portal>
            <Radix.Content
              position="popper"
              sideOffset={6}
              className="site z-50 max-h-(--radix-select-content-available-height) max-w-[min(28rem,calc(100vw-1rem))] min-w-(--radix-select-trigger-width) overflow-auto rounded-lg border border-line bg-raised p-1"
            >
              <Radix.Viewport>
                {options.map((option) => (
                  <Radix.Item
                    key={option.value}
                    value={option.value}
                    className="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-[15px] outline-none data-highlighted:bg-ink/10"
                  >
                    <span className="min-w-0 truncate" title={option.label}>
                      <Radix.ItemText>{option.label}</Radix.ItemText>
                    </span>
                    <Radix.ItemIndicator className="shrink-0">
                      <Check aria-hidden className="size-4 text-make-ink" />
                    </Radix.ItemIndicator>
                  </Radix.Item>
                ))}
              </Radix.Viewport>
            </Radix.Content>
          </Radix.Portal>
        </Radix.Root>
      )}
    </Field>
  );
}

/** Something that is on or off. */
export function SwitchField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1 text-sm">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <label htmlFor={id} className="text-quiet">
          {label}
        </label>
        <Switch.Root
          id={id}
          checked={checked}
          onCheckedChange={onChange}
          aria-describedby={hint === undefined ? undefined : `${id}-below`}
          className="h-7 w-12 shrink-0 rounded-full border border-edge bg-raised p-0.5 data-[state=checked]:border-play data-[state=checked]:bg-play"
        >
          <Switch.Thumb className="block size-5.5 rounded-full bg-quiet transition-transform data-[state=checked]:translate-x-4.5 data-[state=checked]:bg-page" />
        </Switch.Root>
      </div>
      {hint !== undefined && (
        <p id={`${id}-below`} className="text-quiet">
          {hint}
        </p>
      )}
    </div>
  );
}
