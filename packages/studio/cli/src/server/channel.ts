import type { Server } from 'node:http';
import { performServerHandshake } from 'node:http2';
import { type Duplex, duplexPair } from 'node:stream';

/** More than the pages of a game open at the same time. */
const MOST_CONNECTIONS = 1000;
/** In bytes. How much a connection sends before the other side has read it. */
const WINDOW = 1024 * 1024;
/** In megabytes. With the usual 10, a game with many large files loses some of its connections. */
const MOST_MEMORY = 1000;

/**
 * Gives a server its connections through one channel, so that it needs no port. Each stream of
 * HTTP/2 is one connection, with whatever a browser says in it, also a websocket.
 */
export function acceptConnections(server: Server, channel: Duplex): { close(): void } {
  const session = performServerHandshake(channel, {
    maxSessionMemory: MOST_MEMORY,
    settings: { maxConcurrentStreams: MOST_CONNECTIONS, initialWindowSize: WINDOW },
  });
  session.on('error', () => undefined);
  session.on('stream', (stream) => {
    // The server writes text, which a stream of HTTP/2 damages. A pair passes bytes only.
    const [connection, end] = duplexPair();
    stream.on('error', () => end.destroy());
    stream.on('close', () => end.destroy());
    end.on('error', () => {
      stream.close();
    });
    end.on('close', () => {
      stream.close();
    });
    stream.respond({ ':status': 200 });
    end.pipe(stream).pipe(end);
    server.emit('connection', connection);
  });
  return {
    close: () => {
      session.destroy();
    },
  };
}
