import assert from 'node:assert/strict';
import test from 'node:test';
import { runWithModelFallback, shouldFallbackGeminiModel } from '../src/services/ai/model-fallback.js';

test('uses the next model after the primary reports a temporary outage', async () => {
  const tried = [];
  const result = await runWithModelFallback(async (model) => {
    tried.push(model);
    if (model === 'primary') throw Object.assign(new Error('unavailable'), { status: 503 });
    return 'ok';
  }, ['primary', 'fallback'], (error) => error.status === 503);

  assert.equal(result, 'ok');
  assert.deepEqual(tried, ['primary', 'fallback']);
});

test('does not fall back for non-transient errors', async () => {
  const tried = [];
  await assert.rejects(runWithModelFallback(async (model) => {
    tried.push(model);
    throw Object.assign(new Error('invalid request'), { status: 400 });
  }, ['primary', 'fallback'], (error) => error.status === 503), /invalid request/);

  assert.deepEqual(tried, ['primary']);
});

test('continues past unavailable Gemini models to the next configured fallback', async () => {
  const tried = [];
  const result = await runWithModelFallback(async (model) => {
    tried.push(model);
    if (model === 'primary') throw Object.assign(new Error('temporarily unavailable'), { status: 503 });
    if (model === 'alternate') throw Object.assign(new Error('models/alternate is not found'), { status: 404 });
    return 'ok';
  }, ['primary', 'alternate', 'last-resort'], shouldFallbackGeminiModel);

  assert.equal(result, 'ok');
  assert.deepEqual(tried, ['primary', 'alternate', 'last-resort']);
});

test('does not switch Gemini models for unrelated invalid requests', () => {
  assert.equal(shouldFallbackGeminiModel(Object.assign(new Error('Invalid request'), { status: 400 })), false);
});
