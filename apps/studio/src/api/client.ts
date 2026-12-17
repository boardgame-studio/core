import {
  API_PATH,
  type ApiError,
  type ProjectInfo,
  type ServerEvent,
} from '@boardgame-studio/studio-protocol';

/** Sends a request to the local server. Throws an error with a message for the developer. */
async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API_PATH}${path}`, {
      method,
      ...(body !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new Error('The local server does not answer. Is "bgs dev" still running?');
  }
  const text = await response.text();
  const content: unknown = text === '' ? null : JSON.parse(text);
  if (!response.ok) throw new Error((content as ApiError).message);
  return content;
}

export const api = {
  getProject: () => request('GET', 'project') as Promise<ProjectInfo>,
};

/** Reports changes of the project and of jobs. Returns a function that stops it. */
export function watchServer(onEvent: (event: ServerEvent) => void): () => void {
  const source = new EventSource(`${API_PATH}events`);
  source.addEventListener('message', ({ data }) => {
    onEvent(JSON.parse(data as string) as ServerEvent);
  });
  return () => {
    source.close();
  };
}
