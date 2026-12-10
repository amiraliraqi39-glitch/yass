import assert from 'node:assert/strict';
import test from 'node:test';
import { findWriterByName, normalizeWriterName, writerProfilePath, writerTypeFilterLabel, writerTypeLabel } from './writers.ts';

test('writer names match despite Arabic marks and extra whitespace', () => {
  const writer = { id: 'writer-1', name: 'أَحْمَد  البَصْرِيّ' };
  assert.equal(normalizeWriterName(' احمد البصري '), 'احمد البصري');
  assert.equal(findWriterByName([writer], ' احمد   البصري '), writer);
  assert.equal(findWriterByName([writer], 'كاتب آخر'), undefined);
});

test('writer profile paths encode writer IDs', () => {
  assert.equal(writerProfilePath({ id: 'writer/1' }), '/writers/writer%2F1');
});

test('writer type labels use the selected grammatical gender', () => {
  assert.equal(writerTypeLabel('شاعر', 'female'), 'شاعرة');
  assert.equal(writerTypeLabel('كاتب', 'female'), 'كاتبة');
  assert.equal(writerTypeLabel('روائي', 'female'), 'روائية');
  assert.equal(writerTypeLabel('شاعر', 'male'), 'شاعر');
  assert.equal(writerTypeLabel('شاعر', 'unspecified'), 'شاعر / شاعرة');
  assert.equal(writerTypeLabel('شاعر'), 'شاعر / شاعرة');
  assert.equal(writerTypeFilterLabel('شاعر'), 'شاعر / شاعرة');
});
