import { request as send, type IncomingMessage, type ServerResponse } from 'node:http';
import { connect } from 'node:net';
import type { Duplex } from 'node:stream';

/** The servers of the games listen only here. */
export const GAME_SERVER_HOST = '127.0.0.1';

/**
 * Sends a request to the server of a game, and its answer back. The host header stays, so the server
 * knows which name the browser used. Streams, such as server events, pass as they come.
 */
export function forwardRequest(
  request: IncomingMessage,
  response: ServerResponse,
  port: number,
  path = request.url ?? '/',
): Promise<void> {
  return new Promise((resolve) => {
    const outgoing = send(
      { host: GAME_SERVER_HOST, port, method: request.method, path, headers: request.headers },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
        answer.on('end', resolve);
      },
    );
    outgoing.on('error', () => {
      if (response.headersSent) response.destroy();
      else
        response.writeHead(502, { 'content-type': 'text/plain' }).end('The game does not answer.');
      resolve();
    });
    // The browser stopped waiting, for example for a stream of events.
    response.on('close', () => {
      outgoing.destroy();
      resolve();
    });
    request.pipe(outgoing);
  });
}

/** Connects a websocket, such as the one that loads the game again after a change. */
export function forwardUpgrade(
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  port: number,
): void {
  const target = connect(port, GAME_SERVER_HOST, () => {
    const lines = [`${request.method ?? 'GET'} ${request.url ?? '/'} HTTP/${request.httpVersion}`];
    const { rawHeaders } = request;
    for (let index = 0; index < rawHeaders.length; index += 2) {
      lines.push(`${rawHeaders[index] ?? ''}: ${rawHeaders[index + 1] ?? ''}`);
    }
    target.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length > 0) target.write(head);
    target.pipe(socket);
    socket.pipe(target);
  });
  const close = () => {
    target.destroy();
    socket.destroy();
  };
  target.on('error', close);
  target.on('close', close);
  socket.on('error', close);
  socket.on('close', close);
}
