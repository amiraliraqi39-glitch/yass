import test from 'node:test';
import assert from 'node:assert/strict';
import { getFileDisplayInfo } from './files.ts';

test('uploaded document links keep their filename and document icon', () => {
  assert.deepEqual(
    getFileDisplayInfo('/.netlify/functions/file-upload?key=123e4567-e89b-12d3-a456-426614174000&name=قصيدة.docx'),
    { name: 'قصيدة.docx', label: 'DOCX', icon: '📝' },
  );
});

test('legacy PDF links retain a PDF icon and unknown files remain generic', () => {
  assert.equal(getFileDisplayInfo('/.netlify/functions/file-upload?key=123e4567-e89b-12d3-a456-426614174000').label, 'PDF');
  assert.equal(getFileDisplayInfo('https://example.test/unknown.bin').label, 'ملف');
});
