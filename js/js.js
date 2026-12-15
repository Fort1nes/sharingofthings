'use strict';

/*
  Соответствие стеку (демо-прототип):
  - Frontend: React Native / PWA → здесь vanilla JS + HTML/CSS без сборки.
  - Backend: NestJS (REST /api/v1) → эмулируется функциями createBooking() и др.
  - PostgreSQL → db.items, db.bookings: snake_case, деньги в копейках, ISO 8601 UTC.
  - Redis → кэш гео-каталога geoCache.
  - RabbitMQ → enqueueNotification().
  - Keycloak → CURRENT_USER_ID и роли renter/owner.
  - Платёжный шлюз → hold залога и идемпотентность по Idempotency-Key.
  - WebSockets/MQTT → генерация кода локера.
  - S3 → слоты фотофиксации (визуальные заглушки).
*/

const CURRENT_USER_ID = 'usr_1024';
const TODAY_ISO = '2026-12-08'; // фиксируем «сегодня» для воспроизводимости демо
const MAX_RENTAL_DAYS = 30;
const COMMISSION_RATE = 0.1;

const CATEGORIES = [
  { id: 'all', label: 'Все категории' },
  { id: 'tools', label: 'Инструменты' },
  { id: 'appliances', label: 'Бытовая техника' },
  { id: 'electronics', label: 'Электроника' },
  { id: 'outdoor', label: 'Туризм и отдых' },
  { id: 'games', label: 'Настольные игры' },
  { id: 'transport', label: 'Транспорт' },
];

