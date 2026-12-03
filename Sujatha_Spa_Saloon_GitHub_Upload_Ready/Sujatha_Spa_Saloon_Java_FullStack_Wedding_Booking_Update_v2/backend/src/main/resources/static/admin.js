
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let token = '';
let content = {};
let bookings = [];

// IMPORTANT: Initialize calendar variables before any functions use them.
let calendarMonth = new Date(
 new Date().getFullYear(),
 new Date().getMonth(),
 1
);
let selectedCalendarDate = '';

const API_BASE = (window.API_BASE_URL || '').replace(/\/+$/, '');

async function api(path, opts = {}) {
 const method = (opts.method || 'GET').toUpperCase();
 let url = path;
 let body = opts.body;

 if (path.startsWith('/auth/v1/user')) {
  url = '/api/admin/session';
 }
 else if (path.startsWith('/rest/v1/site_content')) {
  url = '/api/admin/content';
 }
 else if (path.startsWith('/rest/v1/rpc/admin_merge_site_content')) {
  url = '/api/admin/content';
  body = JSON.stringify(JSON.parse(body || '{}').p_patch || {});
 }
 else if (path.startsWith('/rest/v1/makeup_bookings?select=')) {
  url = '/api/admin/bookings';
 }
 else if (path.startsWith('/rest/v1/makeup_bookings?booking_id=eq.')) {
  url = '/api/admin/bookings/' +
   encodeURIComponent(
    decodeURIComponent(path.split('booking_id=eq.')[1] || '')
   );
 }

 const headers = {
  'Content-Type': 'application/json',
  ...(opts.headers || {})
 };

 const r = await fetch(API_BASE + url, {
  method: path.includes('admin_merge_site_content') ? 'PUT' : method,
  headers,
  body,
  credentials: 'include'
 });

 const raw = await r.text();

 let data = {};

 try {
  data = raw ? JSON.parse(raw) : {};
 } catch {}

 if (!r.ok) {
  throw Error(
   data.message ||
   data.error ||
   ('Request failed (' + r.status + ')')
  );
 }

 return data;
}

// WhatsApp phone number normalization
function normalizeWhatsAppNumber(phoneNumber) {
 let digits = String(phoneNumber ?? '').replace(/\D/g, '');

 if (digits.startsWith('00')) {
  digits = digits.slice(2);
 }

 if (digits.length === 11 && digits.startsWith('0')) {
  digits = digits.slice(1);
 }

 if (digits.length === 10) {
  digits = '91' + digits;
 }

 if (digits.length < 8 || digits.length > 15) {
  return '';
 }

 return digits;
}

function openWhatsAppMessage(phoneNumber, message) {
 const digits = normalizeWhatsAppNumber(phoneNumber);

 if (!digits) {
  alert('This phone number is not valid for WhatsApp. Please check the customer number.');
  return;
 }

 const url =
  'https://wa.me/' +
  digits +
  '?text=' +
  encodeURIComponent(message);

 window.open(url, '_blank', 'noopener');
}

function status(message) {
 const element = $('#status');

 if (element) {
  element.textContent = message;
 }
}

function makeButton(label, onClick, className = 'admin-btn secondary') {
 const button = document.createElement('button');

 button.type = 'button';
 button.className = className;
 button.textContent = label;
 button.addEventListener('click', onClick);

 return button;
}

function clone(value) {
 return JSON.parse(JSON.stringify(value));
}

function normalize() {
 if (!content.services || typeof content.services !== 'object') {
  content.services = {};
 }

 if (!Array.isArray(content.gallery)) {
  content.gallery = [];
 }

 if (!Array.isArray(content.portfolioSections)) {
  content.portfolioSections = [
   ...new Set(content.gallery.map(g => g.section).filter(Boolean))
  ];
 }

 if (!content.settings) {
  content.settings = {};
 }

 if (!Array.isArray(content.disabledServices)) {
  content.disabledServices = [];
 }
}

async function saveContent(keys) {
 const patch = {};

 (keys || []).forEach(key => {
  patch[key] = content[key];
 });

 await api('/rest/v1/rpc/admin_merge_site_content', {
  method: 'POST',
  body: JSON.stringify({ p_patch: patch })
 });

 status('Saved successfully. Refresh the customer website to see the update.');
}

