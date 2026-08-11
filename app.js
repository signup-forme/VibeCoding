const KEY = 'one-cup-records-v1';
const modal = document.querySelector('#drinkModal');
const form = document.querySelector('#drinkForm');
const list = document.querySelector('#recordsList');
const empty = document.querySelector('#emptyState');
const toast = document.querySelector('#toast');
let records = JSON.parse(localStorage.getItem(KEY) || '[]');

const normalize = (value) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ko-KR');
const money = (value) => new Intl.NumberFormat('ko-KR').format(value);

function getCurrentMonthRecords() {
  const now = new Date();
  return records.filter((record) => {
    const date = new Date(record.createdAt);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
}

function render() {
  const current = getCurrentMonthRecords();
  const grouped = new Map();
  current.forEach((record) => {
    const franchiseKey = normalize(record.franchise);
    if (!grouped.has(franchiseKey)) grouped.set(franchiseKey, { name: record.franchise, drinks: new Map(), locations: new Set() });
    const franchise = grouped.get(franchiseKey);
    franchise.locations.add(record.location);
    const drinkKey = normalize(record.drink);
    if (!franchise.drinks.has(drinkKey)) franchise.drinks.set(drinkKey, { name: record.drink, count: 0, total: 0, locations: new Set() });
    const drink = franchise.drinks.get(drinkKey);
    drink.count += 1; drink.total += record.price; drink.locations.add(record.location);
  });

  const count = current.length;
  const cost = current.reduce((sum, record) => sum + record.price, 0);
  document.querySelector('#totalCount').textContent = money(count);
  document.querySelector('#totalCost').textContent = money(cost);
  document.querySelector('#recordTypes').textContent = `${[...grouped.values()].reduce((n, group) => n + group.drinks.size, 0)}가지 음료`;
  document.querySelector('#monthLabel').textContent = `${new Date().getMonth() + 1}월의 기록`;
  empty.hidden = count > 0;
  list.innerHTML = '';
  grouped.forEach((franchise) => {
    const card = document.createElement('article');
    card.className = 'franchise-card';
    const locationText = franchise.locations.size === 1 ? [...franchise.locations][0] : `${[...franchise.locations][0]} 외 ${franchise.locations.size - 1}곳`;
    card.innerHTML = `<div class="franchise-head"><span class="store-logo">${escapeHtml(franchise.name.slice(0, 1))}</span><span class="franchise-name">${escapeHtml(franchise.name)}</span><span class="branch-note">${escapeHtml(locationText)}</span></div>`;
    franchise.drinks.forEach((drink) => {
      const locations = [...drink.locations].join(', ');
      card.insertAdjacentHTML('beforeend', `<div class="drink-row"><span class="drink-dot"></span><div class="drink-info"><span class="drink-name">${escapeHtml(drink.name)}</span><span class="drink-location">${escapeHtml(locations)}</span></div><span class="drink-price">${money(drink.total)}원</span><span class="quantity">×${drink.count}</span></div>`);
    });
    list.appendChild(card);
  });
}

function escapeHtml(text) { const el = document.createElement('span'); el.textContent = text; return el.innerHTML; }
function showToast(message) { toast.textContent = message; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2200); }

document.querySelector('#openModal').addEventListener('click', () => modal.showModal());
document.querySelector('#closeModal').addEventListener('click', () => modal.close());
modal.addEventListener('click', (event) => { if (event.target === modal) modal.close(); });
document.querySelector('[name="price"]').addEventListener('input', (event) => { event.target.value = event.target.value.replace(/[^0-9]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ','); });
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const price = Number(String(data.get('price')).replaceAll(',', ''));
  if (!price || price < 1) return;
  records.push({ franchise: data.get('franchise').trim(), location: data.get('location').trim(), drink: data.get('drink').trim(), price, createdAt: new Date().toISOString() });
  localStorage.setItem(KEY, JSON.stringify(records));
  form.reset(); modal.close(); render(); showToast('한 잔을 기록했어요 ☕');
});
document.querySelector('#resetButton').addEventListener('click', () => {
  if (!records.length || !confirm('모든 음료 기록을 지울까요?')) return;
  records = []; localStorage.removeItem(KEY); render(); showToast('기록을 초기화했어요.');
});
render();
