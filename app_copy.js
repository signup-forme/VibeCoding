const KEY = 'one-cup-records-copy-v3';
const LEGACY_KEYS = ['one-cup-records-copy-v2', 'one-cup-records-v1'];
const FRANCHISES = [
  '\uacf5\ucc28',
  '\ub9e4\uba38\ub4dc\ucee4\ud53c',
  '\uba54\uac00\ucee4\ud53c',
  '\uc2a4\ud0c0\ubc85\uc2a4',
  '\uc544\ub9c8\uc2a4\ube48',
  '\uc774\ub514\uc57c',
  '\ucef4\ud3ec\uc988\ucee4\ud53c',
  '\ud30c\uc2a4\ucfe0\uce58',
  '\ud3f4 \ubc14\uc14b',
  '\ud560\ub9ac\uc2a4',
];

const modal = document.querySelector('#drinkModal');
const confirmModal = document.querySelector('#franchiseConfirmModal');
const form = document.querySelector('#drinkForm');
const list = document.querySelector('#recordsList');
const empty = document.querySelector('#emptyState');
const toast = document.querySelector('#toast');
const editButton = document.querySelector('#editButton');
const saveButton = form.querySelector('.save-button');
const title = document.querySelector('#modalTitle');
const dateInput = form.elements.date;
const franchiseInput = form.elements.franchise;
const locationInput = form.elements.location;
const drinkInput = form.elements.drink;
const priceInput = form.elements.price;
const franchiseMessage = document.querySelector('#franchiseConfirmMessage');
const confirmYes = document.querySelector('#confirmYes');
const confirmNo = document.querySelector('#confirmNo');
const confirmBack = document.querySelector('#confirmBack');

let records = loadRecords();
let pendingRecord = null;
let editingRecordId = null;
let editMode = false;