// LOGIN / DASHBOARD
async function enter() {
 await api('/auth/v1/user');

 content = await api('/rest/v1/site_content?id=eq.main&select=content');

 normalize();

 $('#login').hidden = true;
 $('#dashboard').hidden = false;
 $('#signOut').hidden = false;

 const settings = content.settings;

 for (const [id, key] of [
  ['whatsappNumber', 'whatsapp'],
  ['instagramUrl', 'instagram'],
  ['mapsUrl', 'maps'],
  ['reviewUrl', 'reviewUrl'],
  ['addressField', 'address']
 ]) {
  const field = $('#' + id);

  if (field) {
   field.value = settings[key] || '';
  }
 }

 drawServices();
 drawSections();
 drawGallery();
 updateCounts();

 await loadBookings();
}

function showView(name) {
 if (name === 'calendar') {
  drawCalendar();
 }

 $$('.admin-view').forEach(view => {
  view.hidden = view.id !== 'view-' + name;
 });

 $$('.admin-nav button').forEach(button => {
  button.classList.toggle('active', button.dataset.view === name);
 });
}

$$('.admin-nav button').forEach(button => {
 button.addEventListener('click', () => showView(button.dataset.view));
});

$$('[data-go]').forEach(button => {
 button.addEventListener('click', () => showView(button.dataset.go));
});

// SIGN IN
$('#signIn').onclick = async () => {
 $('#loginMessage').textContent = '';

 try {
  const response = await fetch(API_BASE + '/api/admin/login', {
   method: 'POST',
   headers: { 'Content-Type': 'application/json' },
   credentials: 'include',
   body: JSON.stringify({
    email: $('#email').value.trim(),
    password: $('#password').value
   })
  });

  const data = await response.json();

  if (!response.ok) {
   throw Error(data.message || 'Login failed');
  }

  await enter();

 } catch (error) {
  $('#loginMessage').textContent = error.message;
 }
};

// SIGN OUT
$('#signOut').onclick = async () => {
 try {
  await fetch(API_BASE + '/api/admin/logout', {
   method: 'POST',
   credentials: 'include'
  });
 } finally {
  location.reload();
 }
};

// SAVE WEBSITE SETTINGS
$('#saveSettings').onclick = async () => {
 try {
  const settings = content.settings || {};

  for (const [id, key] of [
   ['whatsappNumber', 'whatsapp'],
   ['instagramUrl', 'instagram'],
   ['mapsUrl', 'maps'],
   ['reviewUrl', 'reviewUrl'],
   ['addressField', 'address']
  ]) {
   settings[key] = $('#' + id).value.trim();
  }

  content.settings = settings;

  await saveContent(['settings']);

 } catch (error) {
  status(error.message);
 }
};

