import type { Terminal } from './terminal.js';

/** One answer of a question. */
export interface Choice<Value> {
  /** What the player reads, such as "Play Escort on the sky front". */
  readonly label: string;
  readonly value: Value;
}

/**
 * Asks the player to choose one answer by its number, and asks again after a wrong answer. Resolves
 * with the chosen value, or with `null` when the input ends.
 */
export async function choose<Value>(
  terminal: Terminal,
  question: string,
  choices: readonly Choice<Value>[],
): Promise<Value | null> {
  if (choices.length === 0) throw new Error('A question needs at least one answer.');
  const width = String(choices.length).length;
  terminal.write(
    `${question}\n${choices
      .map(({ label }, index) => `  ${String(index + 1).padStart(width)}. ${label}`)
      .join('\n')}\n`,
  );
  for (;;) {
    terminal.write(`Choose 1 to ${String(choices.length)}: `);
    const line = await terminal.readLine();
    if (line === null) return null;
    const number = Number(line.trim());
    const choice = Number.isInteger(number) ? choices[number - 1] : undefined;
    if (choice) return choice.value;
    terminal.write(`"${line.trim()}" is not one of the answers.\n`);
  }
}

/**
 * Asks the player for a line, and asks again until `parse` accepts it. `parse` returns the value,
 * or a text that says what is wrong. Resolves with `null` when the input ends.
 */
export async function ask<Value>(
  terminal: Terminal,
  question: string,
  parse: (line: string) => { readonly value: Value } | { readonly problem: string },
): Promise<Value | null> {
  for (;;) {
    terminal.write(`${question} `);
    const line = await terminal.readLine();
    if (line === null) return null;
    const answer = parse(line.trim());
    if ('value' in answer) return answer.value;
    terminal.write(`${answer.problem}\n`);
  }
}