const db = {
  users: [
    { user_id: 'usr_1024', name: 'Екатерина', role: 'renter', rating: 4.9, building: 'ЖК «Солнечный»' },
    { user_id: 'usr_1025', name: 'Сосед Алексей', role: 'renter', rating: 4.5, building: 'ЖК «Солнечный»' },
    { user_id: 'usr_2001', name: 'Вадим', role: 'owner', rating: 4.8, building: 'ЖК «Солнечный»' },
    { user_id: 'usr_2002', name: 'Владислав', role: 'owner', rating: 4.7, building: 'ЖК «Солнечный»' },
    { user_id: 'usr_2003', name: 'Ирина', role: 'owner', rating: 5.0, building: 'Общежитие №3' },
    { user_id: 'usr_2004', name: 'Алексей', role: 'owner', rating: 4.6, building: 'ЖК «Речной»' },
  ],

  items: [
    {
      item_id: 'itm_001',
      title: 'Перфоратор Makita HR2470',
      category_id: 'tools',
      price_per_day_kopecks: 45000,
      deposit_kopecks: 500000,
      owner_id: 'usr_2001',
      building: 'ЖК «Солнечный»',
      distance_m: 120,
      photos_count: 3,
      locker_id: 'L-14',
      description: 'Мощный перфоратор для ремонта: сверление бетона, штробление. В комплекте три бура и пика. Инструкция по безопасности прилагается.',
    },
    {
      item_id: 'itm_002',
      title: 'Мойка высокого давления Karcher K5',
      category_id: 'appliances',
      price_per_day_kopecks: 60000,
      deposit_kopecks: 700000,
      owner_id: 'usr_2001',
      building: 'ЖК «Солнечный»',
      distance_m: 80,
      photos_count: 3,
      locker_id: 'L-14',
      description: 'Отмоет машину, плитку и фасад. В комплекте шланг 10 м, насадки и ведро. Идеально для субботника во дворе.',
    },
    {
      item_id: 'itm_003',
      title: 'Проектор Xiaomi Mi Smart Compact',
      category_id: 'electronics',
      price_per_day_kopecks: 70000,
      deposit_kopecks: 800000,
      owner_id: 'usr_2002',
      building: 'ЖК «Солнечный»',
      distance_m: 250,
      photos_count: 3,
      locker_id: 'L-15',
      description: 'Портативный проектор 1080p для домашнего кинотеатра или мероприятия. HDMI, Wi-Fi, встроенный динамик.',
    },
    {
      item_id: 'itm_004',
      title: 'Палатка 4-местная Campack',
      category_id: 'outdoor',
      price_per_day_kopecks: 35000,
      deposit_kopecks: 300000,
      owner_id: 'usr_2002',
      building: 'ЖК «Солнечный»',
      distance_m: 300,
      photos_count: 3,
      locker_id: 'L-15',
      description: 'Двухслойная палатка с тамбуром. Легко ставится вдвоём, помещается в багажник. Для выходных на природе.',
    },
    {
      item_id: 'itm_005',
      title: 'Настольная игра «Колонизаторы»',
      category_id: 'games',
      price_per_day_kopecks: 10000,
      deposit_kopecks: 100000,
      owner_id: 'usr_2002',
      building: 'ЖК «Солнечный»',
      distance_m: 60,
      photos_count: 3,
      locker_id: 'L-16',
      description: 'Классическая стратегия для компании 3–4 человек. Все компоненты в комплекте, коробка целая.',
    },
    {
      item_id: 'itm_006',
      title: 'Электросамокат Ninebot Max',
      category_id: 'transport',
      price_per_day_kopecks: 80000,
      deposit_kopecks: 1000000,
      owner_id: 'usr_2001',
      building: 'ЖК «Солнечный»',
      distance_m: 150,
      photos_count: 3,
      locker_id: 'L-14',
      description: 'Запас хода 40 км, амортизация, фонарь. Шлем в подарок. Для поездок по парку и до метро.',
    },
    {
      item_id: 'itm_007',
      title: 'Отпариватель Philips EasyTouch',
      category_id: 'appliances',
      price_per_day_kopecks: 25000,
      deposit_kopecks: 250000,
      owner_id: 'usr_2003',
      building: 'Общежитие №3',
      distance_m: 1200,
      photos_count: 3,
      locker_id: 'L-01',
      description: 'Быстро приводит в порядок рубашки и платья. Компактный, помещается в шкафу.',
    },
    {
      item_id: 'itm_008',
      title: 'Дрель-шуруповёрт Bosch GSR',
      category_id: 'tools',
      price_per_day_kopecks: 30000,
      deposit_kopecks: 400000,
      owner_id: 'usr_2003',
      building: 'Общежитие №3',
      distance_m: 1100,
      photos_count: 3,
      locker_id: 'L-01',
      description: 'Аккумуляторная дрель с двумя батареями и набором бит. Для сборки мебели и мелкого ремонта.',
    },
    {
      item_id: 'itm_009',
      title: 'Газовый гриль Weber',
      category_id: 'outdoor',
      price_per_day_kopecks: 55000,
      deposit_kopecks: 600000,
      owner_id: 'usr_2004',
      building: 'ЖК «Речной»',
      distance_m: 2400,
      photos_count: 3,
      locker_id: null,
      description: 'Двухгорелочный гриль для шашлыка и овощей. Баллон не входит, нужен свой.',
    },
    {
      item_id: 'itm_010',
      title: 'Велосипед горный Stels',
      category_id: 'transport',
      price_per_day_kopecks: 50000,
      deposit_kopecks: 500000,
      owner_id: 'usr_2004',
      building: 'ЖК «Речной»',
      distance_m: 2100,
      photos_count: 3,
      locker_id: null,
      description: '21 скорость, рама 18", амортизационная вилка. Подходит для прогулок по парку и лёгкого бездорожья.',
    },
  ],

  bookings: [
    {
      booking_id: 'bkg_9001', item_id: 'itm_001', renter_id: 'usr_2002',
      date_from: '2026-12-10', date_to: '2026-12-12', days: 3,
      rental_kopecks: 135000, deposit_hold_kopecks: 500000, commission_kopecks: 13500,
      status: 'CONFIRMED', locker_id: 'L-14', locker_code: '3917',
      idempotency_key: 'seed-9001', created_at: '2026-12-05T10:00:00.000Z',
    },
    {
      booking_id: 'bkg_9002', item_id: 'itm_002', renter_id: 'usr_1025',
      date_from: '2026-12-14', date_to: '2026-12-15', days: 2,
      rental_kopecks: 120000, deposit_hold_kopecks: 700000, commission_kopecks: 12000,
      status: 'CONFIRMED', locker_id: 'L-14', locker_code: '2048',
      idempotency_key: 'seed-9002', created_at: '2026-12-06T12:00:00.000Z',
    },
    {
      booking_id: 'bkg_9003', item_id: 'itm_004', renter_id: 'usr_2001',
      date_from: '2026-12-20', date_to: '2026-12-22', days: 3,
      rental_kopecks: 105000, deposit_hold_kopecks: 300000, commission_kopecks: 10500,
      status: 'CONFIRMED', locker_id: 'L-15', locker_code: '5501',
      idempotency_key: 'seed-9003', created_at: '2026-12-07T09:00:00.000Z',
    },
  ],

  notifications: [],
};

