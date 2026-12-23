// قايمة — parser for messy Arabic price lists
// Turns a list pasted from WhatsApp into a clean catalog: name, aliases, price, unit.

const AR_DIGITS = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٫': '.', '٬': '',
};

export const UNITS = ['كيلو', 'كجم', 'علبه', 'ازازه', 'كوبايه', 'طبق', 'قطعه', 'كيس', 'باكو', 'باكت',
  'لتر', 'متر', 'شريحه', 'ساندوتش', 'فنجان', 'برطمان', 'كرتونه', 'دسته', 'صحن', 'قرص', 'حبه'];

const UNIT_LOOKUP = new Map(UNITS.map((u) => [u, u]));

const CURRENCY = /(ج\.?\s?م|جنيه|جنية|egp|ريال|درهم|دينار|دولار|usd|\$|le|l\.e)/i;

const NUMBER_WORDS = {
  'نص': 0.5, 'نصف': 0.5, 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تنين': 2, 'تلاته': 3, 'ثلاثه': 3,
  'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'تسعه': 9, 'عشره': 10,
};

// Letters that Arabic writers swap freely; folding them makes matching survive it.
export function normalizeDigits(input) {
  return String(input).replace(/[٠-٩۰-۹٫٬]/g, (ch) => AR_DIGITS[ch] ?? ch);
}

export function fold(input) {
  return normalizeDigits(input)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // diacritics + tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[،؛]/g, ',')
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '') // bidi marks pasted from WhatsApp
    .replace(/\s+/g, ' ')
    .trim();
}

function findUnit(folded) {
  for (const word of folded.split(/[\s,]+/)) {
    const bare = word.replace(/[^\u0621-\u064A]/g, '');
    if (!bare) continue;
    const hit = UNIT_LOOKUP.get(bare) || UNIT_LOOKUP.get(bare.replace(/^ال/, ''));
    if (hit) return hit;
  }
  return '';
}

function findPrice(raw) {
  const text = normalizeDigits(raw).replace(CURRENCY, (m) => ` ${m} `);
  // A range like "20-25" is a real answer, not a parse failure: keep the low end and say so.
  const range = text.match(/(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)/);
  if (range) {
    return { price: Number(range[1]), range: [Number(range[1]), Number(range[2])] };
  }
  const numbers = [...text.matchAll(/(\d+(?:\.\d+)?)/g)];
  if (!numbers.length) return { price: null, range: null };
  // The price is the number next to a currency marker if there is one, else the last number.
  const withCurrency = numbers.find((m) => {
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
    return CURRENCY.test(after);
  });
  const chosen = withCurrency || numbers[numbers.length - 1];
  return { price: Number(chosen[1]), range: null };
}

function splitAliases(raw) {
  const groups = [...raw.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const aliases = [];
  for (const group of groups) {
    for (const part of group.split(/[,،/]|\s+أو\s+/)) {
      const clean = part.trim();
      if (clean) aliases.push(clean);
    }
  }
  return { aliases, withoutParens: raw.replace(/\([^)]*\)/g, ' ') };
}

function cleanName(raw) {
  let name = normalizeDigits(raw)
    .replace(CURRENCY, ' ')
    .replace(/\d+(?:\.\d+)?/g, ' ')
    .replace(/[-–~:=+•|]/g, ' ')
    .replace(/\bبـ?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // drop a unit word and a leading quantity word from the visible name
  const words = name.split(' ');
  const kept = [];
  for (const word of words) {
    const bare = fold(word).replace(/[^\u0621-\u064A]/g, '');
    if (UNIT_LOOKUP.get(bare) || UNIT_LOOKUP.get(bare.replace(/^ال/, ''))) continue;
    if (NUMBER_WORDS[bare] !== undefined) continue;
    kept.push(word);
  }
  return kept.join(' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
}

export function parseLine(raw) {
  const original = String(raw);
  const folded = fold(original);
  if (!folded) return { type: 'blank', raw: original };

  const hasDigit = /\d/.test(folded);
  const looksLikeHeading = !hasDigit && /[:：]\s*$/.test(folded) && folded.length <= 40;
  if (looksLikeHeading) {
    const display = normalizeDigits(original).trim().replace(/[:：]\s*$/, '').trim();
    return { type: 'section', raw: original, section: display };
  }

  const { aliases, withoutParens } = splitAliases(original);
  const { price, range } = findPrice(withoutParens);
  const unit = findUnit(fold(withoutParens));
  const name = cleanName(withoutParens);

  if (!name && price === null) return { type: 'junk', raw: original };

  const confidence = price === null ? 'needs_review' : name ? 'high' : 'medium';
  return {
    type: 'item',
    raw: original,
    name,
    aliases,
    price,
    range,
    unit,
    confidence,
  };
}

export function parseList(text) {
  const lines = String(text).split(/\r?\n/);
  const items = [];
  const junk = [];
  let section = '';

  for (const line of lines) {
    const parsed = parseLine(line);
    if (parsed.type === 'section') {
      section = parsed.section;
      continue;
    }
    if (parsed.type === 'blank') continue;
    if (parsed.type === 'junk') {
      junk.push(parsed.raw);
      continue;
    }
    items.push({ ...parsed, section });
  }

  const priced = items.filter((item) => item.price !== null);
  const total = priced.reduce((sum, item) => sum + item.price, 0);
  return {
    items,
    junk,
    stats: {
      lines: items.length,
      priced: priced.length,
      needsReview: items.filter((item) => item.confidence === 'needs_review').length,
      average: priced.length ? Math.round((total / priced.length) * 100) / 100 : 0,
      sections: [...new Set(items.map((item) => item.section).filter(Boolean))],
    },
  };
}

// The shape a shop bot wants: one object per product, aliases included.
export function toCatalog(items) {
  return items
    .filter((item) => item.name && item.price !== null)
    .map((item) => ({
      name: item.name,
      aliases: item.aliases,
      price: item.price,
      unit: item.unit || 'قطعة',
      section: item.section || '',
    }));
}

export function toCsv(items) {
  const rows = [['name', 'aliases', 'price', 'unit', 'section']];
  for (const item of toCatalog(items)) {
    rows.push([item.name, item.aliases.join('|'), item.price, item.unit, item.section]);
  }
  return rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
}
