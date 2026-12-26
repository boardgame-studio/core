import { createServer, get } from 'node:http';
import { duplexPair } from 'node:stream';
import { expect, it, onTestFinished } from 'vitest';
import { acceptConnections } from '../src/server/channel.js';
import { openPort } from './open-port.js';

it('loses no connection when a page loads many large files at once', async () => {
  const file = Buffer.alloc(400_000, 'x');
  const server = createServer((_request, response) => {
    setTimeout(() => response.end(file), Math.random() * 20);
  });
  const [channel, end] = duplexPair();
  const connections = acceptConnections(server, channel);
  onTestFinished(() => {
    connections.close();
  });
  const port = await openPort(end);
  const load = () =>
    new Promise<number>((resolve, reject) => {
      get({ host: '127.0.0.1', port, agent: false }, (response) => {
        let size = 0;
        response.on('data', (data: Buffer) => (size += data.length));
        response.on('end', () => {
          resolve(size);
        });
        response.on('error', reject);
      }).on('error', reject);
    });
  const sizes = await Promise.all(Array.from({ length: 200 }, load));
  expect(new Set(sizes)).toEqual(new Set([file.length]));
});