const state = {
  building: 'ЖК «Солнечный»',
  category: 'all',
  search: '',
  onlyLocker: false,
  sort: 'distance',
  selectedItemId: null,
  lastBooking: null,
  lastIdempotencyKey: null,
};

/* ===== Ссылки на DOM ===== */
const buildingSelectEl = document.getElementById('buildingSelect');
const searchCategoryEl = document.getElementById('searchCategory');
const searchInputEl = document.getElementById('searchInput');
const searchButtonEl = document.getElementById('searchButton');
const loginButtonEl = document.getElementById('loginButton');
const addItemButtonEl = document.getElementById('addItemButton');
const categoryChipsEl = document.getElementById('categoryChips');
const sortSelectEl = document.getElementById('sortSelect');
const onlyLockerCheckboxEl = document.getElementById('onlyLockerCheckbox');
const catalogMetaEl = document.getElementById('catalogMeta');
const catalogGridEl = document.getElementById('catalogGrid');

const itemModalEl = document.getElementById('itemModal');
const modalGalleryEl = document.getElementById('modalGallery');
const modalTitleEl = document.getElementById('modalTitle');
const modalPriceEl = document.getElementById('modalPrice');
const modalDescEl = document.getElementById('modalDesc');
const modalOwnerEl = document.getElementById('modalOwner');

const dateFromEl = document.getElementById('dateFrom');
const dateToEl = document.getElementById('dateTo');
const bookingSummaryEl = document.getElementById('bookingSummary');
const bookButtonEl = document.getElementById('bookButton');
const concurrentButtonEl = document.getElementById('concurrentButton');
const bookingResultEl = document.getElementById('bookingResult');

const toastEl = document.getElementById('toast');

/* ===== Утилиты ===== */
function makeTraceId() {
  return 'trc_' + Math.random().toString(36).slice(2, 10);
}

function apiError(status, code, message, traceId) {
  return {
    status,
    code,
    message,
    traceId: traceId || makeTraceId(),
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatKopecks(kopecks) {
  const rubles = kopecks / 100;
  const hasFraction = kopecks % 100 !== 0;
  return rubles.toLocaleString('ru-RU', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }) + ' ₽';
}

function formatDistance(meters) {
  if (meters < 1000) return `${meters} м`;
  return (meters / 1000).toFixed(1).replace('.', ',') + ' км';
}

function formatDateRu(iso) {
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}

function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

function addDays(iso, days) {
  const date = new Date(iso + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  const start = Date.parse(from + 'T00:00:00Z');
  const end = Date.parse(to + 'T00:00:00Z');
  return Math.round((end - start) / 86400000) + 1;
}

function getUser(userId) {
  return db.users.find((user) => user.user_id === userId) || {
    name: 'Пользователь',
    rating: 0,
    building: '',
  };
}

function getSelectedItem() {
  return db.items.find((item) => item.item_id === state.selectedItemId) || null;
}

/* ===== Redis-эмуляция: кэш гео-каталога ===== */
const geoCache = new Map();

function getGeoCatalog(building) {
  if (geoCache.has(building)) return geoCache.get(building);
  const catalog = db.items.filter(
    (item) => building === 'all' || item.building === building
  );
  geoCache.set(building, catalog);
  return catalog;
}

/* ===== Валидация и проверка занятости ===== */
function validateRange(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) {
    return {
      ok: false,
      error: apiError(422, 'VALIDATION_ERROR', 'Укажите даты начала и окончания'),
    };
  }

  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoPattern.test(dateFrom) || !isoPattern.test(dateTo)) {
    return {
      ok: false,
      error: apiError(422, 'VALIDATION_ERROR', 'Дата должна быть в формате ISO 8601 (YYYY-MM-DD)'),
    };
  }

  if (dateFrom > dateTo) {
    return {
      ok: false,
      error: apiError(422, 'INVALID_DATE_RANGE', 'Дата начала позже даты окончания'),
    };
  }

  if (dateFrom < TODAY_ISO) {
    return {
      ok: false,
      error: apiError(422, 'DATE_IN_PAST', 'Дата начала уже прошла'),
    };
  }

  const days = daysBetween(dateFrom, dateTo);
  if (!Number.isFinite(days) || days < 1) {
    return {
      ok: false,
      error: apiError(422, 'INVALID_DATE_RANGE', 'Некорректный диапазон дат'),
    };
  }

  if (days > MAX_RENTAL_DAYS) {
    return {
      ok: false,
      error: apiError(422, 'RENTAL_PERIOD_TOO_LONG', 'Максимальный срок аренды — 30 дней'),
    };
  }

  return { ok: true, days };
}

