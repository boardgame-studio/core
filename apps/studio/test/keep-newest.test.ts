import { describe, expect, it } from 'vitest';
import { keepNewest } from '../src/api/keep-newest.js';

function createAnswers() {
  const answers: { resolve: (value: string) => void; reject: (error: Error) => void }[] = [];
  const load = () =>
    new Promise<string>((resolve, reject) => {
      answers.push({ resolve, reject });
    });
  return { answers, load };
}

describe('keepNewest', () => {
  it('ignores an old answer that arrives after a newer one', async () => {
    const { answers, load } = createAnswers();
    const values: string[] = [];
    const call = keepNewest(
      load,
      (value) => values.push(value),
      () => undefined,
    );
    call();
    call();
    answers[1]?.resolve('new');
    answers[0]?.resolve('old');
    await Promise.resolve();
    await Promise.resolve();
    expect(values).toEqual(['new']);
  });

  it('ignores an old answer that arrives before the newer one', async () => {
    const { answers, load } = createAnswers();
    const values: string[] = [];
    const errors: unknown[] = [];
    const call = keepNewest(
      load,
      (value) => values.push(value),
      (error) => errors.push(error),
    );
    call();
    call();
    answers[0]?.reject(new Error('old'));
    await Promise.resolve();
    answers[1]?.resolve('new');
    await Promise.resolve();
    expect(values).toEqual(['new']);
    expect(errors).toEqual([]);
  });
});
