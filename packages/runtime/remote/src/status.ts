import type { ConnectionStatus, RemoteMatch } from './connect.js';

/** Words for a player about the connection, or `null` when all is well and nothing needs saying. */
export function describeConnection(status: ConnectionStatus): string | null {
  switch (status.state) {
    case 'open':
      return null;
    case 'connecting':
      return status.attempt === 1 ? 'Connecting…' : 'Connecting again…';
    case 'waiting':
      return `Connection lost. Trying again in ${String(Math.max(1, Math.ceil(status.retryInMs / 1000)))} s.`;
    case 'closed':
      return `Disconnected. ${status.reason}`;
  }
}

/**
 * Shows the connection in an element, such as a small bar above the game. The element gets the
 * words of `describeConnection`, is hidden while all is well, and has `data-connection` set to the
 * state, for styles. Screen readers hear each change. Returns a function that stops it.
 */
export function showConnection(
  element: HTMLElement,
  match: Pick<RemoteMatch, 'onStatus'>,
): () => void {
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  return match.onStatus((status) => {
    const text = describeConnection(status);
    element.dataset.connection = status.state;
    element.textContent = text ?? '';
    element.hidden = text === null;
  });
}
