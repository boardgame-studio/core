import { createContext, use } from 'react';
import {
  API_PATH,
  getGameApi,
  type AddFolderRequest,
  type GuideText,
  type ApiError,
  type AiProvider,
  type KeyRequest,
  type LocalSettings,
  type SettingsInfo,
  type LibraryFolder,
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
    throw new Error(
      'The local server does not answer. Is the Studio still running in the terminal?',
    );
  }
  const text = await response.text();
  const content: unknown = text === '' ? null : JSON.parse(text);
  if (!response.ok) throw new Error((content as ApiError).message);
  return content;
}

const getSavePath = (name: string) => `saves/${encodeURIComponent(name)}`;

/** The list of all games. */
export const libraryApi = {
  readLibrary: () => request('GET', 'library') as Promise<LibraryFolder[]>,
  addFolder: async (folder: string): Promise<void> => {
    await request('POST', 'library', { folder } satisfies AddFolderRequest);
  },
  removeFolder: async (folder: string): Promise<void> => {
    await request('DELETE', `library/${encodeURIComponent(folder)}`);
  },
};

/** The settings of the local server. Keys go there, and never come back. */
export const settingsApi = {
  read: () => request('GET', 'settings') as Promise<SettingsInfo>,
  change: (change: Partial<LocalSettings>) =>
    request('PUT', 'settings', change) as Promise<SettingsInfo>,
  setKey: async (provider: AiProvider, key: string): Promise<void> => {
    await request('PUT', `keys/${provider}`, { key } satisfies KeyRequest);
  },
  removeKey: async (provider: AiProvider): Promise<void> => {
    await request('DELETE', `keys/${provider}`);
  },
};

/** The API of one game. */
export function createGameApi(id: string) {
  const base = getGameApi(id).slice(API_PATH.length);
  return {
    getProject: () => request('GET', `${base}project`) as Promise<ProjectInfo>,
    readGuide: (index: number) => request('GET', `${base}guides/${index}`) as Promise<GuideText>,
    /** The address of the file of an image asset, for the images of the guides. */
    getAssetUrl: (asset: string) => `${getGameApi(id)}assets/${encodeURIComponent(asset)}`,
    listSaves: () => request('GET', `${base}saves`) as Promise<SaveInfo[]>,
    readSave: (name: string) => request('GET', `${base}${getSavePath(name)}`),
    writeSave: async (name: string, content: object): Promise<void> => {
      await request('PUT', `${base}${getSavePath(name)}`, content);
    },
    deleteSave: async (name: string): Promise<void> => {
      await request('DELETE', `${base}${getSavePath(name)}`);
    },
    /** Reports changes of the project and of jobs. Returns a function that stops it. */
    watch: (onEvent: (event: ServerEvent) => void): (() => void) => {
      const source = new EventSource(`${getGameApi(id)}events`);
      source.addEventListener('message', ({ data }) => {
        onEvent(JSON.parse(data as string) as ServerEvent);
      });
      return () => {
        source.close();
      };
    },
  };
}

export type GameApi = ReturnType<typeof createGameApi>;

export const GameApiContext = createContext<GameApi | null>(null);

/** The API of the game that the Studio shows. */
export function useGameApi(): GameApi {
  const api = use(GameApiContext);
  if (!api) throw new Error('There is no game.');
  return api;
}