// SERVICES
function drawServices() {
 const host = $('#serviceEditor');

 if (!host) return;

 host.replaceChildren();

 Object.entries(content.services).forEach(([category, items]) => {
  const card = document.createElement('section');
  card.className = 'service-category';

  const head = document.createElement('div');
  head.className = 'service-category-head';

  const title = document.createElement('strong');
  title.textContent = category;

  const actions = document.createElement('div');
  actions.className = 'admin-actions';

  const rename = makeButton(
   'Rename category',
   () => {
    const next = prompt('Enter the new category name:', category)?.trim();

    if (!next || next === category) return;

    if (content.services[next]) {
     return status('A category with that name already exists.');
    }

    const entries = content.services[category];

    delete content.services[category];
    content.services[next] = entries;

    content.disabledServices = content.disabledServices.map(item =>
     item.startsWith(category + '::')
      ? next + '::' + item.slice(category.length + 2)
      : item
    );

    drawServices();
   }
  );

  const remove = makeButton(
   'Remove category',
   () => {
    if (!confirm('Remove "' + category + '" and all its service names from the website?')) {
     return;
    }

    delete content.services[category];
    drawServices();
   },
   'admin-btn danger'
  );

  actions.append(rename, remove);
  head.append(title, actions);
  card.append(head);

  (Array.isArray(items) ? items : []).forEach((item, index) => {
   const row = document.createElement('div');
   row.className = 'service-item-row';

   const input = document.createElement('input');
   input.className = 'service-edit-input';
   input.value = item;
   input.setAttribute('aria-label', 'Service name');

   input.addEventListener('change', () => {
    const previous = content.services[category][index];
    const next = input.value.trim();

    content.services[category][index] = next;

    if (content.disabledServices.includes(category + '::' + previous)) {
     content.disabledServices =
      content.disabledServices.filter(x => x !== category + '::' + previous);

     content.disabledServices.push(category + '::' + next);
    }
   });

   const enabled = document.createElement('label');

   enabled.style.cssText =
    'display:flex;align-items:center;gap:5px;font-size:11px;white-space:nowrap';

   const toggle = document.createElement('input');
   toggle.type = 'checkbox';
   toggle.checked = !content.disabledServices.includes(category + '::' + item);
   toggle.style.width = 'auto';

   toggle.addEventListener('change', () => {
    const key = category + '::' + input.value.trim();

    content.disabledServices =
     content.disabledServices.filter(x => x !== category + '::' + item);

    if (!toggle.checked) {
     content.disabledServices.push(key);
    }
   });

   enabled.append(toggle, document.createTextNode('Show'));

   const del = makeButton(
    'Remove',
    () => {
     if (!confirm('Remove this service from the catalogue?')) return;

     content.services[category].splice(index, 1);

     content.disabledServices =
      content.disabledServices.filter(x => x !== category + '::' + item);

     drawServices();
    }
   );

   row.append(input, enabled, del);
   card.append(row);
  });

  const add = document.createElement('div');
  add.className = 'service-add-row';

  const input = document.createElement('input');
  input.className = 'service-edit-input';
  input.placeholder = 'Type a new service name';

  const button = makeButton('Add service', () => {
   const value = input.value.trim();

   if (!value) {
    return status('Enter a service name first.');
   }

   if (content.services[category].some(
    item => String(item).toLowerCase() === value.toLowerCase()
   )) {
    return status('That service is already listed.');
   }

   content.services[category].push(value);
   drawServices();
  });

  add.append(input, button);
  card.append(add);

  host.append(card);
 });
}

$('#addCategory').onclick = () => {
 const name = prompt('Enter a new service category name:')?.trim();

 if (!name) return;

 if (content.services[name]) {
  return status('That category already exists.');
 }

 content.services[name] = [];
 drawServices();
};

$('#saveServices').onclick = async () => {
 try {
  for (const [key, values] of Object.entries(content.services)) {
   if (
    !key.trim() ||
    !Array.isArray(values) ||
    values.some(value => !String(value).trim())
   ) {
    throw Error('Please check category and service names.');
   }

   content.services[key] = values.map(value => String(value).trim());
  }

  await saveContent(['services', 'disabledServices']);

 } catch (error) {
  status(error.message);
 }
};

// PORTFOLIO SECTIONS
function sections() {
 return content.portfolioSections;
}

function drawSections() {
 const list = $('#portfolioSectionList');

 if (list) {
  list.replaceChildren();

  sections().forEach((name, index) => {
   const row = document.createElement('div');
   row.className = 'gallery-admin-item';

   const label = document.createElement('strong');
   label.textContent = name;

   const rename = makeButton('Rename', async () => {
    const next = prompt('Rename this portfolio section:', name)?.trim();

    if (!next || next === name) return;

    if (sections().some((item, i) =>
     i !== index && item.toLowerCase() === next.toLowerCase()
    )) {
     return status('That section already exists.');
    }

    const before = clone(content);

    content.portfolioSections[index] = next;

    content.gallery.forEach(photo => {
     if (photo.section === name) photo.section = next;
    });

    try {
     await saveContent(['gallery', 'portfolioSections']);
     drawSections();
     drawGallery();
    } catch (error) {
     content = before;
     status(error.message);
    }
   });

   const remove = makeButton('Remove section', async () => {
    if (!confirm('Remove this section? Existing portfolio images will remain and become Uncategorised.')) {
     return;
    }

    const before = clone(content);

    content.portfolioSections.splice(index, 1);

    content.gallery.forEach(photo => {
     if (photo.section === name) delete photo.section;
    });

    try {
     await saveContent(['gallery', 'portfolioSections']);
     drawSections();
     drawGallery();
    } catch (error) {
     content = before;
     status(error.message);
    }
   });

   row.append(label, rename, remove);
   list.append(row);
  });
 }

 const select = $('#photoSection');

 if (select) {
  const old = select.value;

  select.replaceChildren();

  const blank = document.createElement('option');
  blank.value = '';
  blank.textContent = 'Choose a section';

  select.append(blank);

  sections().forEach(name => {
   const option = document.createElement('option');
   option.value = name;
   option.textContent = name;
   select.append(option);
  });

  if (sections().includes(old)) {
   select.value = old;
  }
 }
}

