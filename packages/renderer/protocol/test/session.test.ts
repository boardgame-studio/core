import { describe, expect, it, vi } from 'vitest';
import {
  createSession,
  defineRenderer,
  RENDERER_PROTOCOL_VERSION,
  type HostMessage,
  type RendererMessage,
  type RendererUpdate,
} from '../src/index.js';

interface Command {
  readonly type: 'PLACE';
  readonly cell: number;
}

function createUpdate(revision: number): RendererUpdate<string, Command, never> {
  return {
    type: 'update',
    playerId: 'ana',
    revision,
    view: `view ${revision}`,
    actions: [{ type: 'PLACE', cell: revision }],
    events: [],
    activePlayers: ['ana'],
    result: null,
    names: { ana: 'Ana' },
    deadline: null,
  };
}

function connect() {
  const sent: RendererMessage<Command>[] = [];
  const link = createSession<string, Command, never>((message) => sent.push(message));
  return { ...link, sent };
}

describe('a renderer session', () => {
  it('sends a command for the revision of the newest update', () => {
    const { session, deliver, sent } = connect();
    deliver(createUpdate(0));
    deliver(createUpdate(4));
    session.send({ type: 'PLACE', cell: 2 });
    expect(sent).toEqual([{ type: 'command', revision: 4, command: { type: 'PLACE', cell: 2 } }]);
  });

  it('refuses a command before the first update', () => {
    const { session, sent } = connect();
    expect(() => {
      session.send({ type: 'PLACE', cell: 0 });
    }).toThrow(/before the first update/);
    expect(sent).toEqual([]);
  });

  it('reports that a revision is shown', () => {
    const { session, sent } = connect();
    session.reportShown(7);
    expect(sent).toEqual([{ type: 'shown', revision: 7 }]);
  });

  it('gives a late listener the newest update at once', () => {
    const { session, deliver } = connect();
    deliver(createUpdate(1));
    deliver(createUpdate(2));
    const listener = vi.fn();
    session.onMessage(listener);
    expect(listener).toHaveBeenCalledExactlyOnceWith(createUpdate(2));
    expect(session.update).toEqual(createUpdate(2));
  });

  it('passes every message, until a listener is removed', () => {
    const { session, deliver } = connect();
    const messages: HostMessage<string, Command, never>[] = [];
    const remove = session.onMessage((message) => messages.push(message));
    const refused = {
      type: 'refused',
      command: { type: 'PLACE', cell: 0 },
      refusal: { source: 'rules', code: 'CELL_TAKEN', message: 'The cell is taken.' },
    } as const;
    deliver(createUpdate(0));
    deliver(refused);
    remove();
    deliver(createUpdate(1));
    expect(messages).toEqual([createUpdate(0), refused]);
    // A refusal does not change what the player sees.
    expect(session.update).toEqual(createUpdate(1));
  });
});

describe('defineRenderer', () => {
  it('marks the version of the protocol', async () => {
    const stop = vi.fn(() => Promise.resolve());
    const renderer = defineRenderer<string, Command, never, string[]>({
      start: (lines, session) => {
        session.onMessage((message) => {
          if (message.type === 'update') lines.push(message.view);
        });
        return Promise.resolve({ stop });
      },
    });
    expect(renderer.protocol).toBe(RENDERER_PROTOCOL_VERSION);

    const lines: string[] = [];
    const { session, deliver } = connect();
    deliver(createUpdate(0));
    const running = await renderer.start(lines, session);
    deliver(createUpdate(1));
    await running.stop();
    expect(lines).toEqual(['view 0', 'view 1']);
    expect(stop).toHaveBeenCalledOnce();
  });
});
