import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  extractText,
  removeFile,
  resolveResumePdfPath,
  storeResumePdf,
  UPLOAD_DIR,
} from '../src/services/resume/resume.service.js';

function makePdf(text) {
  const content = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf);
}

test('stores resume PDFs under private random names and rejects unsafe keys', async () => {
  const contents = Buffer.from('%PDF-1.7\nresume test');
  const storageKey = await storeResumePdf(contents);

  try {
    assert.match(storageKey, /^[\da-f-]{36}\.pdf$/i);
    assert.equal(resolveResumePdfPath(storageKey), path.join(UPLOAD_DIR, storageKey));
    assert.deepEqual(await fs.readFile(resolveResumePdfPath(storageKey)), contents);
    assert.throws(() => resolveResumePdfPath('../resume.pdf'), /Resume PDF not found/);
  } finally {
    await removeFile(storageKey);
  }
});

test('extracts text from PDFs and reports parser failures as invalid uploads', async () => {
  const resumeText = 'Experienced software engineer with skills in APIs, databases, cloud systems, and testing.';
  assert.equal(await extractText(makePdf(resumeText), 'pdf'), resumeText);

  await assert.rejects(
    extractText(Buffer.from('%PDF-1.7\nnot a valid PDF'), 'pdf'),
    { status: 422, message: 'Could not read PDF. It may be damaged, encrypted, or unsupported.' },
  );
});
