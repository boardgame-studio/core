import marks from '@boardgame-studio/core-test-games/marks';
import { createSession, type SavedMatch } from '@boardgame-studio/core-engine';
import { DEFAULT_LIMITS, type BundleModules } from '@boardgame-studio/runtime-sandbox';
import { defineBots, findBots, SPECTATOR_ID, type AnyBot } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  checkRecording,
  PLAY_CONTRACT_VERSION,
  playInSandbox,
  RECORD_CONTRACT_VERSION,
  recordInSandbox,
  replayBatchMatch,
  type Recording,
  type RecordRequest,
} from '../src/index.js';

const firstAction: AnyBot = { chooseCommand: ({ actions }) => actions[0] as never };
let calls = 0;
const bots = defineBots([
  { id: 'first', name: 'First', bot: firstAction },
  {
    id: 'tired',
    name: 'Tired',
    bot: {
      chooseCommand: ({ actions }) => {
        calls += 1;
        if (calls > 1) throw new Error('Enough.');
        return actions[0] as never;
      },
    },
  },
]);
const modules: BundleModules = { rules: { default: marks }, bots: { default: bots } };
const experiment = { seed: 'lab', matches: 12, bots: ['first', 'Random'], rotateSeats: true };
const request = (match: RecordRequest['match']): RecordRequest => ({
  contractVersion: RECORD_CONTRACT_VERSION,
  kind: 'record',
  match,
});
const play = (index: number) =>
  replayBatchMatch({ game: marks, bots: findBots(modules.bots ?? {}) }, experiment, index);

/** The recording as it leaves the sandbox: as text. */
async function record(match: RecordRequest['match'], from = modules) {
  const outcome = await recordInSandbox(from, request(match));
  if (!outcome.ok) throw new Error(outcome.failure.message);
  return JSON.parse(JSON.stringify(outcome.recording)) as Recording;
}

