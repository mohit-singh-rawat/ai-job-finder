import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { ah, validate, requireAuth, HttpError } from '../middleware/index.js';
import { sendEmail } from '../services/notifications/email.service.js';
import { hash } from '../utils/text.js';

const r = Router();
r.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

const email = z.string().email().toLowerCase();
const password = z.string().min(8).max(128);
const sign = (u) => jwt.sign({ id: u._id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
const pub = (u) => ({ id: u._id, name: u.name, email: u.email, settings: u.settings });

r.post('/register', validate(z.object({ name: z.string().min(1).max(100), email, password })), ah(async (req, res) => {
  if (await User.exists({ email: req.body.email })) throw new HttpError(409, 'Email already registered');
  const u = await User.create({ ...req.body, password: await bcrypt.hash(req.body.password, 12) });
  res.status(201).json({ token: sign(u), user: pub(u) });
}));

r.post('/login', validate(z.object({ email, password: z.string().min(1) })), ah(async (req, res) => {
  const u = await User.findOne({ email: req.body.email }).select('+password');
  const ok = u && u.isActive && (await bcrypt.compare(req.body.password, u.password));
  if (!ok) throw new HttpError(401, 'Invalid email or password');
  res.json({ token: sign(u), user: pub(u) });
}));

r.post('/logout', (req, res) => res.json({ message: 'Logged out' })); // stateless JWT: client discards token
r.get('/me', requireAuth, (req, res) => res.json({ user: pub(req.user) }));

r.post('/forgot-password', validate(z.object({ email })), ah(async (req, res) => {
  const u = await User.findOne({ email: req.body.email });
  if (u) {
    const token = crypto.randomBytes(32).toString('hex');
    u.resetTokenHash = hash(token); u.resetTokenExpires = new Date(Date.now() + 30 * 60 * 1000);
    await u.save();
    const link = `${env.CLIENT_URL}/reset-password?token=${token}`;
    const sent = await sendEmail({ to: u.email, subject: 'Reset your password', html: `<a href="${link}">Reset password</a> (valid 30 minutes)` });
    if (!sent && env.NODE_ENV !== 'production') console.log('Reset link:', link);
  }
  res.json({ message: 'If that email exists, a reset link has been sent.' });
}));

r.post('/reset-password', validate(z.object({ token: z.string().min(10), password })), ah(async (req, res) => {
  const u = await User.findOne({ resetTokenHash: hash(req.body.token), resetTokenExpires: { $gt: new Date() } }).select('+resetTokenHash +resetTokenExpires');
  if (!u) throw new HttpError(400, 'Reset link is invalid or expired');
  u.password = await bcrypt.hash(req.body.password, 12);
  u.resetTokenHash = undefined; u.resetTokenExpires = undefined;
  await u.save();
  res.json({ message: 'Password updated' });
}));

export default r;