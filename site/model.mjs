export const version = 1;
export const options = {
  sleep: { nap: 'Sonnellino', night: 'Sonno notturno' },
  feed: { left: 'Seno sinistro', right: 'Seno destro', milk: 'Latte materno (biberon)', formula: 'Latte formulato', solid: 'Solidi' },
  diaper: { wet: 'Bagnato', dirty: 'Sporco', mixed: 'Misto', dry: 'Asciutto' },
};
export const labels = { sleep: 'Sonno', feed: 'Pasto', diaper: 'Pannolino' };
const validTime = value => Number.isSafeInteger(value) && Number.isFinite(new Date(value).valueOf());
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(value);

export function dateKey(value = Date.now()) {
  const d = new Date(value);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-');
}

export function shiftDay(day, change) {
  const d = new Date(day + 'T12:00');
  d.setDate(d.getDate() + change);
  return dateKey(d);
}

export function localInput(value = Date.now()) {
  const d = new Date(value);
  return dateKey(value) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

export function validate(data) {
  if (data?.version !== version || !Array.isArray(data.profiles) || !Array.isArray(data.events) || !data.profiles.length) {
    throw new Error('Il file non è un backup Ninna compatibile.');
  }
  const profiles = new Set();
  for (const p of data.profiles) {
    if (!validId(p?.id) || profiles.has(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 40) {
      throw new Error('Il backup contiene un profilo non valido.');
    }
    profiles.add(p.id);
  }
  if (!profiles.has(data.active)) throw new Error('Il profilo selezionato non è valido.');
  const ids = new Set();
  const running = new Set();
  for (const e of data.events) {
    if (!validId(e?.id) || ids.has(e.id) || !profiles.has(e.profile) || !Object.hasOwn(options, e.type) ||
        !Object.hasOwn(options[e.type], e.detail) || !validTime(e.start) || typeof e.note !== 'string' || e.note.length > 500) {
      throw new Error('Il diario contiene una registrazione non valida.');
    }
    if (e.end !== null && (!validTime(e.end) || e.end < e.start || e.type !== 'sleep' && !isNursing(e.detail))) {
      throw new Error('La fine di una registrazione non è valida.');
    }
    if (e.amount !== null && (!['milk', 'formula'].includes(e.detail) || !Number.isInteger(e.amount) || e.amount < 1 || e.amount > 2000)) {
      throw new Error('La quantità registrata non è valida.');
    }
    if (isRunning(e)) {
      const key = e.profile + '/' + e.type;
      if (running.has(key)) throw new Error('È già presente un timer di questo tipo per il profilo.');
      running.add(key);
    }
    ids.add(e.id);
  }
  return data;
}

export const isNursing = detail => detail === 'left' || detail === 'right';
export const isRunning = e => (e.type === 'sleep' || isNursing(e.detail)) && e.end === null;

export function byDay(events, day, now = Date.now()) {
  const start = +new Date(day + 'T00:00');
  const end = +new Date(shiftDay(day, 1) + 'T00:00');
  return events.filter(e => e.start < end && (e.start >= start || e.type === 'sleep' && (e.end ?? now) > start))
    .sort((a, b) => b.start - a.start);
}

export function sleepMinutes(events, day, now = Date.now()) {
  const start = +new Date(day + 'T00:00');
  const end = +new Date(shiftDay(day, 1) + 'T00:00');
  const ranges = events.filter(e => e.type === 'sleep')
    .map(e => [Math.max(e.start, start), Math.min(e.end ?? now, end)])
    .filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let previousEnd = start;
  for (const [a, b] of ranges) {
    total += Math.max(0, b - Math.max(a, previousEnd));
    previousEnd = Math.max(previousEnd, b);
  }
  return Math.round(total / 60000);
}

export function predict(events, type, now = Date.now()) {
  const fortnight = now - 14 * 86400000;
  const recent = events.filter(e => e.type === type && e.start <= now && e.start >= fortnight)
    .sort((a, b) => a.start - b.start);
  const latest = recent.at(-1);
  if (!latest || isRunning(latest)) return null;
  const base = e => type === 'sleep' ? e.end : e.start;
  const max = type === 'sleep' ? 8 * 60 : 12 * 60;
  const gaps = recent.slice(1).map((current, i) => {
    const previous = base(recent[i]);
    return previous === null ? 0 : (current.start - previous) / 60000;
  }).filter(gap => gap >= 10 && gap <= max).slice(-12).sort((a, b) => a - b);
  if (gaps.length < 3) return null;
  const median = (gaps[Math.floor((gaps.length - 1) / 2)] + gaps[Math.floor(gaps.length / 2)]) / 2;
  const at = base(latest) + median * 60000;
  return { at, samples: gaps.length };
}