$('#addPortfolioSection').onclick = async () => {
 const field = $('#newPortfolioSection');
 const name = field.value.trim();

 if (!name) return status('Enter a section name.');

 if (sections().some(item => item.toLowerCase() === name.toLowerCase())) {
  return status('That section already exists.');
 }

 const before = clone(content);

 content.portfolioSections.push(name);

 try {
  await saveContent(['gallery', 'portfolioSections']);
  field.value = '';
  drawSections();
 } catch (error) {
  content = before;
  status(error.message);
 }
};

// GALLERY
function drawGallery() {
 const list = $('#galleryItems');

 if (!list) return;

 list.replaceChildren();

 (content.gallery || []).forEach((photo, index) => {
  const row = document.createElement('div');
  row.className = 'gallery-admin-item';

  const summary = document.createElement('div');
  summary.className = 'gallery-admin-summary';

  const title = document.createElement('strong');
  title.textContent =
   (index + 1) + '. ' +
   (photo.title || 'Untitled') +
   ' — ' +
   (photo.section || 'Uncategorised');

  const edit = makeButton('Edit details', () => {
   editor.hidden = !editor.hidden;
  });

  const remove = makeButton('Remove listing', async () => {
   if (!confirm('Remove this image from the website gallery? The stored image file will not be deleted.')) {
    return;
   }

   const before = clone(content);

   content.gallery.splice(index, 1);

   try {
    await saveContent(['gallery', 'portfolioSections']);
    drawGallery();
    updateCounts();
   } catch (error) {
    content = before;
    status(error.message);
   }
  }, 'admin-btn danger');

  summary.append(title, edit, remove);
  row.append(summary);

  const editor = document.createElement('div');
  editor.className = 'gallery-item-editor';
  editor.hidden = true;

  function field(labelText, value, type = 'text') {
   const wrap = document.createElement('div');
   wrap.className = 'admin-field';

   const label = document.createElement('label');
   label.textContent = labelText;

   const input = document.createElement('input');
   input.type = type;
   input.value = value || '';

   wrap.append(label, input);
   editor.append(wrap);

   return input;
  }

  const titleInput = field('Photo title', photo.title);
  const urlInput = field('Image or video URL', photo.url, 'url');

  const sectionWrap = document.createElement('div');
  sectionWrap.className = 'admin-field';

  const sectionLabel = document.createElement('label');
  sectionLabel.textContent = 'Portfolio section';

  const sectionInput = document.createElement('select');
  sectionInput.className = 'service-edit-input';

  [['', 'Uncategorised'], ...sections().map(x => [x, x])].forEach(([value, text]) => {
   const option = document.createElement('option');
   option.value = value;
   option.textContent = text;
   sectionInput.append(option);
  });

  if (photo.section && !sections().includes(photo.section)) {
   const option = document.createElement('option');
   option.value = photo.section;
   option.textContent = photo.section + ' (existing)';
   sectionInput.append(option);
  }

  sectionInput.value = photo.section || '';

  sectionWrap.append(sectionLabel, sectionInput);
  editor.append(sectionWrap);

  const typeWrap = document.createElement('div');
  typeWrap.className = 'admin-field';

  const typeLabel = document.createElement('label');
  typeLabel.textContent = 'Media type';

  const typeInput = document.createElement('select');
  typeInput.className = 'service-edit-input';

  [['image', 'Image'], ['video', 'Video']].forEach(([value, text]) => {
   const option = document.createElement('option');
   option.value = value;
   option.textContent = text;
   typeInput.append(option);
  });

  typeInput.value = photo.type === 'video' ? 'video' : 'image';

  typeWrap.append(typeLabel, typeInput);
  editor.append(typeWrap);

  editor.append(makeButton('Save details', async () => {
   if (!/^https:\/\//i.test(urlInput.value.trim())) {
    return status('Please enter a valid HTTPS media URL.');
   }

   const before = clone(content);

   content.gallery[index] = {
    ...content.gallery[index],
    title: titleInput.value.trim(),
    url: urlInput.value.trim(),
    section: sectionInput.value,
    type: typeInput.value
   };

   try {
    await saveContent(['gallery', 'portfolioSections']);
    drawGallery();
   } catch (error) {
    content = before;
    status(error.message);
   }
  }, 'admin-btn'));

  editor.append(makeButton('Cancel', () => {
   editor.hidden = true;
  }));

  row.append(editor);
  list.append(row);
 });

 updateCounts();
}

