import { useSyncExternalStore } from 'react';
import { getDataVersion, getRefreshVersion, getVersion, subscribe } from '../core/store';

/** Re-render whenever anything in `app` changed (tab, range, access, loading). Read `app` directly afterwards. */
export const useShell = () => useSyncExternalStore(subscribe, getVersion);
export const useDataVersion = () => useSyncExternalStore(subscribe, getDataVersion);
export const useRefreshVersion = () => useSyncExternalStore(subscribe, getRefreshVersion);

/** A store from core/ui (status line, toast). */
export function useStore<T>(store: { get(): T; subscribe(fn: () => void): () => void }): T {
  return useSyncExternalStore(store.subscribe, store.get);
}
