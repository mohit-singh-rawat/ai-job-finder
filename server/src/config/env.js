import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('https://ai-job-finder-81v3.onrender.com'),
  ANTHROPIC_API_KEY: z.string().optional(),
  CLAUDE_MODEL: z.string().default('claude-sonnet-5-5'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_SEARCH_MODEL: z.string().default('gpt-4.1-mini'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_MATCH_MODEL: z.string().default('gemini-3.8-flash'),
  GEMINI_SEARCH_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_SEARCH_DAILY_LIMIT: z.coerce.number().int().min(1).max(500).default(500),
  JOOBLE_API_KEY: z.string().optional(),
  SERPAPI_API_KEY: z.string().optional(),
  ADZUNA_APP_ID: z.string().optional(),
  ADZUNA_APP_KEY: z.string().optional(),
  BRIGHTDATA_API_KEY: z.string().optional(),
  BRIGHTDATA_SERP_ZONE: z.string().optional(),
  DEFAULT_AI_PROVIDER: z.enum(['claude', 'gemini']).default('gemini'),
  FALLBACK_AI_PROVIDER: z.enum(['claude', 'gemini']).default('claude'),
  AI_COMPARISON_ENABLED: z.string().default('false'),
  AI_DAILY_LIMIT: z.coerce.number().default(300),
  AI_MAX_PER_RUN: z.coerce.number().default(30),
  RUN_SCHEDULER: z.string().default('true'),
  DAILY_SEARCH_ENABLED: z.string().default('true'),
  DAILY_SEARCH_CRON: z.string().default('0 8 * * *'),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  UPLOAD_MAX_SIZE_MB: z.coerce.number().default(5),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const env = parsed.data;