$('#addPhoto').onclick = async () => {
 const url = $('#photoUrl').value.trim();
 const section = $('#photoSection').value;

 if (!/^https:\/\//i.test(url)) {
  return status('Please paste a valid HTTPS image/video URL.');
 }

 if (!section) {
  return status('Please create and choose a portfolio section.');
 }

 const before = clone(content);

 content.gallery.push({
  title: $('#photoTitle').value.trim(),
  url,
  type: $('#photoType').value,
  section
 });

 try {
  await saveContent(['gallery', 'portfolioSections']);

  $('#photoTitle').value = '';
  $('#photoUrl').value = '';

  drawGallery();

 } catch (error) {
  content = before;
  status(error.message);
 }
};

$('#backupGallery').onclick = () => {
 const data = {
  exported_at: new Date().toISOString(),
  portfolioSections: content.portfolioSections || [],
  gallery: content.gallery || []
 };

 const blob = new Blob(
  [JSON.stringify(data, null, 2)],
  { type: 'application/json' }
 );

 const a = document.createElement('a');

 a.href = URL.createObjectURL(blob);
 a.download =
  'sujatha-portfolio-backup-' +
  new Date().toISOString().slice(0, 10) +
  '.json';

 a.click();

 URL.revokeObjectURL(a.href);

 status('Gallery listing backup downloaded. This contains image URLs and metadata, not the image files themselves.');
};

// DASHBOARD COUNTS
function updateCounts() {
 const galleryCount = $('#galleryCount');
 const pendingCount = $('#pendingCount');
 const approvedCount = $('#approvedCount');
 const rejectedCount = $('#rejectedCount');
 const totalCount = $('#totalCount');

 if (galleryCount) galleryCount.textContent = (content.gallery || []).length;

 if (pendingCount) {
  pendingCount.textContent = bookings.filter(
   b => String(b.status || '').toLowerCase() === 'pending'
  ).length;
 }

 if (approvedCount) {
  approvedCount.textContent = bookings.filter(
   b => String(b.status || '').toLowerCase() === 'approved'
  ).length;
 }

 if (rejectedCount) {
  rejectedCount.textContent = bookings.filter(
   b => String(b.status || '').toLowerCase() === 'rejected'
  ).length;
 }

 if (totalCount) {
  totalCount.textContent = bookings.length;
 }
}

// BOOKING DETAILS
function eventDescription(booking) {
 const details = booking.event_details || {};

 if (booking.makeup_type === 'Wedding Makeup') {
  const selection = details.wedding_selection || 'both';
  let output = '';

  if (selection === 'muhurtham' || selection === 'both') {
   output +=
    '<p><strong>Muhurtham:</strong> ' +
    esc(details.muhurtham?.date || '') +
    ' · ' +
    esc(details.muhurtham?.time || '') +
    '</p>';
  }

  if (selection === 'reception' || selection === 'both') {
   output +=
    '<p><strong>Reception:</strong> ' +
    esc(details.reception?.date || '') +
    ' · ' +
    esc(details.reception?.time || '') +
    '</p>';
  }

  return output +
   '<p><strong>Venue:</strong> ' +
   esc(details.venue || '') +
   '</p>';
 }

 return (
  '<p><strong>Event:</strong> ' +
  esc(details.event_date || '') +
  ' · ' +
  esc(details.event_time || '') +
  '</p>' +
  '<p><strong>Venue:</strong> ' +
  esc(details.venue || '') +
  '</p>'
 );
}

