// TODO: Implement resume processing.
import fs from 'fs/promises';
import path from 'path';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import { HttpError } from '../../middleware/index.js';

export const UPLOAD_DIR = path.resolve('uploads');

export function detectType(buf) {
  if (buf.slice(0, 4).toString() === '%PDF') return { ext: 'pdf', mime: 'application/pdf' };
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)
    return { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  return null;
}

export async function extractText(buf, ext) {
  const text = ext === 'pdf' ? (await pdf(buf)).text : (await mammoth.extractRawText({ buffer: buf })).value;
  const clean = text.replace(/\s+\n/g, '\n').trim();
  if (clean.length < 50) throw new HttpError(422, 'Could not extract readable text (scanned PDFs are not supported)');
  return clean;
}

export async function removeFile(key) {
  if (!key) return;
  try {
    await fs.unlink(path.join(UPLOAD_DIR, path.basename(key)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}