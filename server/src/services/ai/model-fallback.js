import { errorStatus } from '../../utils/text.js';

export function shouldFallbackGeminiModel(error) {
  const status = errorStatus(error);
  if (status === 503) return true;

  const message = String(error?.message || '');
  return [400, 403, 404].includes(status) &&
    /models?\b/i.test(message) &&
    /not found|not available|not supported|unsupported|not enabled|does not exist/i.test(message);
}

export async function runWithModelFallback(run, models, shouldFallback) {
  let lastError;
  for (let i = 0; i < models.length; i++) {
    try {
      return await run(models[i]);
    } catch (error) {
      lastError = error;
      if (i === models.length - 1 || !shouldFallback(error)) throw error;
    }
  }
  throw lastError;
}
