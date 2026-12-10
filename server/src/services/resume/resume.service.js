// TODO: Implement resume processing.
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'node:crypto';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import { HttpError } from '../../middleware/index.js';

export const UPLOAD_DIR = path.resolve('uploads');

export async function storeResumePdf(buffer) {
  const storageKey = `${randomUUID()}.pdf`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true, mode: 0o700 });
  await fs.writeFile(path.join(UPLOAD_DIR, storageKey), buffer, { flag: 'wx', mode: 0o600 });
  return storageKey;
}

export function resolveResumePdfPath(storageKey) {
  if (!/^[\da-f-]{36}\.pdf$/i.test(String(storageKey || ''))) {
    throw new HttpError(404, 'Resume PDF not found');
  }
  return path.join(UPLOAD_DIR, storageKey);
}

export function detectType(buf) {
  if (buf.slice(0, 4).toString() === '%PDF') return { ext: 'pdf', mime: 'application/pdf' };
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)
    return { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  return null;
}

export async function extractText(buf, ext) {
  let text;
  if (ext === 'pdf') {
    let parser;
    try {
      parser = new PDFParse({ data: buf });
      text = (await parser.getText({ pageJoiner: '' })).text;
    } catch {
      throw new HttpError(422, 'Could not read PDF. It may be damaged, encrypted, or unsupported.');
    } finally {
      if (parser) await parser.destroy();
    }
  } else {
    text = (await mammoth.extractRawText({ buffer: buf })).value;
  }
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