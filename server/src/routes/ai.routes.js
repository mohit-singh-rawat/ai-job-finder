import { Router } from 'express';
import { z } from 'zod';
import { AIUsage } from '../models/index.js';
import { ah, requireAuth, validate } from '../middleware/index.js';
import * as ai from '../services/ai/ai.service.js';

const r = Router();
r.use(requireAuth);
const prov = z.enum(['claude', 'gemini']);

function providerTestFailure(provider, error) {
  const upstreamStatus = Number(error.status || error.statusCode);
  const code = typeof error.code === 'string' ? error.code : undefined;
  const detail = String(error.message || '');
  console.error('AI provider test failed', {
    provider,
    status: Number.isFinite(upstreamStatus) ? upstreamStatus : undefined,
    code,
    name: error.name,
  });

  if (error.message === 'API key not configured') {
    return { status: 503, message: `${provider} API key is not configured on the server` };
  }
  if (upstreamStatus === 401 || upstreamStatus === 403 || /invalid.*api key|api key.*invalid|credential.*invalid/i.test(detail)) {
    return { status: 502, message: `${provider} rejected the API key or this project is not allowed to use the configured model.` };
  }
  if (upstreamStatus === 404) {
    return { status: 502, message: `The configured ${provider} model is unavailable. Check the model ID and project access.` };
  }
  if (upstreamStatus === 429) {
    return { status: 502, message: `${provider} quota or rate limit was exceeded.` };
  }
  if (upstreamStatus === 400) {
    return { status: 502, message: `${provider} rejected the request. Check the model ID and supported request settings.` };
  }
  if (code) {
    return { status: 502, message: `Could not connect to ${provider} (${code}). Check server network and DNS.` };
  }
  return { status: 502, message: `${provider} test failed. Check the server log for the upstream status and error code.` };
}

r.get('/settings', (req, res) => res.json({ settings: req.user.settings, configured: ai.providerStatus() }));
r.put('/settings', validate(z.object({
  aiProvider: prov.optional(), fallbackProvider: z.enum(['claude', 'gemini', 'none']).optional(),
  comparison: z.boolean().optional(), claudeModel: z.string().max(100).optional(),
  geminiModel: z.string().max(100).optional(), geminiMatchModel: z.string().max(100).optional(),
})), ah(async (req, res) => {
  for (const [k, v] of Object.entries(req.body)) req.user.set(`settings.${k}`, v);
  await req.user.save();
  res.json({ settings: req.user.settings });
}));

r.post('/test', validate(z.object({ provider: prov })), ah(async (req, res) => {
  try { res.json(await ai.testProvider(req.body.provider)); }
  catch (error) {
    const failure = providerTestFailure(req.body.provider, error);
    res.status(failure.status).json({ message: failure.message });
  }
}));

r.get('/usage', ah(async (req, res) => {
  const [totals, recent] = await Promise.all([
    AIUsage.aggregate([{ $group: { _id: { provider: '$provider', status: '$status' }, requests: { $sum: 1 },
      inputTokens: { $sum: '$inputTokens' }, outputTokens: { $sum: '$outputTokens' } } }]),
    AIUsage.find().sort({ createdAt: -1 }).limit(50),
  ]);
  res.json({ totals, recent });
}));

export default r;