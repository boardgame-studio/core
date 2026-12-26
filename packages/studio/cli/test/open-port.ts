import { connect } from 'node:http2';
import { type AddressInfo, createServer } from 'node:net';
import type { Duplex } from 'node:stream';
import { onTestFinished } from 'vitest';

/** Holds the port, as the app does, and passes each connection through the channel. */
export async function openPort(channel: Duplex): Promise<number> {
  const session = connect('http://game', {
    createConnection: () => channel,
    maxSessionMemory: 1000,
  });
  session.on('error', () => undefined);
  const server = createServer((socket) => {
    if (session.destroyed) {
      socket.destroy();
      return;
    }
    const stream = session.request({ ':method': 'CONNECT', ':authority': 'game' });
    stream.on('error', () => socket.destroy());
    socket.on('error', () => {
      stream.close();
    });
    socket.pipe(stream).pipe(socket);
  });
  onTestFinished(() => {
    session.destroy();
    server.close();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}
