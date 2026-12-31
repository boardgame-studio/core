import { createContext, use } from 'react';
import {
  API_PATH,
  getGameApi,
  type GuideText,
  type MatchInfo,
  type MatchNumbers,
  type ApiError,
  type BuildInfo,
  type BuildPlayers,
  type ProjectInfo,
  type SaveInfo,
  type SettingsInfo,
  type ServerEvent,
  type SimulationInfo,
  type SimulationResult,
} from '@boardgame-studio/studio-protocol';

/** Sends a request to the local server. Throws an error with a message for the developer. */
export async function request(method: string, path: string, body?: unknown): Promise<unknown> {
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
    throw new Error('The local server does not answer. Is it still running?');
  }
  const text = await response.text();
  const content: unknown = text === '' ? null : JSON.parse(text);
  if (!response.ok) throw new Error((content as ApiError).message);
  return content;
}

/** Names a kept match. */
export type SaveKey = Pick<SaveInfo, 'version' | 'name'>;

/** Reads and writes the matches of one kind. */
function createStore(base: string) {
  const pathOf = ({ version, name }: SaveKey) => `${base}/${version}/${encodeURIComponent(name)}`;
  return {
    read: (key: SaveKey) => request('GET', pathOf(key)),
    /** Plays it again, so it can take a moment. */
    measure: (key: SaveKey) => request('GET', `${pathOf(key)}/numbers`) as Promise<MatchNumbers>,
    write: async (key: SaveKey, content: object): Promise<void> => {
      await request('PUT', pathOf(key), content);
    },
    delete: async (key: SaveKey): Promise<void> => {
      await request('DELETE', pathOf(key));
    },
  };
}

/** The settings of the local server. */
export const readSettings = () => request('GET', 'settings') as Promise<SettingsInfo>;

/** The builds of a game on this computer, the newest first. */
export const listBuilds = (id: string) =>
  request('GET', `${getGameApi(id).slice(API_PATH.length)}builds`) as Promise<BuildInfo[]>;

/**
 * The API of one game. `played` is the id of what the Studio plays: the game itself, or one of its
 * builds. The matches belong to the game, so all of them see the same ones.
 */
export function createGameApi(id: string, played: string) {
  const base = getGameApi(played).slice(API_PATH.length);
  const own = getGameApi(id).slice(API_PATH.length);
  const simulationOf = ({ version, name }: SaveKey) =>
    `${own}simulations/${version}/${encodeURIComponent(name)}`;
  return {
    getProject: () => request('GET', `${base}project`) as Promise<ProjectInfo>,
    readGuide: (index: number) => request('GET', `${base}guides/${index}`) as Promise<GuideText>,
    /** The JSON of `analytics.json` of the game, or `null`. */
    readAnalytics: () => request('GET', `${own}analytics`),
    /** Who can play a build. It takes a moment, and a game with an older core does not know it. */
    describeBuild: (version: string) =>
      request('GET', `${own}builds/${encodeURIComponent(version)}`) as Promise<BuildPlayers>,
    /** The address of the file of an image asset, for the images of the guides. */
    getAssetUrl: (asset: string) => `${getGameApi(played)}assets/${encodeURIComponent(asset)}`,
    saves: {
      ...createStore(`${own}saves`),
      list: () => request('GET', `${own}saves`) as Promise<MatchInfo[]>,
    },
    playtests: {
      ...createStore(`${own}playtests`),
      list: () => request('GET', `${own}playtests`) as Promise<MatchInfo[]>,
    },
    simulations: {
      list: () => request('GET', `${own}simulations`) as Promise<SimulationInfo[]>,
      read: (key: SaveKey) => request('GET', simulationOf(key)) as Promise<SimulationResult>,
      /** Plays a match of it again, by its number from 0, and gives it as the file of a match. */
      playAgain: (key: SaveKey, index: number) =>
        request('GET', `${simulationOf(key)}/matches/${index}`),
      /** An empty name takes it away. */
      rename: async (key: SaveKey, title: string): Promise<void> => {
        await request('PATCH', simulationOf(key), { title });
      },
      delete: async (key: SaveKey): Promise<void> => {
        await request('DELETE', simulationOf(key));
      },
    },
    /** Reports changes of the project and of jobs. Returns a function that stops it. */
    watch: (onEvent: (event: ServerEvent) => void): (() => void) => {
      const source = new EventSource(`${getGameApi(played)}events`);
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
