import { parseList, parseLine, toCatalog, toCsv, fold } from './parser.js';

let passed = 0;
const failures = [];

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed += 1;
  else failures.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// Arabic-Indic digits
check('arabic-indic digits', fold('١٥ ج.م'), '15 ج.م');
check('persian digits', fold('۲۵'), '25');

// a normal line with aliases, unit and price
const pepsi = parseLine('بيبسي (ببسي، كولا، بيبسي كانز) ازازة ١٥');
check('pepsi name', pepsi.name, 'بيبسي');
check('pepsi aliases', pepsi.aliases, ['ببسي', 'كولا', 'بيبسي كانز']);
check('pepsi price', pepsi.price, 15);
check('pepsi unit', pepsi.unit, 'ازازه');
check('pepsi confidence', pepsi.confidence, 'high');

// currency word after the number
const koshary = parseLine('كشري كبير ٤٥ ج.م');
check('koshary name', koshary.name, 'كشري كبير');
check('koshary price', koshary.price, 45);

// dash separator
const rice = parseLine('رز بلبن - ٢٠');
check('rice name', rice.name, 'رز بلبن');
check('rice price', rice.price, 20);

// price range keeps the low end and reports the range
const toast = parseLine('توستة جبنة 20-25');
check('range price', toast.price, 20);
check('range kept', toast.range, [20, 25]);

// unit word in the middle
const molokhia = parseLine('ملوخية كيلو 30');
check('molokhia unit', molokhia.unit, 'كيلو');
check('molokhia name', molokhia.name, 'ملوخية');

// a line with no price is kept for review, not dropped
const noPrice = parseLine('شاي بالنعناع');
check('no price', noPrice.price, null);
check('no price confidence', noPrice.confidence, 'needs_review');

// section headings
const list = parseList(`قايمة أسعار
المشروبات:
بيبسي ١٥
عصير مانجو ٢٥

الأكل:
كشري كبير ٤٥
سلطة 10`);
check('items count', list.items.length, 5);
check('sections', list.stats.sections, ['المشروبات', 'الأكل']);
check('section assigned', list.items[1].section, 'المشروبات');
check('section switched', list.items[3].section, 'الأكل');
check('stats priced', list.stats.priced, 4);

// the catalog shape is what a bot consumes
const catalog = toCatalog(list.items);
check('catalog first', catalog[0], { name: 'بيبسي', aliases: [], price: 15, unit: 'قطعة', section: 'المشروبات' });

// csv export
const csv = toCsv(list.items);
check('csv header', csv.split('\n')[0], '"name","aliases","price","unit","section"');
check('csv rows', csv.split('\n').length, 5);

// "نص فرخة" is half a chicken at full price, not quantity 0.5 × price
const half = parseLine('نص فرخة 45');
check('half chicken name', half.name, 'فرخة');
check('half chicken price', half.price, 45);

if (failures.length) {
  console.error(`FAILED ${failures.length} of ${passed + failures.length}`);
  for (const failure of failures) console.error(' - ' + failure);
  process.exit(1);
}
console.log(`ok — ${passed} checks passed`);
