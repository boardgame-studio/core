import { defineRenderer, type BrowserHost } from '@boardgame-studio/renderer-protocol';
import { describe, expect, it } from 'vitest';
import { checkRenderer } from '../../src/index.js';

/** Writes the view, and the events when `fromEvents` is set. Announcements may always use events. */
function createRenderer(fromEvents: boolean) {
  return defineRenderer<string, never, string, BrowserHost>({
    start: (host, session) => {
      const picture = document.createElement('p');
      const announcement = document.createElement('div');
      announcement.setAttribute('aria-live', 'polite');
      host.element.append(picture, announcement);
      const remove = session.onMessage((message) => {
        if (message.type !== 'update') return;
        picture.textContent = fromEvents
          ? [message.view, ...message.events].join(' ')
          : message.view;
        announcement.textContent = message.events.join(' ');
        session.reportShown(message.revision);
      });
      return Promise.resolve({
        stop: () => {
          remove();
          picture.remove();
          announcement.remove();
          return Promise.resolve();
        },
      });
    },
  });
}

const updates = [{ view: 'start' }, { view: 'after', events: ['Ana moved.'] }];

describe('the check that every update is a snapshot', () => {
  it('passes a renderer that draws from the view, and announces the events', async () => {
    await checkRenderer(createRenderer(false), updates);
  });

  it('fails a renderer that draws the events', async () => {
    await expect(checkRenderer(createRenderer(true), updates)).rejects.toThrow(
      /other text for an update without its events/,
    );
  });
});
