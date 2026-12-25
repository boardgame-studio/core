import type {
  AddFolderRequest,
  AiProvider,
  KeyRequest,
  LibraryFolder,
  LocalSettings,
  SettingsInfo,
} from '@boardgame-studio/studio-protocol';
import { request } from '@boardgame-studio/studio-pages';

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