function isBusy(itemId, dateFrom, dateTo) {
  return db.bookings.some((booking) =>
    booking.item_id === itemId &&
    (booking.status === 'CONFIRMED' || booking.status === 'ACTIVE') &&
    dateFrom <= booking.date_to &&
    dateTo >= booking.date_from
  );
}

function findFreeRange(itemId, days) {
  const rentalDays = days || 2;
  for (let offset = 1; offset <= 60; offset += 1) {
    const from = addDays(TODAY_ISO, offset);
    const to = addDays(from, rentalDays - 1);
    if (!isBusy(itemId, from, to)) {
      return { from, to };
    }
  }
  const fallbackFrom = addDays(TODAY_ISO, 1);
  return { from: fallbackFrom, to: addDays(fallbackFrom, rentalDays - 1) };
}

/* ===== Эмуляция RabbitMQ ===== */
function enqueueNotification(payload) {
  setTimeout(() => {
    db.notifications.push({
      ...payload,
      sent_at: new Date().toISOString(),
    });
  }, 250);
}

/* ===== Эмуляция POST /api/v1/bookings ===== */
function createBooking({ itemId, dateFrom, dateTo, idempotencyKey, renterId }) {
  const traceId = makeTraceId();

  // 1. Идемпотентность: тот же ключ → та же бронь, повторного списания нет.
  const existing = db.bookings.find(
    (booking) => booking.idempotency_key === idempotencyKey
  );
  if (existing) {
    return { ok: true, data: existing, idempotent: true, traceId };
  }

  // 2. Проверка существования вещи.
  const item = db.items.find((entry) => entry.item_id === itemId);
  if (!item) {
    return {
      ok: false,
      error: apiError(404, 'ITEM_NOT_FOUND', 'Вещь не найдена', traceId),
    };
  }

  // 3. Владелец не может арендовать сам у себя.
  if (item.owner_id === renterId) {
    return {
      ok: false,
      error: apiError(403, 'OWNER_CANNOT_RENT', 'Нельзя арендовать собственную вещь', traceId),
    };
  }

  // 4. Валидация дат.
  const validation = validateRange(dateFrom, dateTo);
  if (!validation.ok) {
    return {
      ok: false,
      error: { ...validation.error, traceId },
    };
  }

  // 5. Пересечение с существующими бронями.
  // В реальной PostgreSQL это unique/exclusion constraint или SELECT FOR UPDATE.
  if (isBusy(itemId, dateFrom, dateTo)) {
    return {
      ok: false,
      error: apiError(
        409,
        'BOOKING_DATES_UNAVAILABLE',
        'Выбранные даты уже заняты другой бронью',
        traceId
      ),
    };
  }

  const days = validation.days;
  const rentalKopecks = item.price_per_day_kopecks * days;
  const commissionKopecks = Math.round(rentalKopecks * COMMISSION_RATE);

  // 6. Холдирование залога и создание брони.
  const booking = {
    booking_id: 'bkg_' + (db.bookings.length + 9001),
    item_id: itemId,
    renter_id: renterId,
    date_from: dateFrom,
    date_to: dateTo,
    days,
    rental_kopecks: rentalKopecks,
    deposit_hold_kopecks: item.deposit_kopecks,
    commission_kopecks: commissionKopecks,
    status: 'CONFIRMED',
    locker_id: item.locker_id,
    locker_code: item.locker_id
      ? String(1000 + Math.floor(Math.random() * 9000))
      : null,
    idempotency_key: idempotencyKey,
    created_at: new Date().toISOString(),
  };

  db.bookings.push(booking);
  enqueueNotification({
    type: 'booking_confirmed',
    booking_id: booking.booking_id,
    item_id: itemId,
    renter_id: renterId,
  });

  return { ok: true, data: booking, idempotent: false, traceId };
}

