import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseClockTime, readClockDateTime } from '../site/clock.mjs';

test('la scrittura manuale accetta le 24 ore con o senza separatore', () => {
  assert.deepEqual(parseClockTime('7:04'), { hours: 7, minutes: 4 });
  assert.deepEqual(parseClockTime('2359'), { hours: 23, minutes: 59 });
  assert.deepEqual(parseClockTime('0000'), { hours: 0, minutes: 0 });
  for (const invalid of ['24:00', '10:60', '9', 'nn:nn', '']) {
    assert.equal(parseClockTime(invalid), null);
  }
});

test('la data manuale conserva ogni minuto e rifiuta giorni inesistenti', () => {
  assert.equal(readClockDateTime('29/02/2024', '23:57'), '2024-02-29T23:57');
  assert.equal(readClockDateTime('1/3/2024', '0003'), '2024-03-01T00:03');
  assert.equal(readClockDateTime('29/02/2025', '12:00'), null);
  assert.equal(readClockDateTime('31/04/2025', '12:00'), null);
});
