import { describe, expect, it } from 'vitest';
import {
  hostMessageSchema,
  rendererMessageSchema,
  type CommandRefused,
  type RendererMessage,
  type RendererUpdate,
} from '../src/index.js';

const update: RendererUpdate = {
  type: 'update',
  playerId: 'ana',
  revision: 3,
  view: { board: [null, 'X', null], mark: 'O' },
  actions: [{ type: 'PLACE', cell: 0 }],
  events: [{ type: 'MARK_PLACED', cell: 1, playerId: 'boris' }],
  activePlayers: ['ana'],
  result: null,
  names: { ana: 'Ana', boris: 'Boris' },
  remainingMs: null,
  commandId: null,
};

const refused: CommandRefused = {
  type: 'refused',
  commandId: 'a1-2',
  command: { type: 'PLACE', cell: 1 },
  refusal: { source: 'rules', code: 'CELL_TAKEN', message: 'The cell is taken.' },
};

describe('messages from the core', () => {
  it('accept an update and a refusal', () => {
    expect(hostMessageSchema.parse(update)).toEqual(update);
    expect(hostMessageSchema.parse(refused)).toEqual(refused);
  });

  it('accept the colors of the pieces', () => {
    const colored = { ...update, colors: { ana: { id: 'red', name: 'Red', value: '#e53935' } } };
    expect(hostMessageSchema.parse(colored)).toEqual(colored);
  });

  it('accept the end of a match', () => {
    const ended = {
      ...update,
      actions: [],
      activePlayers: [],
      result: { winners: ['boris'], ranking: [['boris'], ['ana']], scores: { ana: 0, boris: 1 } },
      remainingMs: 12_500,
      commandId: 'a1-3',
    };
    expect(hostMessageSchema.parse(ended)).toEqual(ended);
  });

  it.each([
    ['an unknown type', { ...update, type: 'state' }],
    ['a negative revision', { ...update, revision: -1 }],
    ['a revision that is not whole', { ...update, revision: 1.5 }],
    ['a view that is not JSON', { ...update, view: { at: new Date(0) } }],
    ['a missing result', { ...update, result: undefined }],
    ['an empty player', { ...update, playerId: '' }],
    ['a deadline of version 1', { ...update, remainingMs: undefined, deadline: 5 }],
    ['a color without a value', { ...update, colors: { ana: { id: 'red', name: 'Red' } } }],
    ['negative remaining time', { ...update, remainingMs: -1 }],
    ['a refusal without a command ID', { ...refused, commandId: undefined }],
    ['a refusal without a code', { ...refused, refusal: { source: 'rules', message: 'No.' } }],
    ['a refusal from elsewhere', { ...refused, refusal: { ...refused.refusal, source: 'server' } }],
  ])('refuse %s', (_name, message) => {
    expect(hostMessageSchema.safeParse(message).success).toBe(false);
  });
});

describe('messages from a renderer', () => {
  it('accept a command and a report that a revision is shown', () => {
    const messages: RendererMessage[] = [
      { type: 'command', revision: 3, commandId: 'a1-1', command: { type: 'PLACE', cell: 0 } },
      { type: 'shown', revision: 3 },
    ];
    for (const message of messages) expect(rendererMessageSchema.parse(message)).toEqual(message);
  });

  it.each([
    [
      'a command without a revision',
      { type: 'command', commandId: 'a', command: { type: 'PLACE' } },
    ],
    ['a command without an ID', { type: 'command', revision: 0, command: { type: 'PLACE' } }],
    [
      'a command with a long ID',
      { type: 'command', revision: 0, commandId: 'x'.repeat(101), command: { type: 'PLACE' } },
    ],
    [
      'a command that is not JSON',
      { type: 'command', revision: 0, commandId: 'a', command: () => 1 },
    ],
    ['a report without a revision', { type: 'shown' }],
    ['an intent of the old contract', { type: 'activate', nodeId: 'cell-0' }],
  ])('refuse %s', (_name, message) => {
    expect(rendererMessageSchema.safeParse(message).success).toBe(false);
  });
});