function esc(value) {
 return String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
 }[character]));
}

// CALENDAR
function calendarEvents() {
 const events = [];

 bookings.forEach(booking => {
  if (String(booking.status || '').toLowerCase() === 'rejected') {
   return;
  }

  const details = booking.event_details || {};

  const add = (date, time, label, venue) => {
   if (!date) return;

   const key = String(date).slice(0, 10);

   if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return;
   }

   events.push({
    date: key,
    time: String(time || ''),
    label,
    venue: String(venue || ''),
    booking
   });
  };

  if (booking.makeup_type === 'Wedding Makeup') {
   const selection = details.wedding_selection || 'both';

   if (selection === 'muhurtham' || selection === 'both') {
    add(
     details.muhurtham?.date,
     details.muhurtham?.time,
     'Muhurtham',
     details.venue
    );
   }

   if (selection === 'reception' || selection === 'both') {
    add(
     details.reception?.date,
     details.reception?.time,
     'Reception',
     details.venue
    );
   }

  } else {
   add(
    details.event_date,
    details.event_time,
    'Makeup appointment',
    details.venue
   );
  }
 });

 return events.sort(
  (a, b) =>
   a.date.localeCompare(b.date) ||
   a.time.localeCompare(b.time)
 );
}

function localDateLabel(iso) {
 const [year, month, day] = iso.split('-').map(Number);

 return new Date(year, month - 1, day).toLocaleDateString(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric'
 });
}

function drawCalendar() {
 const grid = $('#calendarGrid');

 if (!grid) return;

 const year = calendarMonth.getFullYear();
 const month = calendarMonth.getMonth();

 const monthLabel = $('#calendarMonth');

 if (monthLabel) {
  monthLabel.textContent = calendarMonth.toLocaleDateString(undefined, {
   month: 'long',
   year: 'numeric'
  });
 }

 const first = new Date(year, month, 1).getDay();
 const days = new Date(year, month + 1, 0).getDate();

 const events = calendarEvents();
 const byDate = {};

 events.forEach(event => {
  (byDate[event.date] ||= []).push(event);
 });

 grid.replaceChildren();

 for (let i = 0; i < first; i++) {
  const blank = document.createElement('div');
  blank.className = 'calendar-day empty';
  blank.setAttribute('aria-hidden', 'true');
  grid.append(blank);
 }

 for (let day = 1; day <= days; day++) {
  const key =
   year +
   '-' +
   String(month + 1).padStart(2, '0') +
   '-' +
   String(day).padStart(2, '0');

  const dayEvents = byDate[key] || [];

  const button = document.createElement('button');
  button.type = 'button';

  button.className =
   'calendar-day' +
   (dayEvents.length ? ' booked' : '') +
   (selectedCalendarDate === key ? ' selected' : '');

  button.setAttribute(
   'aria-label',
   localDateLabel(key) +
   (dayEvents.length
    ? ', ' + dayEvents.length + ' appointment event(s)'
    : '')
  );

  const number = document.createElement('span');
  number.textContent = day;
  button.append(number);

  if (dayEvents.length) {
   const count = document.createElement('span');
   count.className = 'calendar-count';
   count.textContent =
    dayEvents.length +
    ' ' +
    (dayEvents.length === 1 ? 'event' : 'events');

   button.append(count);
  }

  button.onclick = () => {
   selectedCalendarDate = key;
   drawCalendar();
   drawCalendarDayDetails(key, byDate[key] || []);
  };

  grid.append(button);
 }

 const monthKey =
  year + '-' + String(month + 1).padStart(2, '0');

 if (
  selectedCalendarDate &&
  selectedCalendarDate.slice(0, 7) === monthKey
 ) {
  drawCalendarDayDetails(
   selectedCalendarDate,
   byDate[selectedCalendarDate] || []
  );
 } else {
  const panel = $('#calendarDayDetails');

  if (panel) {
   panel.innerHTML =
    '<p class="admin-muted">Select a date in this month to view its appointments.</p>';
  }
 }
}

