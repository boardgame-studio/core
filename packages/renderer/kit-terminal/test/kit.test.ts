import { describe, expect, it } from 'vitest';
import { ask, choose, describeTurn, formatTable, wrap, type Terminal } from '../src/index.js';

/** A terminal that answers with the given lines, and keeps what was written. */
function createTerminal(lines: readonly string[]): Terminal & { readonly output: () => string } {
  const left = [...lines];
  let output = '';
  return {
    columns: 40,
    write: (text) => {
      output += text;
    },
    readLine: () => Promise.resolve(left.shift() ?? null),
    output: () => output,
  };
}

describe('choose', () => {
  it('numbers the answers, and asks again after a wrong one', async () => {
    const terminal = createTerminal(['4', 'two', ' 2 ']);
    const choices = [
      { label: 'Roll', value: 'roll' },
      { label: 'Keep', value: 'keep' },
    ];
    expect(await choose(terminal, 'What now?', choices)).toBe('keep');
    expect(terminal.output()).toBe(
      'What now?\n  1. Roll\n  2. Keep\nChoose 1 to 2: "4" is not one of the answers.\n' +
        'Choose 1 to 2: "two" is not one of the answers.\nChoose 1 to 2: ',
    );
  });

  it('ends with the input', async () => {
    expect(await choose(createTerminal([]), 'What now?', [{ label: 'Roll', value: 1 }])).toBeNull();
  });
});

describe('ask', () => {
  it('asks until the answer can be used', async () => {
    const terminal = createTerminal(['ten', '10']);
    const parse = (line: string) =>
      Number.isInteger(Number(line)) ? { value: Number(line) } : { problem: 'Type a number.' };
    expect(await ask(terminal, 'How many?', parse)).toBe(10);
    expect(terminal.output()).toBe('How many? Type a number.\nHow many? ');
  });
});

describe('text', () => {
  it('wraps between words', () => {
    expect(wrap('Avoid hearts and the queen of spades', 15)).toEqual([
      'Avoid hearts',
      'and the queen',
      'of spades',
    ]);
  });

  it('lines up a table', () => {
    expect(
      formatTable([
        ['Ana', '12'],
        ['Boris', '7'],
      ]),
    ).toEqual(['Ana    12', 'Boris  7']);
  });

  it('says whose turn it is, with the words of the DOM kit', () => {
    const names = { a: 'Ana', b: 'Boris' };
    expect(describeTurn({ playerId: 'a', activePlayers: ['b'], result: null, names })).toBe(
      'Boris plays.',
    );
  });
});
