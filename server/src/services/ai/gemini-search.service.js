import { env } from '../../config/env.js';
import { AIUsage } from '../../models/index.js';
import { searchGrounded } from './gemini.service.js';
import { parseGroundedJobs } from './gemini-search-results.js';

export class SearchQuotaError extends Error {}

export async function searchJobs(query) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const used = await AIUsage.countDocuments({
    provider: 'gemini',
    operation: 'webSearch',
    createdAt: { $gte: start },
  });
  if (used >= env.GEMINI_SEARCH_DAILY_LIMIT) {
    throw new SearchQuotaError(`Gemini web-search limit reached (${env.GEMINI_SEARCH_DAILY_LIMIT} requests per UTC day)`);
  }

  const model = env.GEMINI_SEARCH_MODEL;
  const usage = await AIUsage.create({ provider: 'gemini', model, operation: 'webSearch', status: 'pending' });
  try {
    const response = await searchGrounded({ query, model });
    const sources = response.groundingMetadata?.groundingChunks || [];
    const { items, citations } = parseGroundedJobs(response.text, sources);

    await AIUsage.updateOne({ _id: usage._id }, {
      $set: {
        status: 'success',
        inputTokens: response.usage.input,
        outputTokens: response.usage.output,
      },
    });
    return {
      items,
      citations,
      model: response.model,
      dailyLimit: env.GEMINI_SEARCH_DAILY_LIMIT,
      remaining: Math.max(0, env.GEMINI_SEARCH_DAILY_LIMIT - used - 1),
    };
  } catch (error) {
    try {
      await AIUsage.updateOne({ _id: usage._id }, {
        $set: { status: 'error', errorCode: String(error.status || error.name).slice(0, 50) },
      });
    } catch (loggingError) {
      console.error('Unable to record Gemini web-search failure', loggingError);
    }
    throw error;
  }
}
