import { defineRenderer, type TerminalHost } from '@boardgame-studio/renderer-protocol';
import { describe, expect, it } from 'vitest';
import { checkTerminalRenderer, startTerminalRenderer } from '../src/index.js';

interface View {
  readonly count: number;
}
interface Command {
  readonly type: 'ADD';
  readonly amount: number;
}

/** Writes the count, and sends the number that the player types when it may add. */
const counter = defineRenderer<View, Command, never, TerminalHost>({
  start(host, session) {
    const remove = session.onMessage((message) => {
      if (message.type === 'refused') {
        host.write(`Refused: ${message.refusal.message}\n`);
        return;
      }
      host.write(`Count: ${String(message.view.count)}\n`);
      session.reportShown(message.revision);
      if (message.actions.length === 0) return;
      void host.readLine().then((line) => {
        if (line !== null) session.send({ type: 'ADD', amount: Number(line) });
      });
    });
    return Promise.resolve({
      stop() {
        remove();
        return Promise.resolve();
      },
    });
  },
});

const ACTIONS: Command[] = [{ type: 'ADD', amount: 1 }];

describe('startTerminalRenderer', () => {
  it('types lines, keeps the output, and finds commands that were not offered', async () => {
    const harness = await startTerminalRenderer(counter);
    await harness.update({ view: { count: 0 }, actions: ACTIONS });
    await harness.waitForInput();
    harness.type('1');
    expect(await harness.nextCommand()).toEqual({ type: 'ADD', amount: 1 });
    await harness.update({ view: { count: 1 }, actions: ACTIONS });
    harness.type('5');
    await harness.nextCommand();
    expect(harness.illegalCommands).toEqual([{ type: 'ADD', amount: 5 }]);
    expect(harness.output).toBe('Count: 0\nCount: 1\n');
    expect(harness.shown).toEqual([0, 1]);
    await harness.stop();
  });

  it('keeps a line that is typed before the renderer asks', async () => {
    const harness = await startTerminalRenderer(counter);
    harness.type('1');
    // The renderer reads the line as soon as it asks, so the command comes during the update.
    const sent = harness.nextCommand();
    await harness.update({ view: { count: 0 }, actions: ACTIONS });
    expect(await sent).toEqual({ type: 'ADD', amount: 1 });
    await harness.stop();
  });

  it('ends a question with null when the renderer stops', async () => {
    const answers: (string | null)[] = [];
    const asker = defineRenderer<View, Command, never, TerminalHost>({
      start(host, session) {
        session.onMessage((message) => {
          if (message.type === 'update') session.reportShown(message.revision);
          void host.readLine().then((line) => answers.push(line));
        });
        return Promise.resolve({ stop: () => Promise.resolve() });
      },
    });
    const harness = await startTerminalRenderer(asker);
    await harness.update({ view: { count: 0 } });
    await harness.waitForInput();
    await harness.stop();
    expect(answers).toEqual([null]);
  });
});

describe('checkTerminalRenderer', () => {
  it('accepts a renderer that answers every message', async () => {
    await checkTerminalRenderer(counter, [
      { view: { count: 0 }, actions: ACTIONS },
      { view: { count: 1 }, actions: ACTIONS },
    ]);
  });

  it('rejects a renderer that does not report an update as shown', async () => {
    const silent = defineRenderer<View, Command, never, TerminalHost>({
      start: () => Promise.resolve({ stop: () => Promise.resolve() }),
    });
    await expect(
      checkTerminalRenderer(silent, [{ view: { count: 0 } }], { shownTimeout: 50 }),
    ).rejects.toThrow('The renderer did not report revision 0 as shown.');
  });

  it('rejects a renderer that reports an error', async () => {
    const failing = defineRenderer<View, Command, never, TerminalHost>({
      start(host, session) {
        session.onMessage((message) => {
          if (message.type !== 'update') return;
          host.reportError(new Error('Broken.'));
          session.reportShown(message.revision);
        });
        return Promise.resolve({ stop: () => Promise.resolve() });
      },
    });
    await expect(checkTerminalRenderer(failing, [{ view: { count: 0 } }])).rejects.toThrow(
      'The renderer reported an error.',
    );
  });
});
