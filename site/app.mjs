import { options, labels, version, dateKey, shiftDay, localInput, validate, isNursing, isRunning, byDay, sleepMinutes, predict } from './model.mjs';
import { icon } from './icons.mjs';
import { bindClockFields, clockField, readClockDateTime } from './clock.mjs';
import { backupTime, folderPreference, newestBackup, supportsFolder, writeBackup } from './folder.mjs';

const key = 'ninna.diary.v1';
const main = document.querySelector('#main');
const tabs = document.querySelector('#tabs');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const profileButton = document.querySelector('#profile-button');
const input = document.querySelector('#import-file');
const views = { oggi: ['Oggi', 'today'], storico: ['Storico', 'history'], tendenze: ['Tendenze', 'chart'], impostazioni: ['Impostazioni', 'settings'] };
const symbols = { sleep: 'moon', feed: 'feed', diaper: 'diaper' };
const choiceIcons = { nap: 'sun', night: 'moon', left: 'left', right: 'right', milk: 'feed', formula: 'feed',
  solid: 'solid', wet: 'drop', dirty: 'diaper', mixed: 'mixed', dry: 'check' };
const choiceLabels = { milk: 'Latte materno', formula: 'Formula' };
const savedMessages = { sleep: 'Sonno registrato.', feed: 'Pasto registrato.', diaper: 'Cambio registrato.' };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const time = new Intl.DateTimeFormat('it', { hour: '2-digit', minute: '2-digit' });
const longDate = new Intl.DateTimeFormat('it', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = new Intl.DateTimeFormat('it', { day: 'numeric', month: 'short' });
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const date = day => new Date(day + 'T12:00');
const duration = minutes => minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
const elapsed = (start, end = Date.now()) => duration(Math.max(0, Math.floor((end - start) / 60000)));
const uuid = () => crypto.randomUUID();
const initial = () => ({ version, active: 'bebe', profiles: [{ id: 'bebe', name: 'Il mio bebè' }], events: [] });

let data = initial();
let storageError = false;
let folder = null;
let folderBlocked = false;
let folderQueue = Promise.resolve();
let folderSyncPending = false;
let folderStatus = '';
try {
  const saved = localStorage.getItem(key);
  if (saved !== null) data = validate(JSON.parse(saved));
} catch {
  storageError = true;
}

let day = dateKey();
let filter = 'all';
let range = 7;
let notice;
let opener;
let disposeClockFields;
let viewTransition;
const profile = () => data.profiles.find(p => p.id === data.active);
const events = () => data.events.filter(e => e.profile === data.active).sort((a, b) => b.start - a.start);
const route = () => Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'oggi';

function notify(message) {
  clearTimeout(notice);
  toast.textContent = message;
  if (!reduceMotion.matches) {
    toast.getAnimations().forEach(animation => animation.cancel());
    toast.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
      { duration: 210, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  notice = setTimeout(() => { toast.textContent = ''; }, 5000);
}

function commit(update, recover = false, restoredAt = null) {
  try {
    if (storageError && !recover) throw new Error('Apri Impostazioni e ripristina un backup valido per riprendere a salvare.');
    const stored = localStorage.getItem(key);
    const latest = stored && !recover ? validate(JSON.parse(stored)) : data;
    const next = structuredClone(latest);
    update(next);
    const before = backupTime(latest);
    next.updatedAt = restoredAt ?? Math.max(Date.now(), before + 1);
    validate(next);
    localStorage.setItem(key, JSON.stringify(next));
    data = next;
    storageError = false;
    if (restoredAt === null && folder && !folderBlocked) scheduleBackup(next, before);
    render();
    return true;
  } catch (error) {
    notify(error instanceof DOMException ? 'Salvataggio non riuscito. Controlla lo spazio del browser.' : error.message);
    return false;
  }
}

function button(label, action, attrs = '', classes = 'secondary') {
  return `<button type="button" class="${classes}" data-action="${action}" ${attrs}>${label}</button>`;
}

function summary(type, value, caption) {
  return `<article class="summary"><span class="tile-icon ${type}">${icon(symbols[type], 19)}</span><span class="summary-label">${caption}</span><strong ${type === 'sleep' ? 'data-sleep-total' : ''}>${value}</strong></article>`;
}

function timer(start) {
  const seconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return parts.map(part => String(part).padStart(2, '0')).join(':');
}

function rows(list, empty) {
  if (!list.length) return `<div class="empty">${icon('history', 22)}<p>${empty}</p></div>`;
  return `<div class="entries">${list.map(entry => {
    const end = entry.end === null ? '' : ' · ' + elapsed(entry.start, entry.end);
    const details = options[entry.type][entry.detail] + (entry.amount ? ' · ' + entry.amount + ' ml' : '') + end;
    const ongoing = isRunning(entry) ? ' · In corso' : '';
    return button(`<span class="tile-icon ${entry.type}">${icon(symbols[entry.type], 19)}</span><span class="entry-text"><strong>${details}</strong><small>${labels[entry.type]}${ongoing}${entry.note ? ' · ' + escape(entry.note) : ''}</small></span><time datetime="${new Date(entry.start).toISOString()}">${time.format(entry.start)}</time>${icon('right', 16)}`, 'edit', `data-id="${entry.id}"`, 'entry');
  }).join('')}</div>`;
}

function today(list) {
  const key = dateKey();
  const daily = byDay(list, key);
  const wake = list.filter(e => e.type === 'sleep' && e.end !== null).reduce((latest, e) => !latest || e.end > latest.end ? e : latest, null);
  const activeSleep = list.find(e => e.type === 'sleep' && isRunning(e));
  const estimate = predict(list, 'sleep');
  const current = activeSleep ? 'Sonno in corso' : 'Prossimo sonno';
  const heading = activeSleep ? timer(activeSleep.start) : estimate ? time.format(estimate.at) : 'In attesa di dati';
  const description = activeSleep ? 'Addormentato alle ' + time.format(activeSleep.start) :
    estimate ? 'Stima da ' + estimate.samples + ' intervalli recenti' : 'Registra alcuni sonni per vedere una stima.';
  return `<section class="intro"><p class="date-label">${longDate.format(date(key))}</p><h1>Oggi</h1></section>
    <section class="block capture"><h2>Registra</h2><div class="quick-grid">${Object.entries(labels).map(([type, label]) => {
      const active = list.find(e => e.type === type && isRunning(e));
      const last = list.find(e => e.type === type);
      const detail = active ? timer(active.start) : last ? 'Ultimo: ' + time.format(last.end ?? last.start) : 'Aggiungi';
      return `<div class="quick-card activity-${type} ${active ? 'is-running' : ''}">${button(
        `<span class="quick-top"><span class="tile-icon ${type}">${icon(symbols[type])}</span><span class="quick-mark">${icon(active ? 'stop' : 'plus', 16)}</span></span>
        <strong>${active ? type === 'sleep' ? 'Risveglio' : 'Fine poppata' : label}</strong><small ${active ? `data-timer="${active.start}"` : ''}>${detail}</small>`,
        active ? 'stop' : 'new', `data-type="${type}" ${active ? `data-id="${active.id}"` : ''}`, 'quick')}
        ${active && type === 'feed' ? button('Altro pasto', 'new', 'data-type="feed"', 'quick-extra') : ''}</div>`;
    }).join('')}</div></section>
    <section class="hero"><div class="hero-copy"><span>${icon(activeSleep ? 'moon' : 'spark', 17)} ${current}</span><h2 ${activeSleep ? `data-timer="${activeSleep.start}"` : ''}>${heading}</h2><p>${description}</p>${!activeSleep && wake ? `<small>Ultima sveglia alle ${time.format(wake.end)}</small>` : ''}</div>
    <div class="sky" aria-hidden="true"><div class="orbit"></div><div class="crescent"></div><i class="star one">✦</i><i class="star two">✦</i><i class="star three">·</i></div></section>
    <section class="block"><h2>Riepilogo di oggi</h2><div class="summary-grid">${summary('sleep', duration(sleepMinutes(list, key)), 'Sonno')}${summary('feed', daily.filter(e => e.type === 'feed').length, 'Pasti')}${summary('diaper', daily.filter(e => e.type === 'diaper').length, 'Cambi')}</div></section>
    <section class="block"><div class="section-head"><h2>Ultime attività</h2><a href="#storico">Vedi storico ${icon('right', 15)}</a></div>${rows(daily.slice(0, 5), 'Le attività di oggi appariranno qui.')}</section>`;
}

function history(list) {
  const daily = byDay(list, day).filter(e => filter === 'all' || filter === e.type);
  return `<section class="intro"><h1>Storico</h1></section>
    <div class="day-picker">${button(icon('left'), 'day', 'data-step="-1" aria-label="Giorno precedente"', 'icon-button')}
    <label class="date-control"><span>${day === dateKey() ? 'Oggi' : longDate.format(date(day))}</span><input id="history-date" type="date" aria-label="Data dello storico" value="${day}" max="${dateKey()}"></label>
    ${button(icon('right'), 'day', `data-step="1" aria-label="Giorno successivo" ${day >= dateKey() ? 'disabled' : ''}`, 'icon-button')}</div>
    <div class="filters" aria-label="Filtra attività">${Object.entries({ all: 'Tutto', sleep: 'Sonno', feed: 'Pasti', diaper: 'Pannolini' }).map(([type, name]) =>
      button(name, 'filter', `data-type="${type}" aria-pressed="${filter === type}"`, 'pill')).join('')}</div>
    ${rows(daily, 'Nessuna attività per questa selezione.')}
    <div class="history-add">${Object.entries(labels).map(([type, label]) => button(icon('plus', 16) + label, 'new', `data-type="${type}"`)).join('')}</div>`;
}

function trends(list) {
  const today = dateKey();
  const days = Array.from({ length: range }, (_, i) => shiftDay(today, i - range + 1));
  const series = days.map(d => {
    const daily = byDay(list, d);
    return { day: d, sleep: sleepMinutes(list, d), feed: daily.filter(e => e.type === 'feed').length, diaper: daily.filter(e => e.type === 'diaper').length };
  });
  const stat = (type, title, display) => {
    const peak = Math.max(1, ...series.map(d => d[type]));
    return `<section class="card chart-card"><h2><span class="tile-icon ${type}">${icon(symbols[type], 19)}</span>${title}</h2>
      <div class="bars ${type}" aria-hidden="true">${series.map(d => `<span style="--level:${100 * d[type] / peak}%"></span>`).join('')}</div>
      <div class="chart-dates"><span>${shortDate.format(date(days[0]))}</span><span>Oggi</span></div>
      <details><summary>Valori giornalieri</summary><ul>${series.toReversed().map(d => `<li><span>${shortDate.format(date(d.day))}</span><strong>${display(d[type])}</strong></li>`).join('')}</ul></details></section>`;
  };
  return `<section class="intro"><h1>Tendenze</h1></section>
    <div class="filters" aria-label="Periodo">${[7, 14, 30].map(n => button(n + ' giorni', 'range', `data-range="${n}" aria-pressed="${range === n}"`, 'pill')).join('')}</div>
    <section class="card estimate"><h2>${icon('spark', 20)} Stime dalla routine</h2>
    ${Object.entries({sleep: 'Prossimo sonno', feed: 'Prossimo pasto', diaper: 'Prossimo cambio'}).map(([type, name]) => {
      const next = predict(list, type);
      return `<div><span>${name}</span><strong>${next ? time.format(next.at) + (dateKey(next.at) !== today ? ' · ' + shortDate.format(next.at) : '') : 'Dati insufficienti'}</strong></div>`;
    }).join('')}
    <p>Le stime usano la mediana degli intervalli registrati di recente. Sono un riferimento per organizzare il diario.</p></section>
    ${stat('sleep', 'Sonno', duration)}${stat('feed', 'Pasti', n => n)}${stat('diaper', 'Cambi pannolino', n => n)}`;
}

function settings() {
  return `<section class="intro"><h1>Impostazioni</h1></section>
    <section class="card settings-card"><h2>Profili</h2><p>Ogni bebè ha il proprio diario.</p>${button('Gestisci profili', 'profiles')}</section>
    <section class="card settings-card"><h2>Dati e backup</h2><p>Il diario si salva automaticamente in questo browser. Salva una copia in File o nel tuo spazio cloud per conservarla o trasferirla.</p><div class="settings-actions">
    ${supportsFolder ? button(icon('download', 18) + 'Sincronizza cartella', 'sync-folder', '', 'primary') + button('Scegli cartella', 'choose-folder') : ''}
    ${button(icon('download', 18) + 'Salva copia', 'backup')}${button(icon('upload', 18) + 'Importa backup', 'import')}${button(icon('download', 18) + 'Esporta CSV', 'export')}</div>
    ${supportsFolder ? '<p id="folder-status" role="status">' + escape(folderStatus || 'Collega una cartella per aggiornare un file JSON a ogni modifica.') + '</p>' : ''}
    </section>
    <section class="card settings-card"><h2>Installa Ninna</h2><p>Su iPhone, apri il menu Condividi di Safari e scegli «Aggiungi alla schermata Home». Su Android, apri il menu del browser e scegli «Installa app» o «Aggiungi a schermata Home».</p></section>
    <a class="source" href="https://github.com/mikmark95/napper">Codice sorgente su GitHub ${icon('right', 15)}</a>`;
}

function render() {
  const view = route();
  const list = events();
  profileButton.innerHTML = `<span class="avatar">${escape([...profile().name.trim()][0].toLocaleUpperCase('it'))}</span><span>${escape(profile().name)}</span>${icon('down', 15)}`;
  tabs.innerHTML = Object.entries(views).map(([id, [name, glyph]]) =>
    `<a href="#${id}" ${view === id ? 'aria-current="page"' : ''}>${icon(glyph, 21)}<span>${name}</span></a>`).join('');
  const warning = storageError ? '<p class="warning" role="alert">Il diario salvato non è accessibile. Puoi provare a ripristinare un backup dalle Impostazioni.</p>' : '';
  main.innerHTML = warning + ({ oggi: today, storico: history, tendenze: trends, impostazioni: settings })[view](list);
  main.querySelector('h1')?.setAttribute('tabindex', '-1');
}

function show(title, content, type) {
  if (!dialog.open) opener = document.activeElement;
  disposeClockFields?.();
  disposeClockFields = undefined;
  dialog.className = type ? `event-dialog activity-${type}` : '';
  dialog.innerHTML = `<div class="dialog-frame"><div class="dialog-head">
    ${type ? `<span class="tile-icon ${type}">${icon(symbols[type], 24)}</span>` : ''}
    <h2 id="dialog-title" tabindex="-1">${title}</h2>${button(icon('close'), 'close', 'aria-label="Chiudi"', 'icon-button')}
    </div>${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('#dialog-title').focus({ preventScroll: true });
}

function editor(type, existing) {
  const historical = route() === 'storico' && day !== dateKey();
  const start = existing ? localInput(existing.start) : historical ? day + 'T' + localInput().slice(11) : localInput();
  const title = existing ? 'Modifica ' + labels[type].toLowerCase() : 'Registra ' + labels[type].toLowerCase();
  const detail = existing?.detail ?? (type === 'diaper' ? '' : Object.keys(options[type])[0]);
  const lastNursing = type === 'feed' ? events().find(e => isNursing(e.detail)) : null;
  const choices = Object.entries(options[type]).map(([id, name]) =>
    `<label class="choice"><input type="radio" name="detail" value="${id}" ${id === detail ? 'checked' : ''} required>
      <span class="choice-card">${icon(choiceIcons[id], 21)}<span class="choice-check">${icon('check', 16)}</span><span>${choiceLabels[id] ?? name}</span>
      ${lastNursing?.detail === id ? '<small>Ultimo lato</small>' : ''}</span></label>`).join('');
  show(title, `<form id="event-form" data-type="${type}" data-id="${existing?.id ?? ''}" data-profile="${data.active}" data-historical="${historical}">
    <fieldset><legend>${{ sleep: 'Tipo di sonno', feed: 'Tipo di pasto', diaper: 'Com’era il pannolino?' }[type]}</legend>
      <div class="choice-grid">${choices}</div></fieldset>
    ${existing ? '<input type="hidden" name="mode" value="past">' : `<fieldset class="mode-group">
      <legend>Quando?</legend><div class="segments">
        <label><input type="radio" name="mode" value="now" ${historical ? '' : 'checked'}><span>${icon('play', 16)} <span data-now-label></span></span></label>
        <label><input type="radio" name="mode" value="past" ${historical ? 'checked' : ''}><span>${icon('clock', 16)} <span data-past-label></span></span></label>
      </div></fieldset>`}
    <div class="event-fields" data-times>
      ${clockField('start', 'Data e ora', start)}
      ${clockField('end', 'Fine', existing?.end != null ? localInput(existing.end) : '')}
    </div>
    <div class="event-fields" data-amount>
      <label><span>Quantità in ml <span class="optional">Facoltativa</span></span><input name="amount" type="number" inputmode="numeric" min="1" max="2000" value="${existing?.amount ?? ''}" placeholder="ml"></label>
      <div class="amount-presets" aria-label="Quantità rapide">${[30, 60, 90, 120, 150, 180].map(ml =>
        button(ml + ' ml', 'amount', `data-ml="${ml}" aria-pressed="false"`, 'pill')).join('')}</div>
    </div>
    <details class="event-notes" ${existing?.note ? 'open' : ''}><summary>${icon('note', 18)} Note <span class="optional">Facoltative</span>${icon('down', 16)}</summary>
      <label class="sr-only" for="event-note">Note</label><textarea id="event-note" name="note" rows="2" maxlength="500" placeholder="Aggiungi una nota">${escape(existing?.note ?? '')}</textarea></details>
    <p class="form-error" role="alert" hidden></p>
    <div class="form-actions event-actions"><button class="primary" type="submit"><span data-submit-icon></span><span data-submit-label></span></button>
      ${existing ? button('Elimina', 'delete', `data-id="${existing.id}"`, 'danger') : ''}</div>
    </form>`, type);
  disposeClockFields = bindClockFields(dialog.querySelector('#event-form'));
  syncEditor();
}

function syncEditor() {
  const form = dialog.querySelector('#event-form');
  const { type, id } = form.dataset;
  const historical = form.dataset.historical === 'true';
  const { detail, mode, startTime, endTime, amount } = form.elements;
  const start = form.querySelector('[data-clock-field="start"]');
  const end = form.querySelector('[data-clock-field="end"]');
  const timed = type === 'sleep' || isNursing(detail.value);
  const bottle = ['milk', 'formula'].includes(detail.value);
  const modeGroup = form.querySelector('.mode-group');
  if (modeGroup) {
    modeGroup.hidden = historical && !timed;
    if (modeGroup.hidden) mode.value = 'past';
  }
  const past = mode.value === 'past';
  const starting = !id && timed && !past;
  form.querySelector('[data-times]').hidden = start.disabled = !past && !historical;
  end.hidden = end.disabled = !timed || !past;
  if (form.querySelector('[data-clock-field][disabled] .clock-toggle[aria-expanded="true"]')) disposeClockFields?.();
  startTime.required = !start.disabled;
  endTime.required = !id && !end.disabled;
  form.querySelector('[data-amount]').hidden = amount.disabled = !bottle;
  start.querySelector('[data-clock-title]').textContent = timed ? 'Inizio' : 'Data e ora';
  const nowLabel = form.querySelector('[data-now-label]');
  if (nowLabel) {
    nowLabel.textContent = historical ? 'In corso' : timed ? 'Avvia ora' : 'Adesso';
    form.querySelector('[data-past-label]').textContent = timed ? 'Già concluso' : 'Scegli orario';
  }
  form.querySelector('[data-submit-icon]').innerHTML = icon(starting ? 'play' : 'check', 19);
  form.querySelector('[data-submit-label]').textContent = id ? 'Salva modifiche' : starting ? 'Avvia timer' :
    { sleep: 'Salva sonno', feed: 'Salva pasto', diaper: 'Salva cambio' }[type];
  for (const preset of form.querySelectorAll('[data-ml]')) {
    preset.setAttribute('aria-pressed', Number(preset.dataset.ml) === amount.valueAsNumber);
  }
  form.querySelector('.form-error').hidden = true;
}

function profiles() {
  show('Profili', `<div class="profile-list">${data.profiles.map(p => button(`<span class="avatar">${escape([...p.name][0].toLocaleUpperCase('it'))}</span> ${escape(p.name)}${p.id === data.active ? ' <small>Attivo</small>' : ''}`, 'switch', `data-id="${p.id}"`)).join('')}</div>
    <form id="profile-form" data-profile="${data.active}"><label>Nome del bebè<input name="name" maxlength="40" required value="${escape(profile().name)}"></label><div class="form-actions"><button class="primary" type="submit" name="mode" value="rename">Rinomina</button><button class="secondary" type="submit" name="mode" value="add">Crea profilo</button></div></form>`);
}

function exportCsv() {
  const csv = value => {
    const raw = String(value ?? '');
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const names = new Map(data.profiles.map(p => [p.id, p.name]));
  const csvRows = [['Profilo', 'Attività', 'Tipo', 'Inizio', 'Fine', 'ml', 'Note'],
    ...data.events.toSorted((a, b) => b.start - a.start).map(e => [names.get(e.profile), labels[e.type], options[e.type][e.detail], new Date(e.start).toISOString(), e.end === null ? '' : new Date(e.end).toISOString(), e.amount, e.note])];
  const body = '\uFEFF' + csvRows.map(row => row.map(csv).join(';')).join('\r\n');
  download(new File([body], 'ninna-' + dateKey() + '.csv', { type: 'text/csv;charset=utf-8' }));
}

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function setFolderStatus(message) {
  folderStatus = message;
  const status = document.querySelector('#folder-status');
  if (status) status.textContent = message;
}

function queueFolder(task) {
  const run = () => navigator.locks?.request('ninna-folder-backup', task) ?? task();
  folderQueue = folderQueue.then(run).catch(error => {
    folderBlocked = true;
    const message = error.name === 'NotAllowedError'
      ? 'Autorizza di nuovo la cartella con Sincronizza cartella.'
      : 'Copia automatica sospesa. ' + (error instanceof DOMException ? 'Controlla la cartella e riprova.' : error.message);
    setFolderStatus(message);
    notify(message);
  });
  return folderQueue;
}

function scheduleBackup(snapshot, before) {
  const target = folder;
  void queueFolder(async () => {
    if (folderBlocked || folder !== target) return;
    if (await target.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      throw new DOMException('Permesso scaduto', 'NotAllowedError');
    }
    const latest = await newestBackup(target);
    if (latest && JSON.stringify(latest.data) === JSON.stringify(snapshot)) return;
    if (latest && latest.timestamp > before) {
      throw new Error('Nella cartella c’è una copia più recente. Usa Sincronizza cartella.');
    }
    await writeBackup(target, snapshot);
    setFolderStatus('Copia aggiornata nella cartella «' + target.name + '».');
  });
}

async function syncFolder(choose = false) {
  if (folderSyncPending) return;
  folderSyncPending = true;
  try {
    const mode = { mode: 'readwrite' };
    let target = choose ? null : folder;
    if (!target || await target.requestPermission(mode) !== 'granted') {
      target = await window.showDirectoryPicker({ ...mode, id: 'ninna-backup', startIn: 'documents' });
    }
    await queueFolder(async () => {
      const latest = await newestBackup(target);
      const raw = localStorage.getItem(key);
      const local = raw && !storageError ? validate(JSON.parse(raw)) : null;
      const restore = latest && (!local || latest.timestamp >= backupTime(local));
      let syncedAt;
      if (restore) {
        const { updatedAt: ignored, ...copy } = latest.data;
        const { updatedAt, ...current } = local ?? {};
        if (local && JSON.stringify(copy) !== JSON.stringify(current) &&
            !confirm('Caricare la copia più recente della cartella e sostituire il diario in questo browser?')) return;
        if (!commit(next => Object.assign(next, copy), true, latest.timestamp)) return;
        syncedAt = latest.timestamp;
      } else {
        if (storageError) throw new Error('Seleziona una cartella che contiene una copia valida.');
        if (!local || !backupTime(local)) {
          if (!commit(() => {}, false, Date.now())) return;
        }
        const snapshot = backupTime(local) ? local : data;
        await writeBackup(target, snapshot);
        syncedAt = backupTime(snapshot);
      }
      folder = target;
      folderBlocked = false;
      await folderPreference(target);
      const message = restore ? 'Diario recuperato dalla cartella.' : 'Cartella sincronizzata.';
      setFolderStatus(message + ' Le modifiche successive vengono copiate automaticamente.');
      notify(message);
      if (backupTime(data) > syncedAt) scheduleBackup(data, syncedAt);
    });
  } catch (error) {
    if (error.name !== 'AbortError') notify('Impossibile aprire la cartella di backup. Riprova.');
  } finally {
    folderSyncPending = false;
  }
}

async function loadFolder() {
  try {
    const saved = await folderPreference();
    if (!saved || folderSyncPending || folder) return;
    folder = saved;
    if (await saved.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      folderBlocked = true;
      setFolderStatus('Autorizza di nuovo la cartella con Sincronizza cartella.');
    } else {
      setFolderStatus('Copia automatica attiva nella cartella «' + saved.name + '».');
      const current = backupTime(data);
      if (!storageError && current) scheduleBackup(data, current);
    }
  } catch {
    setFolderStatus('Apri Sincronizza cartella per collegare una cartella.');
  }
}

async function saveBackup() {
  const body = JSON.stringify(data, null, 2);
  const name = 'ninna-' + dateKey();
  const json = new File([body], name + '.json', { type: 'application/json' });
  if (navigator.share && navigator.canShare) {
    const text = new File([body], name + '.txt', { type: 'text/plain' });
    const file = [json, text].find(candidate => navigator.canShare({ files: [candidate] }));
    if (file) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
  }
  download(json);
}

document.querySelector('#brand-icon').innerHTML = icon('moon', 21);
profileButton.addEventListener('click', profiles);
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  disposeClockFields?.();
  disposeClockFields = undefined;
  const type = opener?.dataset.type;
  const id = opener?.dataset.id;
  const replacement = (id && main.querySelector(`[data-action="edit"][data-id="${id}"]`)) ||
    (type && main.querySelector(`.quick[data-type="${type}"], .history-add [data-type="${type}"]`));
  (opener?.isConnected ? opener : replacement || tabs.querySelector('[aria-current]'))?.focus({ preventScroll: true });
});
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
window.addEventListener('hashchange', () => {
  day = dateKey();
  filter = 'all';
  const update = () => {
    render();
    window.scrollTo(0, 0);
    main.querySelector('h1')?.focus({ preventScroll: true });
  };
  if (!document.startViewTransition || reduceMotion.matches) return update();
  viewTransition?.skipTransition();
  viewTransition = document.startViewTransition(update);
});
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  try {
    data = event.newValue ? validate(JSON.parse(event.newValue)) : initial();
    storageError = false;
    render();
  } catch {
    storageError = true;
    render();
  }
});

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;
  const { action, type, id, step, range: period } = trigger.dataset;
  const entry = data.events.find(e => e.id === id);
  const keepFocus = () => main.querySelector(`[data-action="${action}"][aria-pressed="true"]`)?.focus();
  switch (action) {
    case 'new': editor(type); break;
    case 'edit': if (entry) editor(entry.type, entry); break;
    case 'amount': {
      trigger.form.elements.amount.value = trigger.dataset.ml;
      syncEditor();
      break;
    }
    case 'stop':
      if (commit(next => {
        const target = next.events.find(e => e.id === id && isRunning(e));
        if (!target) throw new Error('Questo timer è già terminato.');
        target.end = Date.now();
      })) {
        main.querySelector(`.quick[data-type="${type}"]`)?.focus({ preventScroll: true });
        notify(type === 'sleep' ? 'Risveglio registrato.' : 'Poppata registrata.');
      }
      break;
    case 'day':
      day = shiftDay(day, Number(step)); render();
      (main.querySelector(`[data-step="${step}"]:enabled`) ?? main.querySelector('#history-date'))?.focus();
      break;
    case 'filter': filter = type; render(); keepFocus(); break;
    case 'range': range = Number(period); render(); keepFocus(); break;
    case 'profiles': profiles(); break;
    case 'switch': if (commit(next => { next.active = id; })) dialog.close(); break;
    case 'close': dialog.close(); break;
    case 'delete':
      if (entry && confirm('Eliminare questa attività dal diario?') &&
          commit(next => { next.events = next.events.filter(e => e.id !== id); })) {
        dialog.close(); notify('Attività eliminata.');
      }
      break;
    case 'export':
      if (storageError) notify('I dati salvati non sono accessibili.');
      else exportCsv();
      break;
    case 'sync-folder': void syncFolder(); break;
    case 'choose-folder': void syncFolder(true); break;
    case 'backup':
      if (storageError) notify('I dati salvati non sono accessibili.');
      else void saveBackup();
      break;
    case 'import': input.click(); break;
  }
});

document.addEventListener('input', event => {
  if (event.target.matches('#event-form [name="detail"], #event-form [name="mode"], #event-form [name="amount"]')) {
    syncEditor();
  } else if (event.target.closest('#event-form')) {
    dialog.querySelector('.form-error').hidden = true;
  }
});
document.addEventListener('change', event => {
  if (event.target.id === 'history-date' && event.target.value && event.target.validity.valid) {
    day = event.target.value;
    render();
    main.querySelector('#history-date')?.focus();
  }
});
input.addEventListener('change', async () => {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  try {
    const backup = validate(JSON.parse(await file.text()));
    if (confirm('Sostituire tutti i profili e le attività con quelli del backup?') &&
        commit(next => Object.assign(next, backup), true)) notify('Backup ripristinato.');
  } catch {
    notify('Impossibile importare il file. Seleziona una copia esportata da Ninna.');
  }
});

document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const values = new FormData(form);
  if (form.id === 'profile-form') {
    const name = values.get('name').trim();
    if (!name) return notify('Inserisci un nome.');
    const add = event.submitter?.value === 'add';
    if (commit(next => {
      if (add) {
        next.active = uuid();
        next.profiles.push({ id: next.active, name });
      } else {
        const target = next.profiles.find(p => p.id === form.dataset.profile);
        if (!target) throw new Error('Il profilo non è più disponibile.');
        target.name = name;
      }
    })) dialog.close();
    return;
  }
  if (form.id !== 'event-form') return;
  const type = form.dataset.type;
  const previous = data.events.find(e => e.id === form.dataset.id);
  if (form.dataset.id && !previous) return notify('Questa attività è stata rimossa.');
  const now = Date.now();
  const startValue = values.has('startTime') ? readClockDateTime(values.get('startDate'), values.get('startTime')) : null;
  const endValue = values.get('endTime') ? readClockDateTime(values.get('endDate'), values.get('endTime')) : null;
  const error = form.querySelector('.form-error');
  error.hidden = true;
  if (values.has('startTime') && !startValue || values.get('endTime') && !endValue) {
    error.textContent = 'Inserisci una data valida (GG/MM/AAAA) e un orario da 00:00 a 23:59.';
    error.hidden = false;
    return;
  }
  const start = !startValue ? now : previous && localInput(previous.start) === startValue ? previous.start : +new Date(startValue);
  const detail = values.get('detail');
  const end = !endValue ? null : previous?.end != null && localInput(previous.end) === endValue ? previous.end : +new Date(endValue);
  if (!Number.isFinite(start) || start > now || end !== null && (!Number.isFinite(end) || end < start || end > now)) {
    error.textContent = 'Scegli orari passati e una fine successiva o uguale all’inizio.';
    error.hidden = false;
    return;
  }
  const record = { id: previous?.id ?? uuid(), profile: previous?.profile ?? form.dataset.profile, type, detail, start, end,
    amount: values.get('amount') ? Number(values.get('amount')) : null, note: values.get('note').trim() };
  if (commit(next => {
    if (previous && !next.events.some(e => e.id === previous.id)) throw new Error('Questa attività è stata rimossa.');
    next.events = [...next.events.filter(e => e.id !== record.id), record];
  })) { dialog.close(); notify(previous ? 'Modifiche salvate.' : isRunning(record) ? 'Timer avviato.' : savedMessages[type]); }
});

render();
if (supportsFolder) void loadFolder();
let currentDay = dateKey();
let lastMinute;
setInterval(() => {
  if (document.hidden || route() !== 'oggi') return;
  for (const clock of main.querySelectorAll('[data-timer]')) {
    const value = timer(Number(clock.dataset.timer));
    if (clock.textContent !== value) clock.textContent = value;
  }
  const todayKey = dateKey();
  if (todayKey !== currentDay && !dialog.open && !main.contains(document.activeElement)) {
    currentDay = todayKey;
    render();
  }
  const minute = Math.floor(Date.now() / 60000);
  if (minute !== lastMinute) {
    lastMinute = minute;
    const total = main.querySelector('[data-sleep-total]');
    if (total) total.textContent = duration(sleepMinutes(events(), todayKey));
  }
}, 1000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
