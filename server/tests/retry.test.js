import assert from 'node:assert/strict';
import test from 'node:test';
import { errorStatus, withRetry } from '../src/utils/text.js';
import { safeProviderError } from '../src/services/job-sources/provider-request.js';

test('reads provider status codes from serialized API errors', () => {
  assert.equal(errorStatus(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}')), 503);
});

test('retries transient provider errors using the direct status property', async () => {
  let attempts = 0;
  const result = await withRetry(async () => {
    attempts++;
    if (attempts === 1) throw Object.assign(new Error('temporarily unavailable'), { status: 503 });
    return 'ok';
  }, { tries: 2, base: 0 });

  assert.equal(result, 'ok');
  assert.equal(attempts, 2);
});

test('does not retry permanent client errors', async () => {
  let attempts = 0;
  await assert.rejects(withRetry(async () => {
    attempts++;
    throw Object.assign(new Error('bad request'), { status: 400 });
  }, { tries: 3, base: 0 }), /bad request/);

  assert.equal(attempts, 1);
});

test('preserves safe provider error code and status for diagnostics', () => {
  const error = safeProviderError('Bright Data', Object.assign(new Error('request failed'), {
    code: 'ERR_BAD_RESPONSE',
    response: { status: 503 },
  }));

  assert.equal(error.code, 'ERR_BAD_RESPONSE');
  assert.equal(error.status, 503);
  assert.equal(error.providerSafe, true);
  assert.equal(error.message, 'Bright Data request failed (HTTP 503)');
});
