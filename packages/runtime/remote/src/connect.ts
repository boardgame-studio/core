import {
  createSession,
  hostMessageSchema,
  RENDERER_PROTOCOL_VERSION,
  type HostMessage,
  type RendererMessage,
  type RendererSession,
  type SendCommand,
} from '@boardgame-studio/renderer-protocol';

/** The subprotocol of a match socket: the renderer protocol, as JSON text. */
export const SOCKET_PROTOCOL = `bgs.${String(RENDERER_PROTOCOL_VERSION)}`;

/** Where the connection to a hosted match stands. */
export type ConnectionStatus =
  /** Asking for a ticket, or opening the socket. `attempt` counts from 1 since the last success. */
  | { readonly state: 'connecting'; readonly attempt: number }
  /** The socket is open and the newest update has arrived. */
  | { readonly state: 'open' }
  /** The connection was lost. It tries again after `retryInMs`. */
  | { readonly state: 'waiting'; readonly attempt: number; readonly retryInMs: number }
  /** It does not try again: the match was closed, or the server refused the client. */
  | { readonly state: 'closed'; readonly reason: string };

/** The part of the browser's `WebSocket` that the client uses, so that tests can give their own. */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'open' | 'error', listener: () => void): void;
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void;
  addEventListener(
    type: 'close',
    listener: (event: { readonly code: number; readonly reason: string }) => void,
  ): void;
}

export type SocketFactory = (url: string, protocols: readonly string[]) => SocketLike;

export interface ConnectOptions {
  /** The socket of the match, such as `wss://example.com/matches/<match>/socket`. */
  readonly url: string;
  /**
   * Gives a ticket for this player and match. It is called before every connection, because a
   * ticket lasts only a short time. The ticket travels as a subprotocol, never in the URL.
   */
  readonly getTicket: () => Promise<string>;
  /** The wait before the first retry, in milliseconds. It doubles up to `maxRetryMs`. */
  readonly firstRetryMs?: number;
  readonly maxRetryMs?: number;
  /** Opens a socket. The default is the global `WebSocket`. */
  readonly openSocket?: SocketFactory;
  /** For the jitter of the retries. The default is `Math.random`. */
  readonly random?: () => number;
}

/** A hosted match, as the player's renderer sees it. */
export interface RemoteMatch<View = unknown, Command = unknown, Event = unknown> {
  /** Give this to the renderer. It keeps the last update that the server confirmed. */
  readonly session: RendererSession<View, Command, Event>;
  readonly status: ConnectionStatus;
  /** Calls the listener with the status now and after every change. Returns a function to stop. */
  readonly onStatus: (listener: (status: ConnectionStatus) => void) => () => void;
  /**
   * Opens a new connection with a new ticket, such as for another seat of the same person. Commands
   * without an answer are dropped, since they were of the seat before.
   */
  readonly reconnect: () => void;
  /** Closes the socket for good. */
  readonly close: () => void;
}

/**
 * Close codes that a new connection would not fix: the server refused what the client sent. The
 * client stops instead of trying again forever.
 */
const FINAL_CODES: Readonly<Record<number, string>> = {
  1003: 'The server takes only text messages.',
  1007: 'The server did not understand a message of this client.',
  1008: 'The server refused this client.',
  1009: 'A message of this client was too large.',
};

const OPEN = 1;

/**
 * Connects the renderer of one player to a hosted match. The match runs on a server; the renderer
 * gets the same session as in a local match, so it needs no change.
 *
 * - After every connection, the server sends the newest update first. A picture without events is
 *   complete (docs/decisions/clients.md), so a reconnect restores the right view.
 * - A lost connection is opened again, with a new ticket, after a wait that doubles each time.
 * - Commands that the server has not answered are sent again with the same IDs after a reconnect.
 *   The server applies a command ID once, and a newer revision answers every older command.
 */
