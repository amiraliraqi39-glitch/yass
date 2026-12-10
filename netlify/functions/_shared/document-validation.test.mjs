import test from 'node:test';
import assert from 'node:assert/strict';
import { identifyDocumentType, matchesDocumentSignature } from './document-validation.ts';

test('document type matching requires an allowed extension and MIME type', () => {
  assert.deepEqual(identifyDocumentType('poem.pdf', 'application/pdf'), {
    extension: 'pdf',
    contentType: 'application/pdf',
  });
  assert.equal(identifyDocumentType('script.html', 'text/html'), null);
  assert.equal(identifyDocumentType('book.pdf', 'text/html'), null);
});

test('document signatures reject renamed or malformed files', () => {
  assert.equal(matchesDocumentSignature('pdf', new TextEncoder().encode('%PDF-1.7')), true);
  assert.equal(matchesDocumentSignature('pdf', new TextEncoder().encode('<html>')), false);
  assert.equal(matchesDocumentSignature('docx', new Uint8Array([0x50, 0x4b, 0x03, 0x04])), true);
  assert.equal(matchesDocumentSignature('txt', new TextEncoder().encode('قصيدة')), true);
  assert.equal(matchesDocumentSignature('txt', new Uint8Array([0x00, 0x01])), false);
});