/* ===== Рендер каталога ===== */
function renderChips() {
  categoryChipsEl.innerHTML = CATEGORIES.map((category) => {
    const activeClass = category.id === state.category ? ' is-active' : '';
    return `<button class="chip${activeClass}" type="button" data-category="${category.id}">${category.label}</button>`;
  }).join('');
}

function renderSearchCategory() {
  searchCategoryEl.innerHTML = CATEGORIES.map(
    (category) => `<option value="${category.id}">${category.label}</option>`
  ).join('');
  searchCategoryEl.value = state.category;
}

function setCategory(categoryId) {
  state.category = categoryId;
  renderChips();
  renderSearchCategory();
  renderCatalog();
}

function cardTemplate(item) {
  const lockerBadge = item.locker_id
    ? `<span class="badge badge--gray">Локер ${item.locker_id}</span>`
    : '';

  return `
    <article class="card" data-item-id="${item.item_id}" tabindex="0" role="button"
             aria-label="${escapeHtml(item.title)}">
      <div class="photo-frame card__photo" data-label="Фото ${item.photos_count}"></div>
      <div class="card__body">
        <div class="card__price">${formatKopecks(item.price_per_day_kopecks)} <span>за сутки</span></div>
        <div class="card__title">${escapeHtml(item.title)}</div>
        <div class="card__meta">
          <span>${escapeHtml(item.building)}</span>
          <span>${formatDistance(item.distance_m)}</span>
        </div>
        <div class="card__badges">
          <span class="badge badge--green">Безопасная сделка</span>
          ${lockerBadge}
        </div>
      </div>
    </article>
  `;
}

function renderCatalog() {
  const query = state.search.trim().toLowerCase();

  let items = getGeoCatalog(state.building).filter((item) => {
    if (state.category !== 'all' && item.category_id !== state.category) return false;
    if (state.onlyLocker && !item.locker_id) return false;
    if (query && !item.title.toLowerCase().includes(query)) return false;
    return true;
  });

  if (state.sort === 'price_asc') {
    items.sort((a, b) => a.price_per_day_kopecks - b.price_per_day_kopecks);
  } else if (state.sort === 'price_desc') {
    items.sort((a, b) => b.price_per_day_kopecks - a.price_per_day_kopecks);
  } else {
    items.sort((a, b) => a.distance_m - b.distance_m);
  }

  catalogGridEl.innerHTML = items.length
    ? items.map(cardTemplate).join('')
    : '<div class="empty">Ничего не найдено. Попробуйте другую категорию или ЖК.</div>';

  const buildingLabel = state.building === 'all'
    ? 'все ЖК (демо)'
    : state.building;

  catalogMetaEl.textContent =
    `${buildingLabel} · найдено ${items.length} ${plural(items.length, 'вещь', 'вещи', 'вещей')}` +
    ` · демо-дата ${formatDateRu(TODAY_ISO)}`;
}

