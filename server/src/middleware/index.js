import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export async function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    const { id } = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(id);
    if (!user || !user.isActive) throw new Error('inactive');
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

export const validate = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.body);
  if (!r.success) return res.status(400).json({ message: 'Validation failed', errors: r.error.flatten().fieldErrors });
  req.body = r.data;
  next();
};

export const validId = (param = 'id') => (req, res, next) =>
  mongoose.isValidObjectId(req.params[param]) ? next() : res.status(400).json({ message: 'Invalid id' });

export function notFound(req, res) { res.status(404).json({ message: 'Route not found' }); }

export function errorHandler(err, req, res, next) { // eslint-disable-line
  if (err.name === 'CastError') err.status = 400;
  if (err.name === 'MulterError') err.status = 400;
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const message = err instanceof HttpError || status < 500 ? err.message : 'Internal server error';
  res.status(status).json({ message });
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}