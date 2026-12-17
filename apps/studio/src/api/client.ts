import {
  API_PATH,
  type ApiError,
  type ProjectInfo,
  type SaveInfo,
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

const getSavePath = (name: string) => `saves/${encodeURIComponent(name)}`;

export const api = {
  getProject: () => request('GET', 'project') as Promise<ProjectInfo>,
  listSaves: () => request('GET', 'saves') as Promise<SaveInfo[]>,
  readSave: (name: string) => request('GET', getSavePath(name)),
  writeSave: async (name: string, content: object): Promise<void> => {
    await request('PUT', getSavePath(name), content);
  },
  deleteSave: async (name: string): Promise<void> => {
    await request('DELETE', getSavePath(name));
  },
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