/* ===== Карточка вещи ===== */
function openItem(itemId) {
  const item = db.items.find((entry) => entry.item_id === itemId);
  if (!item) return;

  state.selectedItemId = itemId;
  state.lastBooking = null;
  state.lastIdempotencyKey = null;

  const owner = getUser(item.owner_id);

  modalGalleryEl.innerHTML = `
    <div class="photo-frame gallery__main" data-label="Фото 1 / ${item.photos_count}"></div>
    <div class="gallery__thumbs">
      <div class="photo-frame gallery__thumb" data-label="Фото 2"></div>
      <div class="photo-frame gallery__thumb" data-label="Фото 3"></div>
    </div>
    <div class="gallery__note">
      Фото- и видеофиксация состояния — 3 слота, съёмка прямо в приложении
    </div>
  `;

  modalTitleEl.textContent = item.title;

  modalPriceEl.innerHTML =
    `${formatKopecks(item.price_per_day_kopecks)} <span>за сутки</span>` +
    ` · залог ${formatKopecks(item.deposit_kopecks)}`;

  modalDescEl.textContent = item.description;

  const lockerLabel = item.locker_id
    ? `локер ${item.locker_id}`
    : 'передача из рук в руки';

  modalOwnerEl.innerHTML = `
    <div class="avatar">${escapeHtml(owner.name.slice(0, 1))}</div>
    <div>
      <div class="owner__name">${escapeHtml(owner.name)} · ★ ${owner.rating.toFixed(1)}</div>
      <div class="owner__meta">
        ${escapeHtml(item.building)} · ${formatDistance(item.distance_m)} от вас · ${lockerLabel}
      </div>
    </div>
  `;

  // Даты по умолчанию — ближайшее свободное окно на 2 суток.
  const free = findFreeRange(itemId, 2);
  dateFromEl.value = free.from;
  dateToEl.value = free.to;

  bookingResultEl.hidden = true;
  bookingResultEl.innerHTML = '';

  updateSummary();

  itemModalEl.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  itemModalEl.hidden = true;
  document.body.style.overflow = '';
  state.selectedItemId = null;
}

function updateSummary() {
  const item = getSelectedItem();
  if (!item) return;

  const dateFrom = dateFromEl.value;
  const dateTo = dateToEl.value;
  const validation = validateRange(dateFrom, dateTo);

  if (!validation.ok) {
    bookingSummaryEl.innerHTML =
      `<div class="summary__hint summary__hint--error">${escapeHtml(validation.error.message)}</div>`;
    return;
  }

  const days = validation.days;
  const rentalKopecks = item.price_per_day_kopecks * days;
  const totalKopecks = rentalKopecks + item.deposit_kopecks;
  const busy = isBusy(item.item_id, dateFrom, dateTo);

  const busyHint = busy
    ? '<div class="summary__hint summary__hint--error">Даты уже заняты: запрос вернёт 409 BOOKING_DATES_UNAVAILABLE</div>'
    : '';

  bookingSummaryEl.innerHTML = `
    ${busyHint}
    <div class="summary__row">
      <span>Срок</span>
      <span>${days} ${plural(days, 'день', 'дня', 'дней')}</span>
    </div>
    <div class="summary__row">
      <span>Аренда</span>
      <span>${formatKopecks(rentalKopecks)}</span>
    </div>
    <div class="summary__row">
      <span>Залог (холд на карте)</span>
      <span>${formatKopecks(item.deposit_kopecks)}</span>
    </div>
    <div class="summary__row summary__row--total">
      <span>Итого блокируется</span>
      <span>${formatKopecks(totalKopecks)}</span>
    </div>
    <div class="summary__note">
      Комиссия сервиса ${Math.round(COMMISSION_RATE * 100)}% удерживается с выплаты владельцу.
      Залог вернётся после проверки фотофиксации.
    </div>
  `;
}

