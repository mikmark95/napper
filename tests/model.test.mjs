import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byDay, dateKey, isRunning, predict, shiftDay, sleepMinutes, validate } from '../site/model.mjs';

const at = value => new Date(value).valueOf();
const event = (id, type, detail, start, end = null) => ({
  id, profile: 'bebe', type, detail, start: at(start), end: end === null ? null : at(end), amount: null, note: '',
});
const backup = events => ({ version: 1, active: 'bebe', profiles: [{ id: 'bebe', name: 'Bebè' }], events });

test('un sonno a cavallo della mezzanotte è presente in entrambi i giorni', () => {
  const sleep = event('1', 'sleep', 'night', '2026-12-10T23:15', '2026-12-11T01:15');
  assert.deepEqual(byDay([sleep], '2026-12-10'), [sleep]);
  assert.deepEqual(byDay([sleep], '2026-12-11'), [sleep]);
  assert.equal(sleepMinutes([sleep], '2026-12-10'), 45);
  assert.equal(sleepMinutes([sleep], '2026-12-11'), 75);
  assert.equal(dateKey(sleep.end), shiftDay(dateKey(sleep.start), 1));
});

test('i timer sono conteggiati fino a ora e le sovrapposizioni una sola volta', () => {
  const list = [
    event('1', 'sleep', 'nap', '2026-12-11T08:30', '2026-12-11T09:30'),
    event('2', 'sleep', 'nap', '2026-12-11T09:00'),
  ];
  assert.equal(sleepMinutes(list, '2026-12-11', at('2026-12-11T10:00')), 90);
  assert.equal(isRunning(list[1]), true);
});

test('la stima del sonno parte dall’ultimo risveglio e usa la mediana', () => {
  const list = [
    event('1', 'sleep', 'nap', '2026-12-11T08:00', '2026-12-11T08:30'),
    event('2', 'sleep', 'nap', '2026-12-11T09:30', '2026-12-11T10:00'),
    event('3', 'sleep', 'nap', '2026-12-11T11:30', '2026-12-11T12:00'),
    event('4', 'sleep', 'nap', '2026-12-11T14:00', '2026-12-11T14:30'),
  ];
  const now = at('2026-12-11T14:40');
  assert.equal(predict(list.slice(1), 'sleep', now), null);
  assert.deepEqual(predict(list, 'sleep', now), { at: at('2026-12-11T16:00'), samples: 3 });
  assert.equal(predict(list, 'sleep', at('2027-01-02T09:00')), null);
  assert.equal(predict([...list, event('5', 'sleep', 'nap', '2026-12-11T14:35')], 'sleep', now), null);
});

test('il backup conserva il timer e rifiuta profili orfani, orari invertiti e timer duplicati', () => {
  const sleep = event('1', 'sleep', 'night', '2026-12-11T22:00');
  const source = backup([sleep]);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(source))), source);
  assert.throws(() => validate(backup([{ ...sleep, profile: 'altro' }])));
  assert.throws(() => validate(backup([{ ...sleep, end: sleep.start - 1 }])));
  assert.throws(() => validate(backup([sleep, { ...sleep, id: '2' }])));
  assert.throws(() => validate(backup([{ ...sleep, amount: 10 }])));
});