describe('recording a whole match in a sandbox', () => {
  it('gives every revision of a match of an experiment', async () => {
    const match = { experiment, index: 3 };
    const checked = checkRecording(request(match), await record(match), DEFAULT_LIMITS);
    if (!checked.ok) throw new Error(checked.failure.message);
    const { recording } = checked;
    const played = await play(3);
    expect(recording).toMatchObject({ first: 0, difference: null, warnings: [], actions: {} });
    expect(recording.steps).toHaveLength(played.revision + 1);
    expect(recording.saved).toEqual(JSON.parse(JSON.stringify(played.save())));
    expect(recording.steps.at(-1)).toMatchObject({ state: played.state, result: played.result });
    // Everyone sees every mark, in the words of the game or in the default ones.
    expect(recording.sights).toHaveLength(played.revision);
    expect(recording.sights[0]).toEqual([{ all: ['p1', 'p2'], partly: [] }]);
    expect(recording.log.p2?.[0]).toEqual({
      revision: 1,
      player: 'p1',
      lines: [expect.any(String)],
    });
    const last = recording.steps.at(-1);
    expect(last?.seen.p2).toEqual({
      view: played.getPlayerUpdate('p2').view,
      // Everyone sees every mark.
      events: [expect.objectContaining({ type: 'MARK_PLACED' })],
    });
  });

  it('gives only the end of a match that goes on, and what each player can do', async () => {
    const match = { experiment: { ...experiment, maxCommands: 3 }, index: 0 };
    const words = {
      default: marks,
      describeEvent: (_event: unknown, { names }: { names: { p1: string } }) => names.p1,
    };
    const asked = { ...request(match), names: { p1: 'Ana' }, last: 2 };
    const outcome = await recordInSandbox({ ...modules, rules: words }, asked);
    const checked = outcome.ok && checkRecording(asked, outcome.recording, DEFAULT_LIMITS);
    if (!checked || !checked.ok) throw new Error('It could not be recorded.');
    const { recording } = checked;
    expect(recording).toMatchObject({ first: 2, steps: { length: 2 }, sights: { length: 3 } });
    expect(recording.saved.history).toHaveLength(3);
    expect(recording.log.p1?.[2]?.lines).toEqual(['Ana']);
    const { activePlayers } = recording.steps[1] ?? {};
    const [active = ''] = activePlayers ?? [];
    expect(recording.actions[active]).toHaveLength(6);
  });

  it('has what a spectator saw, when the game can have one', async () => {
    const match = { experiment, index: 3 };
    const seenBy = ({ steps }: Recording) => Object.keys(steps[0]?.seen ?? {});
    expect(seenBy(await record(match))).toEqual(['p1', 'p2', SPECTATOR_ID]);
    const alone = { ...modules, rules: { default: { ...marks, spectators: undefined } } };
    const without = await record(match, alone);
    expect(seenBy(without)).toEqual(['p1', 'p2']);
    expect(checkRecording(request(match), without, DEFAULT_LIMITS).ok).toBe(true);
  });

  it('gives the same for a saved match', async () => {
    const saved = JSON.parse(JSON.stringify((await play(3)).save())) as never;
    const match = { savedMatch: saved };
    const recording = await record(match);
    expect(recording).toEqual(await record({ experiment, index: 3 }));
    expect(checkRecording(request(match), recording, DEFAULT_LIMITS).ok).toBe(true);
  });

  it('has only the moves that count, but all of them while the match goes on', async () => {
    const session = createSession(marks, { players: ['a', 'b'], seed: 'undo', allowUndo: true });
    const move = () => {
      const [player = ''] = session.activePlayers;
      session.submit(player, session.getAvailableActions(player)[0]);
    };
    move();
    move();
    session.undo();
    move();
    const savedMatch = JSON.parse(JSON.stringify(session.save())) as SavedMatch;
    const { saved, steps, difference } = await record({ savedMatch });
    expect(saved.history.map(({ kind, revision }) => [kind, revision])).toEqual([
      ['command', 1],
      ['command', 2],
    ]);
    expect(steps).toHaveLength(3);
    expect(steps.at(-1)?.state).toEqual(session.state);
    expect(difference).toBeNull();
    const live = await recordInSandbox(modules, {
      ...request({ savedMatch }),
      last: 2,
    });
    expect(live).toMatchObject({ ok: true, recording: { first: 3, saved: { revision: 4 } } });
  });
  it('gives the same from the moves alone, without a bot', async () => {
    const range = { from: 0, count: 12, moveBytes: 10_000 };
    const played = await playInSandbox(modules, {
      contractVersion: PLAY_CONTRACT_VERSION,
      kind: 'play',
      experiment,
      ...range,
    });
    if (!played.ok) throw new Error(played.failure.message);
    const rulesOnly: BundleModules = { rules: modules.rules };
    for (const index of [0, 3]) {
      const moves = played.matches[index]?.moves?.map(([seat, command]): [number, unknown] => [
        seat,
        command,
      ]);
      if (!moves) throw new Error('The match has no moves.');
      const match = { experiment, index, moves };
      const recording = await record(match, rulesOnly);
      expect(recording).toEqual(await record({ experiment, index }));
      expect(checkRecording(request(match), recording, DEFAULT_LIMITS).ok).toBe(true);
    }
  });

  it('ends at a move that the rules refuse now', async () => {
    const place = (cell: number) => ({ type: 'PLACE_MARK', cell });
    const moves: [number, unknown][] = [
      [0, place(4)],
      [1, place(4)],
      [0, place(5)],
    ];
    const recording = await record({ experiment, index: 0, moves });
    expect(recording.steps).toHaveLength(2);
    expect(recording.difference).toMatchObject({ revision: 2, actual: 'refused' });
  });

  it('ends where a bot broke, and at the given number of commands', async () => {
    const broken = { ...experiment, bots: ['tired', 'first'] };
    expect((await record({ experiment: broken, index: 0 })).steps).toHaveLength(3);
    const short = { ...experiment, maxCommands: 1 };
    expect((await record({ experiment: short, index: 0 })).steps).toHaveLength(2);
  });

  it('says where the rules go another way now', async () => {
    const saved = JSON.parse(JSON.stringify((await play(0)).save())) as {
      history: { events: unknown[] }[];
    };
    saved.history[1]?.events.push({ type: 'other' });
    expect(await record({ savedMatch: saved as never })).toMatchObject({
      difference: { revision: 2 },
    });
  });

  it('fails for a request that does not fit', async () => {
    const fail = async (input: unknown) => {
      const outcome = await recordInSandbox(modules, input);
      return outcome.ok ? 'recorded' : outcome.failure.message;
    };
    expect(await fail({ ...request({ experiment, index: 1 }), contractVersion: 9 })).toContain(
      'does not fit the contract',
    );
    expect(await fail(request({ experiment, index: 12 }))).toContain('no match 12');
    expect(await fail(request({ savedMatch: { format: 'x', revision: 0 } as never }))).toContain(
      'not a saved match',
    );
  });

  it('refuses a recording that does not follow from the request', async () => {
    const match = { experiment, index: 0 };
    const good = await record(match);
    const check = (change: Partial<Recording>, limits = DEFAULT_LIMITS) => {
      const outcome = checkRecording(request(match), { ...good, ...change }, limits);
      return outcome.ok ? 'fine' : outcome.failure.message;
    };
    expect(check({})).toBe('fine');
    expect(check({ saved: { ...good.saved, players: ['p1', 'p3'] } })).toContain('other players');
    expect(check({ steps: good.steps.slice(1) })).toContain('other revisions');
    expect(check({ first: 1, steps: good.steps.slice(1) })).toContain('from revision 1');
    expect(check({ log: {} })).toContain('the log of each player');
    expect(check({ steps: [] })).toContain('does not fit the contract');
    const [start, ...rest] = good.steps;
    const blind = { ...start, seen: { p1: start?.seen.p1 } } as never;
    expect(check({ steps: [blind, ...rest] })).toContain('the view of each player');
    const { p1, p2 } = start?.seen ?? {};
    const unwatched = { ...start, seen: { p1, p2 } } as never;
    expect(check({ steps: [unwatched, ...rest] })).toContain('Revision 0 does not have');
    expect(check({}, { ...DEFAULT_LIMITS, outputBytes: 100 })).toContain('bytes, above 100');
  });
});