/* ===== Результаты бронирования ===== */
function renderSuccess(result, title) {
  const booking = result.data;

  const idempotentNote = result.idempotent
    ? '<div class="result__note">Идемпотентный повтор: возвращена та же бронь, повторного списания нет.</div>'
    : '';

  const lockerLine = booking.locker_id
    ? `<li>Локер <b>${booking.locker_id}</b>, код доступа: <b>${booking.locker_code}</b></li>`
    : '<li>Локер не установлен — передача из рук в руки по договорённости</li>';

  const responseJson = {
    status: 201,
    data: {
      booking_id: booking.booking_id,
      item_id: booking.item_id,
      renter_id: booking.renter_id,
      date_from: booking.date_from,
      date_to: booking.date_to,
      days: booking.days,
      status: booking.status,
      rental_kopecks: booking.rental_kopecks,
      deposit_hold_kopecks: booking.deposit_hold_kopecks,
      commission_kopecks: booking.commission_kopecks,
      locker_id: booking.locker_id,
      locker_code: booking.locker_code,
    },
    traceId: result.traceId,
  };

  bookingResultEl.hidden = false;
  bookingResultEl.className = 'result result--ok';
  bookingResultEl.innerHTML = `
    <div class="result__head">✅ ${escapeHtml(title)}</div>
    ${idempotentNote}
    <ul>
      <li>Бронь: <b>${booking.booking_id}</b> · статус <b>${booking.status}</b></li>
      <li>
        Срок: ${formatDateRu(booking.date_from)} — ${formatDateRu(booking.date_to)}
        (${booking.days} ${plural(booking.days, 'день', 'дня', 'дней')})
      </li>
      <li>
        Аренда: ${formatKopecks(booking.rental_kopecks)}
        · залог (холд): ${formatKopecks(booking.deposit_hold_kopecks)}
      </li>
      ${lockerLine}
      <li>Владельцу отправлено push-уведомление (RabbitMQ → FCM)</li>
    </ul>
    <div class="result__actions">
      <button class="btn btn--ghost btn--small" id="repeatRequestButton" type="button">
        Повторить тот же запрос
      </button>
    </div>
    <details>
      <summary>JSON ответа API</summary>
      <pre class="result__json">${escapeHtml(JSON.stringify(responseJson, null, 2))}</pre>
    </details>
  `;
}

function renderError(error) {
  bookingResultEl.hidden = false;
  bookingResultEl.className = 'result result--error';
  bookingResultEl.innerHTML = `
    <div class="result__head">Ошибка ${error.status} · ${escapeHtml(error.code)}</div>
    <p class="result__message">${escapeHtml(error.message)}</p>
    <pre class="result__json">${escapeHtml(JSON.stringify(error, null, 2))}</pre>
  `;
}

function handleBook() {
  const itemId = state.selectedItemId;
  if (!itemId) return;

  const idempotencyKey =
    'idem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

  state.lastIdempotencyKey = idempotencyKey;

  const result = createBooking({
    itemId,
    dateFrom: dateFromEl.value,
    dateTo: dateToEl.value,
    idempotencyKey,
    renterId: CURRENT_USER_ID,
  });

  if (result.ok) {
    state.lastBooking = result.data;
    renderSuccess(result, 'Бронь создана');
  } else {
    state.lastBooking = null;
    renderError(result.error);
  }

  renderCatalog();
}

function repeatLastRequest() {
  if (!state.lastBooking || !state.lastIdempotencyKey) return;

  const result = createBooking({
    itemId: state.lastBooking.item_id,
    dateFrom: state.lastBooking.date_from,
    dateTo: state.lastBooking.date_to,
    idempotencyKey: state.lastIdempotencyKey,
    renterId: CURRENT_USER_ID,
  });

  renderSuccess(
    result,
    result.idempotent ? 'Повтор запроса (идемпотентность)' : 'Бронь создана'
  );
}

/* ===== Граничный сценарий: два одновременных запроса ===== */
function buildConcurrentBlock(label, result) {
  if (result.ok) {
    const lockerInfo = result.data.locker_id
      ? `локер ${result.data.locker_id}, код ${result.data.locker_code}`
      : 'передача из рук в руки';

    return `
      <div class="concurrent-block concurrent-block--ok">
        <b>${label}:</b> успех · бронь ${result.data.booking_id} · ${lockerInfo}
      </div>
    `;
  }

  return `
    <div class="concurrent-block concurrent-block--error">
      <b>${label}:</b> ошибка ${result.error.status} · ${escapeHtml(result.error.code)}
      — ${escapeHtml(result.error.message)}
      <span class="trace">traceId: ${result.error.traceId}</span>
    </div>
  `;
}

