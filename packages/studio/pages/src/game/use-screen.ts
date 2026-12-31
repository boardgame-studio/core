import { useSyncExternalStore } from 'react';
import { DEFAULT_SCREEN, type Screen } from './screens.js';

const KEY = 'bgs:screen';
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = (): Screen => localStorage.getItem(KEY) ?? DEFAULT_SCREEN;
const change = (screen: Screen): void => {
  localStorage.setItem(KEY, screen);
  for (const listener of listeners) listener();
};

/** The screen of the preview. The browser remembers it for the next match. */
export function useScreen(): [Screen, (screen: Screen) => void] {
  return [useSyncExternalStore(subscribe, read, () => DEFAULT_SCREEN), change];
}
