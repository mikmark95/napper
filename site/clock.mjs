import { icon } from './icons.mjs';
import { localInput } from './model.mjs';
import { TimepickerUI } from './vendor/timepicker-ui/index.mjs';

const pad = number => String(number).padStart(2, '0');
const dateText = value => value.slice(0, 10).split('-').reverse().join('/');

export function parseClockTime(value) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [hours, minutes] = match.slice(1).map(Number);
  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

export function readClockDateTime(date, time) {
  const calendar = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date.trim());
  const clock = parseClockTime(time);
  if (!calendar || !clock) return null;
  const [, day, month, year] = calendar;
  const value = year + '-' + pad(month) + '-' + pad(day) +
    'T' + pad(clock.hours) + ':' + pad(clock.minutes);
  const timestamp = +new Date(value);
  return Number.isFinite(timestamp) && localInput(timestamp) === value ? value : null;
}

export function clockField(name, title, initial = '') {
  return `<fieldset class="clock-field" data-clock-field="${name}">
    <legend data-clock-title>${title}</legend>
    <div class="clock-inputs">
      <label>Data<input name="${name}Date" type="text" placeholder="GG/MM/AAAA" maxlength="10" inputmode="numeric" value="${dateText(initial)}"></label>
      <label>Orario<input name="${name}Time" type="text" placeholder="HH:MM" maxlength="5" inputmode="numeric" value="${initial.slice(11)}"></label>
      <button type="button" class="icon-button clock-toggle" aria-label="Quadrante ${name === 'start' ? 'di inizio' : 'di fine'}" aria-expanded="false" aria-controls="clock-${name}">
        ${icon('clock', 19)}<span>Quadrante</span>
      </button>
    </div>
    <div class="clock-panel" id="clock-${name}" hidden>
      <input class="clock-source" type="text" tabindex="-1" hidden>
      <div class="clock-mount"></div>
      <button type="button" class="clock-done secondary">${icon('check', 17)} Fatto</button>
    </div>
  </fieldset>`;
}

function formatDateInput(event) {
  const input = event.target;
  if (event.inputType?.startsWith('delete') || !/^[\d/]+$/.test(input.value)) return;
  const digits = input.value.replaceAll('/', '');
  input.value = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
}

const formatTime = clock => pad(clock.hours) + ':' + pad(clock.minutes);

export function bindClockFields(form) {
  let closeOpenPicker;
  for (const field of form.querySelectorAll('[data-clock-field]')) {
    const name = field.dataset.clockField;
    const time = form.elements[name + 'Time'];
    const date = form.elements[name + 'Date'];
    const panel = field.querySelector('.clock-panel');
    const toggle = field.querySelector('.clock-toggle');
    const source = field.querySelector('.clock-source');
    const mount = field.querySelector('.clock-mount');
    const title = toggle.getAttribute('aria-label');
    let picker;

    function writeTime({ hour, minutes }) {
      if (hour == null || minutes == null) return;
      time.value = pad(hour) + ':' + pad(minutes);
      if (!date.value) date.value = form.elements.startDate.value || dateText(localInput());
      form.querySelector('.form-error').hidden = true;
    }

    function closePicker(restoreFocus = false) {
      picker?.destroy();
      picker = undefined;
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      closeOpenPicker = undefined;
      if (restoreFocus) toggle.focus({ preventScroll: true });
    }

    toggle.addEventListener('click', () => {
      if (picker) return closePicker(true);
      closeOpenPicker?.();
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      const initial = parseClockTime(time.value) ?? parseClockTime(form.elements.startTime.value);
      source.value = initial ? formatTime(initial) : localInput().slice(11);
      picker = new TimepickerUI(source, {
        clock: { type: '24h', incrementMinutes: 1 },
        ui: {
          animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
          inline: { enabled: true, embedded: true, container: mount, showTitle: false },
        },
        labels: { time: title, hour: 'Ore', minute: 'Minuti', clock: 'Quadrante',
          timeFields: 'Orario selezionato', valueText: '{value}', invalidTimeFormat: 'Orario non valido' },
        callbacks: { onUpdate: writeTime },
      });
      picker.create();
      closeOpenPicker = closePicker;
      panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });

    panel.querySelector('.clock-done').addEventListener('click', () => {
      if (picker) writeTime(picker.getValue());
      closePicker(true);
    });
    date.addEventListener('input', formatDateInput);
    time.addEventListener('input', () => {
      const value = parseClockTime(time.value);
      if (!value) return;
      if (!date.value) date.value = form.elements.startDate.value || dateText(localInput());
      picker?.setValue(formatTime(value), false);
    });
    time.addEventListener('blur', () => {
      const value = parseClockTime(time.value);
      if (value) time.value = formatTime(value);
    });
  }

  return () => closeOpenPicker?.();
}