export function connectMatch<View = unknown, Command = unknown, Event = unknown>(
  options: ConnectOptions,
): RemoteMatch<View, Command, Event> {
  const {
    url,
    getTicket,
    firstRetryMs = 500,
    maxRetryMs = 10_000,
    random = Math.random,
    openSocket = (address: string, protocols: readonly string[]) =>
      new WebSocket(address, [...protocols]),
  } = options;

  const listeners = new Set<(status: ConnectionStatus) => void>();
  /** The commands without an answer, oldest first, so that they can be sent again. */
  let unanswered: readonly SendCommand<Command>[] = [];
  let socket: SocketLike | null = null;
  /** The socket is open and its first update has arrived. */
  let ready = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let status: ConnectionStatus = { state: 'connecting', attempt: 1 };
  let stopped = false;
  /** Counts the tries to connect, so that only the newest one opens a socket. */
  let round = 0;
  // Read after an await, where another call may have stopped the match.
  const isStopped = () => stopped;

  const setStatus = (next: ConnectionStatus) => {
    status = next;
    for (const listener of [...listeners]) listener(next);
  };

  const transmit = (message: RendererMessage<Command>) => {
    if (socket !== null && ready && socket.readyState === OPEN)
      socket.send(JSON.stringify(message));
  };

  const link = createSession<View, Command, Event>((message) => {
    // A command waits for an answer, also while the connection is away; a `shown` is only a hint.
    if (message.type === 'command') unanswered = [...unanswered, message];
    transmit(message);
  });

  const receive = (message: HostMessage<View, Command, Event>) => {
    if (message.type === 'update') {
      unanswered = unanswered.filter(
        ({ commandId, revision }) =>
          commandId !== message.commandId && revision >= message.revision,
      );
    } else {
      unanswered = unanswered.filter(({ commandId }) => commandId !== message.commandId);
    }
    link.deliver(message);
  };

  const stop = (reason: string) => {
    stopped = true;
    clearTimeout(timer);
    const current = socket;
    socket = null;
    ready = false;
    current?.close(1000, reason);
    setStatus({ state: 'closed', reason });
  };

  const retry = () => {
    if (stopped) return;
    socket = null;
    ready = false;
    attempt += 1;
    const base = Math.min(maxRetryMs, firstRetryMs * 2 ** (attempt - 1));
    // Between half and all of the wait, so that many players do not return at the same moment.
    const retryInMs = Math.round(base * (0.5 + random() / 2));
    setStatus({ state: 'waiting', attempt, retryInMs });
    timer = setTimeout(() => void connect(), retryInMs);
  };

  const connect = async () => {
    if (stopped) return;
    clearTimeout(timer);
    setStatus({ state: 'connecting', attempt: attempt + 1 });
    const mine = ++round;
    const isOld = () => isStopped() || mine !== round;
    let ticket: string;
    try {
      ticket = await getTicket();
    } catch {
      if (!isOld()) retry();
      return;
    }
    if (isOld()) return;
    let opened: SocketLike;
    try {
      opened = openSocket(url, [SOCKET_PROTOCOL, `ticket.${ticket}`]);
    } catch {
      retry();
      return;
    }
    socket = opened;
    opened.addEventListener('message', ({ data }) => {
      if (socket !== opened) return;
      const checked =
        typeof data === 'string' ? hostMessageSchema.safeParse(parseJson(data)) : null;
      if (checked?.success !== true) {
        stop('The server sent a message that is not of the renderer protocol.');
        return;
      }
      const message = checked.data as HostMessage<View, Command, Event>;
      receive(message);
      if (!ready && message.type === 'update') {
        ready = true;
        attempt = 0;
        setStatus({ state: 'open' });
        // The commands that are still open were for this revision: the server applies each once.
        for (const command of unanswered) transmit(command);
      }
    });
    opened.addEventListener('close', ({ code }) => {
      if (socket !== opened) return;
      const final = FINAL_CODES[code];
      if (final !== undefined) stop(final);
      else retry();
    });
  };

  // A browser knows when the network returns: then waiting is pointless.
  const online = () => {
    if (status.state === 'waiting') void connect();
  };
  // Not every runtime has window events: Node.js has none.
  const events = globalThis as Partial<Pick<Window, 'addEventListener' | 'removeEventListener'>>;
  events.addEventListener?.('online', online);

  void connect();

  return {
    session: link.session,
    get status() {
      return status;
    },
    onStatus: (listener) => {
      listeners.add(listener);
      listener(status);
      return () => {
        listeners.delete(listener);
      };
    },
    reconnect: () => {
      if (stopped) return;
      const current = socket;
      socket = null;
      ready = false;
      attempt = 0;
      unanswered = [];
      current?.close(1000, 'Another connection follows.');
      void connect();
    },
    close: () => {
      events.removeEventListener?.('online', online);
      if (!stopped) stop('The match was closed.');
    },
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