function drawCalendarDayDetails(date, dayEvents) {
 const panel = $('#calendarDayDetails');

 if (!panel) return;

 panel.replaceChildren();

 const heading = document.createElement('h3');
 heading.textContent = localDateLabel(date);
 panel.append(heading);

 if (!dayEvents.length) {
  const empty = document.createElement('p');
  empty.className = 'admin-muted';
  empty.textContent = 'No makeup appointments are scheduled for this date.';
  panel.append(empty);
  return;
 }

 const intro = document.createElement('p');
 intro.className = 'admin-muted';
 intro.textContent = dayEvents.length + ' appointment event(s) on this date.';
 panel.append(intro);

 dayEvents.forEach(event => {
  const booking = event.booking;

  const card = document.createElement('article');
  card.className = 'calendar-appointment';

  const title = document.createElement('h3');
  title.textContent =
   (booking.customer_name || 'Customer') +
   ' — ' +
   event.label;

  const badge = document.createElement('span');
  badge.className =
   'booking-status ' +
   String(booking.status || 'pending').toLowerCase();

  badge.textContent = booking.status || 'pending';

  title.append(badge);
  card.append(title);

  const lines = [
   ['Booking ID', booking.booking_id],
   ['Phone', booking.phone],
   ['Makeup type', booking.makeup_type],
   ['Event', event.label],
   ['Time', event.time],
   ['Venue', event.venue],
   ['Additional requirements', booking.additional_requirements || 'None provided']
  ];

  lines.forEach(([label, value]) => {
   const paragraph = document.createElement('p');

   const strong = document.createElement('strong');
   strong.textContent = label + ': ';

   paragraph.append(
    strong,
    document.createTextNode(value || 'Not provided')
   );

   card.append(paragraph);
  });

  const actions = document.createElement('div');
  actions.className = 'admin-actions';

  const whatsapp = makeButton('WhatsApp customer', () => {
   const message =
    'Hello ' +
    booking.customer_name +
    ', regarding your ' +
    event.label +
    ' appointment for ' +
    booking.makeup_type +
    ' on ' +
    date +
    ' at ' +
    event.time +
    '.';

   openWhatsAppMessage(booking.phone, message);
  });

  actions.append(whatsapp);
  card.append(actions);
  panel.append(card);
 });
}

// CALENDAR NAVIGATION
$('#calendarPrev')?.addEventListener('click', () => {
 calendarMonth = new Date(
  calendarMonth.getFullYear(),
  calendarMonth.getMonth() - 1,
  1
 );

 selectedCalendarDate = '';
 drawCalendar();
});

$('#calendarNext')?.addEventListener('click', () => {
 calendarMonth = new Date(
  calendarMonth.getFullYear(),
  calendarMonth.getMonth() + 1,
  1
 );

 selectedCalendarDate = '';
 drawCalendar();
});

