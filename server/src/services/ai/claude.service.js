// TODO: Implement the Claude provider.
import Anthropic from '@anthropic-ai/sdk';
import { env } from '../../config/env.js';

const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 60000, maxRetries: 1 }) : null;

export default {
  name: 'claude',
  isConfigured: () => !!client,
  defaultModel: () => env.CLAUDE_MODEL,
  async complete({ system, user, model }) {
    const m = model || env.CLAUDE_MODEL;
    const res = await client.messages.create({ model: m, max_tokens: 2000, system, messages: [{ role: 'user', content: user }] });
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { text, model: m, usage: { input: res.usage?.input_tokens, output: res.usage?.output_tokens } };
  },
};