import { errorStatus, sleep } from '../../utils/text.js';

function retryDelay(error, attempt) {
  const header = error.response?.headers?.['retry-after'];
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 10000);
  const date = Date.parse(header || '');
  if (Number.isFinite(date) && date > Date.now()) return Math.min(date - Date.now(), 10000);
  return Math.min(500 * (2 ** attempt), 4000);
}

export function safeProviderError(name, error) {
  const status = errorStatus(error);
  let message;
  if (status === 401 || status === 403) message = `${name} rejected the API credentials (HTTP ${status})`;
  else if (status === 429) message = `${name} rate limit reached (HTTP 429)`;
  else if (status) message = `${name} request failed (HTTP ${status})`;
  else if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') message = `${name} request timed out`;
  else message = `${name} request failed due to a network or response error`;
  const safeError = new Error(message);
  if (error?.code) safeError.code = error.code;
  if (status) safeError.status = status;
  safeError.providerSafe = true;
  return safeError;
}

export async function requestProvider(name, request, tries = 2) {
  let lastError;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      return await request();
    } catch (error) {
      lastError = error;
      const status = errorStatus(error);
      const retryable = status === 429 || status >= 500 || !status;
      if (!retryable || attempt === tries - 1) break;
      await sleep(retryDelay(error, attempt));
    }
  }
  throw safeProviderError(name, lastError);
}
