import type { HostMessage, RendererUpdate } from '@boardgame-studio/renderer-protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  connectMatch,
  describeConnection,
  showConnection,
  SOCKET_PROTOCOL,
  type ConnectionStatus,
  type SocketLike,
} from '../src/index.js';

type Listener = (event: never) => void;

/** A socket that the test plays the server of. */
class FakeSocket implements SocketLike {
  readyState = 0;
  readonly sent: unknown[] = [];
  readonly #listeners = new Map<string, Listener[]>();
  closedWith: { code: number; reason: string } | null = null;

  constructor(
    readonly url: string,
    readonly protocols: readonly string[],
  ) {}

  addEventListener(type: string, listener: Listener): void {
    this.#listeners.set(type, [...(this.#listeners.get(type) ?? []), listener]);
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(code = 1000, reason = ''): void {
    this.closedWith = { code, reason };
    this.readyState = 3;
  }

  // What the server does.
  open(): void {
    this.readyState = 1;
    this.#emit('open', {});
  }

  push(message: HostMessage | object): void {
    this.#emit('message', { data: JSON.stringify(message) });
  }

  pushRaw(data: unknown): void {
    this.#emit('message', { data });
  }

  drop(code = 1006): void {
    this.readyState = 3;
    this.#emit('close', { code, reason: '' });
  }

  #emit(type: string, event: object): void {
    for (const listener of this.#listeners.get(type) ?? [])
      (listener as (e: object) => void)(event);
  }
}

function update(revision: number, change: Partial<RendererUpdate> = {}): RendererUpdate {
  return {
    type: 'update',
    playerId: 'ana',
    revision,
    view: { revision },
    actions: [{ type: 'MOVE' }],
    events: [],
    activePlayers: ['ana'],
    result: null,
    names: {},
    remainingMs: null,
    commandId: null,
    ...change,
  };
}

/** A connected match, with the sockets it opened and the tickets it asked for. */
function setup() {
  const sockets: FakeSocket[] = [];
  let tickets = 0;
  const match = connectMatch({
    url: 'wss://example.test/matches/m/socket',
    getTicket: () => Promise.resolve(`t${String(++tickets)}`),
    openSocket: (url, protocols) => {
      const socket = new FakeSocket(url, protocols);
      sockets.push(socket);
      return socket;
    },
    random: () => 1,
  });
  const statuses: ConnectionStatus[] = [];
  match.onStatus((status) => statuses.push(status));
  const latest = () => {
    const socket = sockets.at(-1);
    if (socket === undefined) throw new Error('No socket yet.');
    return socket;
  };
  return { match, sockets, statuses, latest };
}

/** Lets the promise of the ticket settle. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a hosted match', () => {
  it('connects with a ticket as a subprotocol, and gives the renderer the first update', async () => {
    const { match, latest, statuses } = setup();
    await settle();
    const socket = latest();
    expect(socket.url).toBe('wss://example.test/matches/m/socket');
    expect(socket.protocols).toEqual([SOCKET_PROTOCOL, 'ticket.t1']);
    expect(match.status).toEqual({ state: 'connecting', attempt: 1 });

    socket.open();
    socket.push(update(3));
    expect(match.session.update?.revision).toBe(3);
    expect(match.status).toEqual({ state: 'open' });
    expect(statuses.map(({ state }) => state)).toEqual(['connecting', 'open']);
  });

  it('connects again for another seat, with a new ticket', async () => {
    const { match, sockets, latest } = setup();
    await settle();
    const before = latest();
    before.open();
    before.push(update(3));
    match.session.send({ type: 'MOVE' });
    // Two at once open only one more socket.
    match.reconnect();
    match.reconnect();
    await settle();
    expect(sockets).toHaveLength(2);
    expect(before.closedWith?.code).toBe(1000);
    const after = latest();
    expect(after.protocols).toContain('ticket.t3');
    after.open();
    // What the seat before has sent does not go out again.
    after.push(update(3, { playerId: 'ben' }));
    expect(after.sent).toEqual([]);
    expect(match.session.update?.playerId).toBe('ben');
    expect(match.status).toEqual({ state: 'open' });
    match.close();
    match.reconnect();
    await settle();
    expect(sockets).toHaveLength(2);
  });

  it('sends commands with the IDs of the session, and answers them', async () => {
    const { match, latest } = setup();
    await settle();
    const socket = latest();
    socket.open();
    socket.push(update(0));
    const first = match.session.send({ type: 'MOVE' });
    expect(socket.sent).toEqual([
      { type: 'command', revision: 0, commandId: first, command: { type: 'MOVE' } },
    ]);
    expect(match.session.pending).toEqual([first]);
    socket.push({
      type: 'refused',
      commandId: first,
      command: { type: 'MOVE' },
      refusal: { source: 'rules', code: 'NO', message: 'No.' },
    });
    expect(match.session.pending).toEqual([]);
    match.session.reportShown(0);
    expect(socket.sent.at(-1)).toEqual({ type: 'shown', revision: 0 });
  });

  it('connects again with a new ticket, and sends the open commands again with the same IDs', async () => {
    const { match, sockets, latest } = setup();
    await settle();
    latest().open();
    latest().push(update(4));
    const open = match.session.send({ type: 'MOVE' });
    latest().drop();
    expect(match.status).toEqual({ state: 'waiting', attempt: 1, retryInMs: 500 });

    // Sent while away: it waits.
    const away = match.session.send({ type: 'MOVE', away: true });
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets).toHaveLength(2);
    expect(latest().protocols).toEqual([SOCKET_PROTOCOL, 'ticket.t2']);
    latest().open();
    expect(latest().sent).toEqual([]);
    // The newest picture first, without events. The commands for revision 4 go out again.
    latest().push(update(4));
    expect(latest().sent).toEqual([
      { type: 'command', revision: 4, commandId: open, command: { type: 'MOVE' } },
      { type: 'command', revision: 4, commandId: away, command: { type: 'MOVE', away: true } },
    ]);
    expect(match.status).toEqual({ state: 'open' });
  });

  it('drops the open commands that a newer revision answered while it was away', async () => {
    const { match, latest } = setup();
    await settle();
    latest().open();
    latest().push(update(1));
    match.session.send({ type: 'MOVE' });
    latest().drop();
    await vi.advanceTimersByTimeAsync(500);
    latest().open();
    latest().push(update(2));
    expect(latest().sent).toEqual([]);
    expect(match.session.pending).toEqual([]);
    expect(match.session.update?.revision).toBe(2);
  });

  it('waits longer after each failure, up to the longest wait, and starts again after a success', async () => {
    const { match, latest } = setup();
    await settle();
    const waits: number[] = [];
    for (let failure = 0; failure < 6; failure++) {
      latest().drop();
      if (match.status.state !== 'waiting') throw new Error('Not waiting.');
      waits.push(match.status.retryInMs);
      await vi.advanceTimersByTimeAsync(match.status.retryInMs);
    }
    expect(waits).toEqual([500, 1000, 2000, 4000, 8000, 10_000]);
    latest().open();
    latest().push(update(0));
    latest().drop();
    expect(match.status).toEqual({ state: 'waiting', attempt: 1, retryInMs: 500 });
  });

  it('tries again when no ticket comes', async () => {
    const sockets: FakeSocket[] = [];
    let calls = 0;
    const match = connectMatch({
      url: 'wss://example.test/s',
      getTicket: () =>
        ++calls === 1 ? Promise.reject(new Error('Offline')) : Promise.resolve('t'),
      openSocket: (url, protocols) => {
        const socket = new FakeSocket(url, protocols);
        sockets.push(socket);
        return socket;
      },
      random: () => 1,
    });
    await settle();
    expect(match.status).toEqual({ state: 'waiting', attempt: 1, retryInMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets).toHaveLength(1);
  });

  it('stops for good when the server refuses the client, or the match is closed', async () => {
    const refused = setup();
    await settle();
    refused.latest().open();
    refused.latest().drop(1007);
    expect(refused.match.status).toEqual({
      state: 'closed',
      reason: 'The server did not understand a message of this client.',
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refused.sockets).toHaveLength(1);

    const closed = setup();
    await settle();
    closed.latest().open();
    closed.match.close();
    expect(closed.latest().closedWith).toEqual({ code: 1000, reason: 'The match was closed.' });
    expect(closed.match.status.state).toBe('closed');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(closed.sockets).toHaveLength(1);
  });

  it('stops when the server sends something that is not the protocol', async () => {
    const { match, latest } = setup();
    await settle();
    latest().open();
    latest().pushRaw('not json');
    expect(match.status.state).toBe('closed');
    expect(latest().closedWith?.code).toBe(1000);
    expect(match.session.update).toBeNull();
  });
});

describe('the connection for the player', () => {
  it('has words for each state, and none while all is well', () => {
    expect(describeConnection({ state: 'open' })).toBeNull();
    expect(describeConnection({ state: 'connecting', attempt: 1 })).toBe('Connecting…');
    expect(describeConnection({ state: 'connecting', attempt: 2 })).toBe('Connecting again…');
    expect(describeConnection({ state: 'waiting', attempt: 1, retryInMs: 1500 })).toBe(
      'Connection lost. Trying again in 2 s.',
    );
    expect(describeConnection({ state: 'closed', reason: 'The match was closed.' })).toBe(
      'Disconnected. The match was closed.',
    );
  });

  it('shows the state in an element', async () => {
    const attributes = new Map<string, string>();
    const element = {
      dataset: {} as Record<string, string>,
      textContent: '',
      hidden: false,
      setAttribute: (name: string, value: string) => attributes.set(name, value),
    };
    const { match, latest } = setup();
    showConnection(element as unknown as HTMLElement, match);
    expect(attributes.get('role')).toBe('status');
    expect(element).toMatchObject({ textContent: 'Connecting…', hidden: false });
    await settle();
    latest().open();
    latest().push(update(0));
    expect(element).toMatchObject({ textContent: '', hidden: true });
    expect(element.dataset.connection).toBe('open');
  });
});