function handleConcurrentBooking() {
  const itemId = state.selectedItemId;
  if (!itemId) return;

  const dateFrom = dateFromEl.value;
  const dateTo = dateToEl.value;

  const keyA = 'idem_A_' + Date.now();
  const keyB = 'idem_B_' + Date.now();

  // Оба запроса выполняются синхронно, как будто пришли в одном тике.
  const resultA = createBooking({
    itemId, dateFrom, dateTo, idempotencyKey: keyA, renterId: CURRENT_USER_ID,
  });
  const resultB = createBooking({
    itemId, dateFrom, dateTo, idempotencyKey: keyB, renterId: 'usr_1025',
  });

  const successCount = [resultA, resultB].filter((result) => result.ok).length;

  let summaryNote;
  if (successCount === 1) {
    summaryNote = 'Создана ровно одна бронь, второй запрос получил 409 — как и ожидалось.';
  } else if (successCount === 0) {
    summaryNote = 'Оба запроса получили 409: даты уже заняты. Выберите свободные даты, чтобы увидеть гонку.';
  } else {
    summaryNote = 'Создано две брони — это ошибка, которой быть не должно.';
  }

  bookingResultEl.hidden = false;
  bookingResultEl.className = 'result result--neutral';
  bookingResultEl.innerHTML = `
    <div class="result__head">Граничный сценарий: два одновременных запроса</div>
    <p class="result__message">
      Даты ${formatDateRu(dateFrom)} — ${formatDateRu(dateTo)}. ${summaryNote}
    </p>
    ${buildConcurrentBlock('Запрос A — вы', resultA)}
    ${buildConcurrentBlock('Запрос B — сосед', resultB)}
  `;

  if (resultA.ok) {
    state.lastBooking = resultA.data;
    state.lastIdempotencyKey = keyA;
  }

  renderCatalog();
}

/* ===== Тост ===== */
let toastTimerId = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

/* ===== События ===== */
buildingSelectEl.addEventListener('change', () => {
  state.building = buildingSelectEl.value;
  renderCatalog();
});

searchInputEl.addEventListener('input', () => {
  state.search = searchInputEl.value;
  renderCatalog();
});

searchButtonEl.addEventListener('click', () => {
  state.search = searchInputEl.value;
  renderCatalog();
});

searchCategoryEl.addEventListener('change', () => {
  setCategory(searchCategoryEl.value);
});

sortSelectEl.addEventListener('change', () => {
  state.sort = sortSelectEl.value;
  renderCatalog();
});

onlyLockerCheckboxEl.addEventListener('change', () => {
  state.onlyLocker = onlyLockerCheckboxEl.checked;
  renderCatalog();
});

categoryChipsEl.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  setCategory(chip.dataset.category);
});

catalogGridEl.addEventListener('click', (event) => {
  const card = event.target.closest('.card');
  if (card) openItem(card.dataset.itemId);
});

catalogGridEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('.card');
  if (!card) return;
  event.preventDefault();
  openItem(card.dataset.itemId);
});

dateFromEl.addEventListener('change', updateSummary);
dateToEl.addEventListener('change', updateSummary);

bookButtonEl.addEventListener('click', handleBook);
concurrentButtonEl.addEventListener('click', handleConcurrentBooking);

bookingResultEl.addEventListener('click', (event) => {
  if (event.target.closest('#repeatRequestButton')) {
    repeatLastRequest();
  }
});

itemModalEl.addEventListener('click', (event) => {
  if (event.target.closest('[data-close]')) {
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !itemModalEl.hidden) {
    closeModal();
  }
});

loginButtonEl.addEventListener('click', () => {
  showToast('Вы вошли как Екатерина — арендатор (демо-режим)');
});

addItemButtonEl.addEventListener('click', () => {
  showToast('Публикация объявления появится в следующем спринте (демо)');
});

/* ===== Старт ===== */
function init() {
  buildingSelectEl.value = state.building;
  renderChips();
  renderSearchCategory();
  renderCatalog();
}

init();