$('#calendarToday')?.addEventListener('click', () => {
 const today = new Date();

 calendarMonth = new Date(
  today.getFullYear(),
  today.getMonth(),
  1
 );

 selectedCalendarDate =
  today.getFullYear() +
  '-' +
  String(today.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(today.getDate()).padStart(2, '0');

 drawCalendar();
});

// BOOKINGS
async function loadBookings() {
 const list = $('#bookingList');

 if (list) {
  list.textContent = 'Loading booking requests…';
 }

 try {
  const result = await api('/rest/v1/makeup_bookings?select=*&order=created_at.desc');

  // Support either a direct array or a common wrapped API response.
  if (Array.isArray(result)) {
   bookings = result;
  } else if (Array.isArray(result.bookings)) {
   bookings = result.bookings;
  } else if (Array.isArray(result.data)) {
   bookings = result.data;
  } else {
   bookings = [];
  }

  drawBookings();

 } catch (error) {
  bookings = [];

  if (list) {
   list.textContent =
    'Booking records could not be loaded. Details: ' +
    error.message;
  }

  status('Unable to load bookings: ' + error.message);
 }

 updateCounts();
 drawCalendar();
}

function drawBookings() {
 const list = $('#bookingList');

 if (!list) return;

 list.replaceChildren();

 const filterElement = $('#bookingFilter');

 const filter = String(
  filterElement?.value || 'all'
 ).trim().toLowerCase();

 const filtered = bookings
  .filter(booking => {
   const bookingStatus =
    String(booking.status || 'pending').trim().toLowerCase();

   return filter === 'all' || bookingStatus === filter;
  })
  .sort((a, b) =>
   new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );

 if (!filtered.length) {
  const empty = document.createElement('p');
  empty.className = 'admin-muted';

  empty.textContent =
   filter === 'all'
    ? 'No makeup bookings found.'
    : 'No ' + filter + ' bookings found.';

  list.append(empty);
  return;
 }

 filtered.forEach(booking => {
  const card = document.createElement('article');
  card.className = 'booking-admin-row';

  const head = document.createElement('div');
  head.className = 'booking-admin-head';

  const info = document.createElement('div');

  const name = document.createElement('strong');
  name.textContent = booking.customer_name || 'Customer';

  const reference = document.createElement('p');
  reference.className = 'admin-muted';
  reference.textContent =
   (booking.booking_id || '') +
   ' · ' +
   (booking.makeup_type || 'Makeup');

  info.append(name, reference);

  const badge = document.createElement('span');
  badge.className =
   'booking-status ' +
   String(booking.status || 'pending').toLowerCase();

  badge.textContent = booking.status || 'pending';

  head.append(info, badge);
  card.append(head);

  const details = document.createElement('div');

  details.innerHTML =
   '<p><strong>Phone:</strong> ' + esc(booking.phone) + '</p>' +
   '<p><strong>Email:</strong> ' + esc(booking.email) + '</p>' +
   eventDescription(booking) +
   '<p><strong>Additional requirements:</strong> ' +
   esc(booking.additional_requirements || 'None provided') +
   '</p>' +
   '<p class="admin-muted">Received: ' +
   esc(booking.created_at
    ? new Date(booking.created_at).toLocaleString()
    : 'Not available') +
   '</p>';

  card.append(details);

  const actions = document.createElement('div');
  actions.className = 'admin-actions';

  const bookingStatus =
   String(booking.status || 'pending').toLowerCase();

  if (bookingStatus === 'pending') {
   actions.append(
    makeButton(
     'Approve',
     () => updateBooking(booking, 'approved'),
     'admin-btn'
    ),
    makeButton(
     'Reject',
     () => updateBooking(booking, 'rejected'),
     'admin-btn danger'
    )
   );
  }

  const message =
   'Hello ' +
   booking.customer_name +
   ', your ' +
   booking.makeup_type +
   ' request (' +
   booking.booking_id +
   ') has been ' +
   bookingStatus +
   '. Please contact Sujatha Spa & Saloon if you have any questions.';

  actions.append(
   makeButton('WhatsApp message', () => {
    openWhatsAppMessage(booking.phone, message);
   })
  );

  card.append(actions);
  list.append(card);
 });
}

// APPROVE / REJECT
async function updateBooking(booking, nextStatus) {
 if (!confirm('Change ' + booking.booking_id + ' to ' + nextStatus + '?')) {
  return;
 }

 try {
  await api(
   '/rest/v1/makeup_bookings?booking_id=eq.' +
   encodeURIComponent(booking.booking_id),
   {
    method: 'PATCH',
    body: JSON.stringify({
     status: nextStatus,
     updated_at: new Date().toISOString()
    })
   }
  );

  status(
   'Booking ' +
   booking.booking_id +
   ' updated to ' +
   nextStatus +
   '.'
  );

  await loadBookings();

 } catch (error) {
  status('Could not update booking: ' + error.message);
 }
}

// FILTER AND REFRESH
$('#refreshBookings')?.addEventListener('click', loadBookings);

$('#bookingFilter')?.addEventListener('change', drawBookings);

// INITIAL LOAD
(async () => {
 try {
  await enter();
 } catch (error) {
  // If the admin is not logged in, keep the login screen visible.
 }
})();
