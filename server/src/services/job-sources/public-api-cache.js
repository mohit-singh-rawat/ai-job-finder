const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

export function fetchCachedPublicData(key, fetcher) {
  const cached = cache.get(key);
  if (cached?.expiresAt > Date.now() && cached.value !== undefined) {
    return Promise.resolve(cached.value);
  }
  if (cached?.pending) return cached.pending;

  const pending = fetcher().then(
    (value) => {
      cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
      return value;
    },
    (error) => {
      cache.delete(key);
      throw error;
    },
  );
  cache.set(key, { pending, expiresAt: 0 });
  return pending;
}