function newId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return `record-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function stripTerminalStore(value) {
  return String(value || '').trim().replace(/\s*\uC810$/, '').trim();
}

function normalize(value) {
  return String(value || '').trim().replace(/\s+/g, '').toLocaleLowerCase('ko-KR');
}

function normalizeStore(value) {
  return normalize(stripTerminalStore(value));
}

function displayStore(value) {
  const cleaned = stripTerminalStore(value);
  return cleaned ? `${cleaned}\uC810` : '';
}

function money(value) {
  return new Intl.NumberFormat('ko-KR').format(Number(value) || 0);
}

function today() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function escapeHtml(text) {
  const element = document.createElement('span');
  element.textContent = String(text);
  return element.innerHTML;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2200);
}

function isValidRecord(record) {
  return Boolean(
    record
      && typeof record.id === 'string'
      && typeof record.franchise === 'string' && record.franchise.trim()
      && typeof record.location === 'string' && stripTerminalStore(record.location)
      && typeof record.drink === 'string' && record.drink.trim()
      && Number.isFinite(Number(record.price)) && Number(record.price) > 0
      && isValidDate(record.date),
  );
}

function normalizeLegacyRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const next = {
    id: typeof record.id === 'string' && record.id ? record.id : newId(),
    franchise: String(record.franchise || '').trim(),
    location: String(record.location || '').trim(),
    drink: String(record.drink || '').trim(),
    price: Number(record.price),
    date: String(record.date || '').trim() || String(record.createdAt || '').slice(0, 10),
    createdAt: typeof record.createdAt === 'string' && !Number.isNaN(Date.parse(record.createdAt)) ? record.createdAt : new Date().toISOString(),
  };
  return isValidRecord(next) ? next : null;
}

function loadRecords() {
  for (const key of [KEY, ...LEGACY_KEYS]) {
    const stored = localStorage.getItem(key);
    if (!stored) continue;
    try {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) continue;
      const normalized = parsed.map(normalizeLegacyRecord).filter(Boolean);
      if (normalized.length) return normalized;
    } catch {
      // Malformed storage is ignored.
    }
  }
  return [];
}

function persistRecords() {
  localStorage.setItem(KEY, JSON.stringify(records));
}

function saveCurrentState(message) {
  persistRecords();
  render();
  showToast(message);
}

function objectParticle(name) {
  const last = name.charCodeAt(name.length - 1);
  return (last - 0xac00) % 28 === 0 ? '\ub97c' : '\uc744';
}

function levenshtein(first, second) {
  const row = Array.from({ length: second.length + 1 }, (_, index) => index);
  for (let i = 1; i <= first.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= second.length; j += 1) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (first[i - 1] === second[j - 1] ? 0 : 1));
      previous = old;
    }
  }
  return row[second.length];
}

function likelyFranchise(input) {
  const typed = normalize(input);
  if (!typed) return null;
  const candidates = FRANCHISES.map((name) => ({ name, distance: levenshtein(typed, normalize(name)) }))
    .sort((a, b) => a.distance - b.distance);
  const best = candidates[0];
  const threshold = typed.length <= 4 ? 1 : Math.max(1, Math.floor(typed.length * 0.28));
  return typed !== normalize(best.name) && best.distance <= threshold ? best.name : null;
}

function currentMonthRecords() {
  const now = new Date();
  return records.filter((record) => {
    const date = new Date(`${record.date}T00:00:00`);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
}

function groupByDate(source) {
  return source.reduce((dates, record) => {
    if (!dates.has(record.date)) dates.set(record.date, []);
    dates.get(record.date).push(record);
    return dates;
  }, new Map());
}

function groupedCountsByDate(source) {
  return source.reduce((dates, record) => {
    if (!dates.has(record.date)) dates.set(record.date, new Map());
    const franchises = dates.get(record.date);
    const franchiseKey = normalize(record.franchise);
    if (!franchises.has(franchiseKey)) franchises.set(franchiseKey, { name: record.franchise, drinks: new Map(), locations: new Map() });
    const franchise = franchises.get(franchiseKey);
    const storeKey = normalizeStore(record.location);
    if (!franchise.locations.has(storeKey)) franchise.locations.set(storeKey, displayStore(record.location));
    const drinkKey = normalize(record.drink);
    if (!franchise.drinks.has(drinkKey)) franchise.drinks.set(drinkKey, { name: record.drink, count: 0, total: 0, locations: new Map() });
    const drink = franchise.drinks.get(drinkKey);
    if (!drink.locations.has(storeKey)) drink.locations.set(storeKey, displayStore(record.location));
    drink.count += 1;
    drink.total += Number(record.price);
    return dates;
  }, new Map());
}

function findRecordIndex(id) {
  return records.findIndex((record) => record.id === id);
}

function findRecordById(id) {
  return records.find((record) => record.id === id) || null;
}

function updateFormState() {
  saveButton.textContent = editingRecordId ? '\uc218\uc815 \uc644\ub8cc' : '\uae30\ub85d \uc644\ub8cc';
  title.textContent = editingRecordId ? '\uc74c\ub8cc \uae30\ub85d \uc218\uc815\ud558\uae30' : '\uc74c\ub8cc \uae30\ub85d\ud558\uae30';
}

function openCreateModal() {
  editingRecordId = null;
  form.reset();
  dateInput.value = today();
  updateFormState();
  modal.showModal();
}

function openEditModal(record) {
  editingRecordId = record.id;
  franchiseInput.value = record.franchise;
  locationInput.value = stripTerminalStore(record.location);
  drinkInput.value = record.drink;
  priceInput.value = money(record.price);
  dateInput.value = record.date;
  updateFormState();
  modal.showModal();
}

function closeEditModal() {
  if (modal.open) modal.close();
  editingRecordId = null;
  updateFormState();
}

function moveRecord(id, direction) {
  const index = findRecordIndex(id);
  if (index < 0) return;
  const current = records[index];
  let targetIndex = index + direction;
  while (targetIndex >= 0 && targetIndex < records.length && records[targetIndex].date !== current.date) {
    targetIndex += direction;
  }
  if (targetIndex < 0 || targetIndex >= records.length) return;
  const next = records[targetIndex];
  if (next.date !== current.date) return;
  records.splice(index, 1);
  records.splice(targetIndex, 0, current);
  saveCurrentState('\uae30\ub85d \uc21c\uc11c\ub97c \ubc14\uafbc\ub2e4.');
}

function deleteRecord(id) {
  if (!findRecordById(id)) return;
  if (!confirm('\uc774 \uc74c\ub8cc \uae30\ub85d\uc744 \uc9c0\uc6b8\uae4c\uc694?')) return;
  records = records.filter((entry) => entry.id !== id);
  saveCurrentState('\uae30\ub85d\uc744 \uc0ad\uc81c\ud588\uc5b4\uc694.');
}

function renderEditRecord(record) {
  return `
    <article class="edit-record" data-id="${escapeHtml(record.id)}">
      <div class="edit-record-main">
        <strong>${escapeHtml(record.franchise)}</strong>
        <p class="edit-record-meta">${escapeHtml(displayStore(record.location))} \u00b7 ${escapeHtml(record.drink)} \u00b7 ${money(record.price)}\uc6d0 \u00b7 ${escapeHtml(record.date)}</p>
        <div class="edit-fields">
          <label>\ud504\ub79c\ucc28\uc774\uc988<input name="franchise" value="${escapeHtml(record.franchise)}" /></label>
          <label>\uc810\ud3ec \uc704\uce58<input name="location" value="${escapeHtml(stripTerminalStore(record.location))}" /></label>
          <label>\uba54\ub274<input name="drink" value="${escapeHtml(record.drink)}" /></label>
          <label>\uac00\uaca9<input name="price" inputmode="numeric" value="${escapeHtml(money(record.price))}" /></label>
          <label>\ub0a0\uc9dc<input name="date" type="date" value="${escapeHtml(record.date)}" /></label>
        </div>
      </div>
      <div class="edit-controls">
        <button class="edit-action" type="button" data-action="save">\ud3b8\uc9d1 \uc800\uc7a5</button>
        <button class="move-button" type="button" data-action="up">\uc704</button>
        <button class="move-button" type="button" data-action="down">\uc544\ub798</button>
        <button class="delete-button" type="button" data-action="delete">\uc0ad\uc81c</button>
      </div>
    </article>
  `;
}

function render() {
  const thisMonth = currentMonthRecords();
  document.querySelector('#totalCount').textContent = new Intl.NumberFormat('ko-KR').format(thisMonth.length);
  document.querySelector('#totalCost').textContent = money(thisMonth.reduce((sum, record) => sum + Number(record.price), 0));
  document.querySelector('#monthLabel').textContent = `${new Date().getMonth() + 1}\uc6d4\uc758 \uae30\ub85d`;
  document.querySelector('#recordTypes').textContent = `${[...groupedCountsByDate(records).values()].reduce((total, franchises) => total + [...franchises.values()].reduce((count, franchise) => count + franchise.drinks.size, 0), 0)}\uac00\uc9c0 \uc74c\ub8cc`;

  empty.hidden = records.length > 0;
  list.className = editMode ? 'edit-mode-list' : '';
  document.body.classList.toggle('editing', editMode);

  if (editMode) {
    list.innerHTML = records.map((record) => renderEditRecord(record)).join('');
    return;
  }

  const groups = groupByDate(records);
  list.innerHTML = '';

  [...groups.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .forEach(([date, items]) => {
      const daySection = document.createElement('section');
      daySection.className = 'date-group';
      daySection.innerHTML = `<h3 class="date-heading"><time datetime="${date}">${new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(`${date}T00:00:00`))}</time></h3>`;

      const franchises = new Map();
      items.forEach((record) => {
        const franchiseKey = normalize(record.franchise);
        if (!franchises.has(franchiseKey)) franchises.set(franchiseKey, { name: record.franchise, drinks: new Map(), locations: new Map() });
        const franchise = franchises.get(franchiseKey);
        const storeKey = normalizeStore(record.location);
        if (!franchise.locations.has(storeKey)) franchise.locations.set(storeKey, displayStore(record.location));
        const drinkKey = normalize(record.drink);
        if (!franchise.drinks.has(drinkKey)) franchise.drinks.set(drinkKey, { name: record.drink, count: 0, total: 0, locations: new Map() });
        const drink = franchise.drinks.get(drinkKey);
        if (!drink.locations.has(storeKey)) drink.locations.set(storeKey, displayStore(record.location));
        drink.count += 1;
        drink.total += Number(record.price);
      });

      franchises.forEach((franchise) => {
        const card = document.createElement('article');
        card.className = 'franchise-card';
        const locations = [...franchise.locations.values()];
        const locationText = locations.length === 1 ? locations[0] : `${locations[0]} \uc678 ${locations.length - 1}\uacf3`;
        card.innerHTML = `
          <div class="franchise-head">
            <span class="store-logo">${escapeHtml(franchise.name.slice(0, 1))}</span>
            <span class="franchise-name">${escapeHtml(franchise.name)}</span>
            <span class="branch-note">${escapeHtml(locationText)}</span>
          </div>
        `;

        franchise.drinks.forEach((drink) => {
          card.insertAdjacentHTML('beforeend', `
            <div class="drink-row">
              <span class="drink-dot"></span>
              <div class="drink-info">
                <span class="drink-name">${escapeHtml(drink.name)}</span>
                <span class="drink-location">${escapeHtml([...drink.locations.values()].join(', '))}</span>
              </div>
              <span class="drink-price">${money(drink.total)}\uc6d0</span>
              <span class="quantity">x${drink.count}</span>
            </div>
          `);
        });

        daySection.appendChild(card);
      });

      list.appendChild(daySection);
    });
}

editButton.addEventListener('click', () => {
  editMode = !editMode;
  editButton.textContent = editMode ? '\ud3b8\uc9d1 \uc885\ub8cc' : '\ud3b8\uc9d1';
  render();
});

document.querySelector('#openModal').addEventListener('click', openCreateModal);
document.querySelector('#closeModal').addEventListener('click', closeEditModal);
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeEditModal();
});

confirmModal.addEventListener('click', (event) => {
  if (event.target === confirmModal) {
    pendingRecord = null;
    confirmModal.close();
    modal.showModal();
  }
});

priceInput.addEventListener('input', (event) => {
  event.target.value = event.target.value.replace(/[^0-9]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const franchise = String(data.get('franchise') || '').trim();
  const location = stripTerminalStore(String(data.get('location') || ''));
  const drink = String(data.get('drink') || '').trim();
  const date = String(data.get('date') || '').trim();
  const price = Number(String(data.get('price') || '').replaceAll(',', ''));

  if (!franchise || !location || !drink || !isValidDate(date) || !Number.isFinite(price) || price <= 0) return;

  const baseRecord = {
    id: editingRecordId || newId(),
    franchise,
    location,
    drink,
    price,
    date,
    createdAt: editingRecordId ? (findRecordById(editingRecordId)?.createdAt || new Date().toISOString()) : new Date().toISOString(),
  };

  const suggestion = likelyFranchise(baseRecord.franchise);
  if (suggestion) {
    pendingRecord = baseRecord;
    franchiseMessage.textContent = `\uc5b4\ub5a4 ${suggestion}${objectParticle(suggestion)} \ucc3e\uc73c\uc2dc\ub098\uc694?`;
    modal.close();
    confirmModal.showModal();
    return;
  }

  if (editingRecordId) {
    const index = findRecordIndex(editingRecordId);
    if (index < 0) return;
    records[index] = baseRecord;
    editingRecordId = null;
    closeEditModal();
    saveCurrentState('\uae30\ub85d\uc744 \uc218\uc815\ud588\uc5b4\uc694.');
    return;
  }

  records.push(baseRecord);
  pendingRecord = null;
  form.reset();
  dateInput.value = today();
  closeEditModal();
  saveCurrentState('\ud55c \uc794\uc744 \uae30\ub85d\ud588\uc5b4\uc694 \u2615');
});

confirmYes.addEventListener('click', () => {
  if (!pendingRecord) return;
  pendingRecord.franchise = likelyFranchise(pendingRecord.franchise) || pendingRecord.franchise;
  confirmModal.close();

  if (editingRecordId) {
    const index = findRecordIndex(editingRecordId);
    if (index >= 0) {
      records[index] = pendingRecord;
      editingRecordId = null;
      pendingRecord = null;
      closeEditModal();
      saveCurrentState('\uae30\ub85d\uc744 \uc218\uc815\ud588\uc5b4\uc694.');
    }
    return;
  }

  records.push({ ...pendingRecord, id: newId() });
  pendingRecord = null;
  form.reset();
  dateInput.value = today();
  closeEditModal();
  saveCurrentState('\ud55c \uc794\uc744 \uae30\ub85d\ud588\uc5b4\uc694 \u2615');
});

confirmNo.addEventListener('click', () => {
  if (!pendingRecord) return;
  const data = pendingRecord;
  pendingRecord = null;
  confirmModal.close();

  if (editingRecordId) {
    const index = findRecordIndex(editingRecordId);
    if (index >= 0) {
      records[index] = data;
      editingRecordId = null;
      closeEditModal();
      saveCurrentState('\uae30\ub85d\uc744 \uc218\uc815\ud588\uc5b4\uc694.');
    }
    return;
  }

  records.push({ ...data, id: newId() });
  form.reset();
  dateInput.value = today();
  closeEditModal();
  saveCurrentState('\ud55c \uc794\uc744 \uae30\ub85d\ud588\uc5b4\uc694 \u2615');
});

confirmBack.addEventListener('click', () => {
  pendingRecord = null;
  confirmModal.close();
  modal.showModal();
});

list.addEventListener('click', (event) => {
  if (!editMode) return;
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const card = event.target.closest('[data-id]');
  if (!card) return;
  const id = card.dataset.id;
  const action = button.dataset.action;

  if (action === 'delete') {
    deleteRecord(id);
    return;
  }

  if (action === 'up') {
    moveRecord(id, -1);
    return;
  }

  if (action === 'down') {
    moveRecord(id, 1);
    return;
  }

  if (action === 'save') {
    const next = {
      id,
      franchise: card.querySelector('[name="franchise"]').value.trim(),
      location: stripTerminalStore(card.querySelector('[name="location"]').value),
      drink: card.querySelector('[name="drink"]').value.trim(),
      price: Number(card.querySelector('[name="price"]').value.replaceAll(',', '')),
      date: card.querySelector('[name="date"]').value,
      createdAt: findRecordById(id)?.createdAt || new Date().toISOString(),
    };

    if (!next.franchise || !next.location || !next.drink || !isValidDate(next.date) || !Number.isFinite(next.price) || next.price <= 0) {
      showToast('\uc785\ub825\uac12\uc744 \ub2e4\uc2dc \ud655\uc778\ud574 \uc8fc\uc138\uc694.');
      return;
    }

    const suggestion = likelyFranchise(next.franchise);
    if (suggestion && !confirm(`\uc5b4\ub5a4 ${suggestion}${objectParticle(suggestion)} \ucc3e\uc73c\uc2dc\ub098\uc694?`)) {
      return;
    }
    next.franchise = suggestion || next.franchise;

    const index = findRecordIndex(id);
    if (index < 0) return;
    records[index] = next;
    saveCurrentState('\uae30\ub85d\uc744 \uc218\uc815\ud588\uc5b4\uc694.');
  }
});

document.querySelector('#resetButton').addEventListener('click', () => {
  if (!records.length || !confirm('\ubaa8\ub4e0 \uc74c\ub8cc \uae30\ub85d\uc744 \uc9c0\uc6b8\uae4c\uc694?')) return;
  records = [];
  localStorage.removeItem(KEY);
  render();
  showToast('\uae30\ub85d\uc744 \ucd08\uae30\ud654\ud588\uc5b4\uc694.');
});

dateInput.value = today();
updateFormState();
render();
