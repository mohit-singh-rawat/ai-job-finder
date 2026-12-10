import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/index.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
const corsOrigins = [...env.CLIENT_URL.split(','), ...env.CORS_ORIGINS.split(',')]
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({ origin: corsOrigins }));
app.use(express.json({ limit: '1mb' }));
app.use(mongoSanitize());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600 }));
app.get('/health', (req, res) => res.json({ ok: true }));
app.use('/api/v1', routes);
app.use(notFound);
app.use(errorHandler);
export default app;