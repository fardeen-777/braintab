import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { del, get, set } from 'idb-keyval';

export const PERSIST_KEY = 'braintab-cache';
const WEEK = 7 * 24 * 3600_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: WEEK,          // must be >= persist maxAge so cached data survives restarts
      staleTime: 30_000,     // show cached data instantly, refresh quietly in the background
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

export const persister = createAsyncStoragePersister({
  storage: { getItem: get, setItem: set, removeItem: del },
  key: PERSIST_KEY,
  throttleTime: 500,
});

export const persistOptions = { persister, maxAge: WEEK, buster: 'v1' };
