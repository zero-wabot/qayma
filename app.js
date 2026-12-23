import { parseList, toCatalog, toCsv } from './parser.js';

const sample = `قايمة أسعار كشري التحرير
المشروبات:
بيبسي (ببسي، كولا، بيبسي كانز) ازازة ١٥
عصير مانجو كوباية ٢٥
مياه معدنية ٥

الأكل:
كشري كبير ٤٥ ج.م
كشري وسط ٣٥
كشري صغير ٣٠
رز بلبن - ٢٠
سلطة طحينة ١٠
مكرونة بالبشاميل (مكرونه، بشاميل) طبق 55 جنيه
فراخ مشوية 90
شوربة عدس 15
توستة جبنة 20-25
ساندوتش فول ٨
شاي بالنعناع`;

const el = {
  input: document.getElementById('input'),
  parse: document.getElementById('parse'),
  sample: document.getElementById('sample'),
  clear: document.getElementById('clear'),
  table: document.getElementById('rows'),
  empty: document.getElementById('empty'),
  stats: document.getElementById('stats'),
  review: document.getElementById('review'),
  reviewList: document.getElementById('review-list'),
  copyJson: document.getElementById('copy-json'),
  copyCsv: document.getElementById('copy-csv'),
  status: document.getElementById('status'),
};

let current = { items: [] };

function badge(confidence) {
  const labels = { high: 'مؤكد', medium: 'سعر بس', needs_review: 'محتاج مراجعة' };
  return `<span class="badge ${confidence}">${labels[confidence] || confidence}</span>`;
}

function render(result) {
  current = result;
  const priced = result.items.filter((item) => item.name && item.price !== null);
  const review = result.items.filter((item) => !item.name || item.price === null);

  el.table.innerHTML = priced
    .map(
      (item, index) => `
      <tr data-index="${index}">
        <td><input class="cell name" value="${escapeHtml(item.name)}" data-field="name"></td>
        <td><input class="cell aliases" value="${escapeHtml(item.aliases.join('، '))}" data-field="aliases" placeholder="كلمات بديلة"></td>
        <td><input class="cell price" value="${item.price ?? ''}" data-field="price" inputmode="decimal"></td>
        <td><input class="cell unit" value="${escapeHtml(item.unit || 'قطعة')}" data-field="unit"></td>
        <td class="section">${escapeHtml(item.section || '—')}</td>
      </tr>`
    )
    .join('');

  el.empty.hidden = priced.length > 0;
  el.review.hidden = review.length === 0;
  el.reviewList.innerHTML = review
    .map((item) => `<li>${escapeHtml(item.raw.trim())} ${badge(item.confidence)}</li>`)
    .join('');

  el.stats.innerHTML = [
    ['منتجات بسعر', priced.length],
    ['محتاج مراجعة', review.length],
    ['متوسط السعر', result.stats.average ? `${result.stats.average} ج.م` : '—'],
    ['أقسام', result.stats.sections.length],
  ]
    .map(([label, value]) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`)
    .join('');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function readBack() {
  // The table is the source of truth after the first parse: edits win.
  const priced = current.items.filter((item) => item.name && item.price !== null);
  const rows = [...el.table.querySelectorAll('tr')];
  rows.forEach((row, index) => {
    const item = priced[index];
    if (!item) return;
    for (const input of row.querySelectorAll('input')) {
      const field = input.dataset.field;
      if (field === 'price') item.price = input.value === '' ? null : Number(input.value);
      else if (field === 'aliases') item.aliases = input.value.split(/[,،]/).map((a) => a.trim()).filter(Boolean);
      else item[field] = input.value;
    }
  });
}

function run() {
  const result = parseList(el.input.value);
  render(result);
  el.status.textContent = `${result.items.length} سطر اتقرا`;
}

el.parse.addEventListener('click', run);
el.sample.addEventListener('click', () => {
  el.input.value = sample;
  run();
});
el.clear.addEventListener('click', () => {
  el.input.value = '';
  render({ items: [], junk: [], stats: { average: 0, sections: [] } });
  el.status.textContent = '';
});

el.table.addEventListener('input', readBack);

el.copyJson.addEventListener('click', async () => {
  readBack();
  const json = JSON.stringify(toCatalog(current.items), null, 2);
  try {
    await navigator.clipboard.writeText(json);
    el.status.textContent = 'الـJSON اتنسخ';
  } catch {
    el.status.textContent = 'المتصفح منع النسخ — نزّل الملف';
  }
});

el.copyCsv.addEventListener('click', () => {
  readBack();
  const blob = new Blob(['\uFEFF' + toCsv(current.items)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'qayma.csv';
  link.click();
  URL.revokeObjectURL(link.href);
  el.status.textContent = 'الـCSV اتنزل';
});

render({ items: [], junk: [], stats: { average: 0, sections: [] } });
