import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createSession, replayMatch, restoreSession } from '../src/index.js';
import { treasure } from './treasure-game.js';

const players = ['ana', 'boris', 'ceca'];

/** One attempt. It can be legal, against the rules, from the wrong player, or complete nonsense. */
const attempt = fc.record({
  by: fc.constantFrom('active' as const, ...players),
  /** The number of commands to take back instead. Most attempts do not undo anything. */
  timeout: fc.oneof({ weight: 6, arbitrary: fc.constant(false) }, fc.boolean()),
  undo: fc.oneof({ weight: 6, arbitrary: fc.constant(0) }, fc.integer({ min: 1, max: 3 })),
  command: fc.oneof(
    { weight: 4, arbitrary: fc.constant({ type: 'DIG' }) },
    {
      weight: 2,
      arbitrary: fc.record({
        type: fc.constant('GIVE'),
        to: fc.constantFrom(...players, 'zoran'),
        amount: fc.integer({ min: -1, max: 8 }),
      }),
    },
    { weight: 1, arbitrary: fc.anything() },
  ),
});
type Attempt = typeof attempt extends fc.Arbitrary<infer Value> ? Value : never;

/** When a property fails, fast-check prints the smallest seed and commands that show the problem. */
const match = fc.record({
  seed: fc.string(),
  target: fc.integer({ min: 1, max: 60 }),
  attempts: fc.array(attempt, { maxLength: 40 }),
});

type Session = ReturnType<typeof start>;
const start = (seed: string, target: number) =>
  createSession(treasure, { players, seed, options: { target }, allowUndo: true });

const send = (session: Session, { by, command, undo, timeout }: Attempt) => {
  if (timeout) return session.submitTimeout(session.timeLimit?.id ?? 'none');
  if (undo > 0 && undo <= session.undoableSteps) {
    return { ok: true, revision: session.undo(undo), events: [] };
  }
  return session.submit(by === 'active' ? (session.activePlayers[0] ?? 'ana') : by, command);
};

/** Returns how many commands led to a revision, without those that were undone. */
function depthAt(session: Session, revision: number): number {
  const depths = [0];
  for (const entry of session.history.slice(0, revision)) {
    const previous = entry.kind === 'undo' ? (depths[entry.to] ?? 0) : (depths.at(-1) ?? 0) + 1;
    depths.push(previous);
  }
  return depths[revision] ?? 0;
}

const toJson = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;

describe('for every match', () => {
  it('the same seed and commands give the same match', async () => {
    await fc.assert(
      fc.property(match, ({ seed, target, attempts }) => {
        const [first, second] = [start(seed, target), start(seed, target)];
        for (const item of attempts) expect(send(first, item)).toEqual(send(second, item));
        expect(first.save()).toEqual(second.save());
      }),
    );
  });

  it('a refused command changes nothing, and an accepted one adds one revision', async () => {
    await fc.assert(
      fc.property(match, ({ seed, target, attempts }) => {
        const session = start(seed, target);
        for (const item of attempts) {
          const before = session.save();
          const outcome = send(session, item);
          if (outcome.ok) expect(session.revision).toBe(before.revision + 1);
          else expect(session.save()).toEqual(before);
        }
      }),
    );
  });

  it('the accepted commands alone lead to the same end', async () => {
    await fc.assert(
      fc.property(match, ({ seed, target, attempts }) => {
        const session = start(seed, target);
        for (const item of attempts) send(session, item);
        const clean = start(seed, target);
        for (const entry of session.history) {
          if (entry.kind === 'undo') clean.undo(clean.undoableSteps - depthAt(session, entry.to));
          else if (entry.kind === 'timeout') clean.submitTimeout(entry.limitId);
          else clean.submit(entry.playerId, entry.command);
        }
        expect(clean.save()).toEqual(session.save());
      }),
    );
  });

  it('a replay is identical', async () => {
    await fc.assert(
      fc.property(match, ({ seed, target, attempts }) => {
        const session = start(seed, target);
        const states = [session.state];
        for (const item of attempts) if (send(session, item).ok) states.push(session.state);
        const replay = replayMatch(treasure, toJson(session.save()));
        expect(replay.difference).toBeNull();
        expect(replay.steps.map(({ state }) => state)).toEqual(states);
      }),
    );
  });

  it('saving and restoring at any moment does not change the rest', async () => {
    await fc.assert(
      fc.property(match, fc.nat({ max: 40 }), ({ seed, target, attempts }, moment) => {
        const original = start(seed, target);
        for (const item of attempts.slice(0, moment)) send(original, item);
        const restored = restoreSession(treasure, toJson(original.save()));
        for (const item of attempts.slice(moment)) {
          expect(send(restored, item)).toEqual(send(original, item));
        }
        expect(restored.save()).toEqual(original.save());
      }),
    );
  });
});

it('a failure prints the seed and the commands', async () => {
  const broken = fc.assert(
    fc.property(match, ({ attempts }) => attempts.length < 3),
    { seed: 1 },
  );
  await expect(broken).rejects.toThrow(/"seed":.*"attempts":\[/s);
});
