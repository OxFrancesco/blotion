// The part of Intl that videos use, which QuickJS leaves out: numbers, money, percentages, dates and plurals.
// Written for English, with the separators of a few other languages.
const MARKS = {en: [',', '.'], de: ['.', ','], es: ['.', ','], it: ['.', ','], pt: ['.', ','], nl: ['.', ','], id: ['.', ','], tr: ['.', ','], da: ['.', ','], fr: ['\u202f', ','], ru: ['\u00a0', ','], pl: ['\u00a0', ','], cs: ['\u00a0', ','], sv: ['\u00a0', ','], nb: ['\u00a0', ','], fi: ['\u00a0', ','], uk: ['\u00a0', ','], hu: ['\u00a0', ',']};
const SIGNS = {USD: '$', EUR: '€', GBP: '£', JPY: '¥', INR: '₹', CNY: 'CN¥', KRW: '₩', BRL: 'R$', CAD: 'CA$', AUD: 'A$', MXN: 'MX$', NZD: 'NZ$', HKD: 'HK$', ILS: '₪', VND: '₫'};
const lang = (l) => { const s = Array.isArray(l) ? l[0] : l; return typeof s === 'string' && s ? s : 'en-US'; };
const base = (l) => l.split('-')[0];

// Half away from zero on the decimal digits, as Intl rounds.
const fixed = (x, d) => { if (d > 20) d = 20; const s = Math.abs(x) < 1e21 ? x.toFixed(d) : String(x); const [m, e = 0] = String(x).split('e'); if (Math.abs(x) >= 1e15 || +e < -7) return s; const y = Math.round(Number(m + 'e' + (+e + d))); const t = Number(y + 'e-' + d); return t.toFixed(d); };

class NumberFormat {
  constructor(l, o = {}) {
    this.l = lang(l); this.o = {...o};
    const money = o.style === 'currency', cents = money ? (['JPY', 'KRW', 'VND'].includes(o.currency) ? 0 : 2) : 0, compact = o.notation === 'compact';
    let lo = o.minimumFractionDigits, hi = o.maximumFractionDigits;
    if (lo === undefined && hi === undefined) { lo = compact ? 0 : cents; hi = compact ? 0 : money ? cents : o.style === 'percent' ? 0 : 3; this.loose = compact; }
    else if (lo === undefined) lo = Math.min(compact ? 0 : cents, hi); else if (hi === undefined) hi = Math.max(lo, money ? cents : o.style === 'percent' ? 0 : 3);
    this.lo = lo; this.hi = hi;
    this.format = this.format.bind(this);
  }
  digits(x) {
    const {o} = this; let s;
    if (o.maximumSignificantDigits || o.minimumSignificantDigits) { const n = o.maximumSignificantDigits ?? 21; s = String(Number(x.toPrecision(Math.min(n, 21)))); if (o.minimumSignificantDigits) { const have = s.replace(/^0\.0*|\./g, '').length; if (have < o.minimumSignificantDigits) s = x.toPrecision(o.minimumSignificantDigits); } }
    else { s = o.roundingMode === 'floor' ? fixed(Math.floor(x * 10 ** this.hi) / 10 ** this.hi, this.hi) : o.roundingMode === 'trunc' ? fixed(Math.trunc(x * 10 ** this.hi) / 10 ** this.hi, this.hi) : fixed(x, this.hi); if (this.hi > this.lo && s.includes('.')) { let n = s.length; const least = s.indexOf('.') + 1 + this.lo; while (n > least && s[n - 1] === '0') n--; if (s[n - 1] === '.') n--; s = s.slice(0, n); } }
    let [a, b] = s.split('.');
    if (o.minimumIntegerDigits) a = a.padStart(o.minimumIntegerDigits, '0');
    const [t, d] = MARKS[base(this.l)] ?? MARKS.en, group = o.useGrouping !== false && o.useGrouping !== 'false' && !(a.length < 5 && ['es', 'pt', 'pl'].includes(base(this.l)));
    if (group) a = this.l === 'en-IN' || this.l === 'hi-IN' ? a.replace(/(\d)(?=(\d\d)+\d$)/g, '$1,') : this.l === 'de-CH' ? a.replace(/\B(?=(\d{3})+$)/g, '’') : a.replace(/\B(?=(\d{3})+$)/g, t);
    return b ? a + d + b : a;
  }
  format(v) {
    const {o} = this; let x = typeof v === 'bigint' ? Number(v) : Number(v);
    if (Number.isNaN(x)) return 'NaN';
    const neg = x < 0 || Object.is(x, -0); x = Math.abs(x);
    let s, tail = '';
    if (x === Infinity) s = '∞';
    else {
      if (o.style === 'percent') x *= 100;
      if (o.notation === 'compact') {
        const long = o.compactDisplay === 'long', names = long ? [' trillion', ' billion', ' million', ' thousand'] : ['T', 'B', 'M', 'K'];
        for (let i = 0; i < 4; i++) { const k = 10 ** (12 - i * 3); if (x >= k * (i < 3 ? 0.9995 : 0.9995) && x >= 999.5) { x /= k; tail = names[i]; break; } }
        if (this.loose) { const d = x < 99.5 ? (x < 9.95 ? 1 : 1) : 0; s = x < 100 ? String(Number(x.toPrecision(2))) : fixed(x, 0); void d; }
      }
      s ??= this.digits(x);
    }
    const zero = !/[1-9∞]/.test(s), minus = neg && !(zero && o.signDisplay !== 'negative' && Object.is(v, 0));
    let sign = minus && !(o.signDisplay === 'never') && !(zero && (o.signDisplay === 'exceptZero' || o.signDisplay === 'negative')) ? '-' : '';
    if (!neg && (o.signDisplay === 'always' || (o.signDisplay === 'exceptZero' && !zero))) sign = '+';
    s += tail;
    if (o.style === 'percent') s += base(this.l) === 'en' || !MARKS[base(this.l)] ? '%' : '\u00a0%';
    if (o.style === 'currency') { const c = o.currencyDisplay === 'code' ? o.currency + '\u00a0' : o.currency === 'USD' && !this.l.startsWith('en-US') && this.l !== 'en' && o.currencyDisplay !== 'narrowSymbol' && base(this.l) === 'en' ? 'US$' : SIGNS[o.currency] ?? o.currency + '\u00a0'; const after = MARKS[base(this.l)] && !['en', 'nl', 'pt', 'tr'].includes(base(this.l)); if (o.currencySign === 'accounting' && sign === '-') return `(${c}${s})`; return after ? sign + s + '\u00a0' + c.trim() : sign + c + s; }
    if (o.style === 'unit') { const u = {percent: '%', kilometer: ' km', meter: ' m', centimeter: ' cm', kilogram: ' kg', gram: ' g', celsius: '°C', fahrenheit: '°F', second: ' sec', minute: ' min', hour: ' hr', day: x === 1 ? ' day' : ' days', megabyte: ' MB', gigabyte: ' GB', kilobyte: ' kB', byte: ' byte', liter: ' L', mile: ' mi', 'kilometer-per-hour': ' km/h', 'mile-per-hour': ' mph'}[o.unit] ?? ' ' + o.unit; s += u; }
    return sign + s;
  }
  formatToParts(v) { return [...this.format(v).matchAll(/(\d+)|([^\d]+)/g)].map((m) => ({type: m[1] ? 'integer' : /^[.,]$/.test(m[2]) ? 'group' : 'literal', value: m[0]})); }
  resolvedOptions() { return {locale: this.l, numberingSystem: 'latn', style: 'decimal', ...this.o, minimumFractionDigits: this.lo, maximumFractionDigits: this.hi}; }
}

const NAMES = {
  en: ['January February March April May June July August September October November December', 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec', 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday', 'Sun Mon Tue Wed Thu Fri Sat'],
  fr: ['janvier février mars avril mai juin juillet août septembre octobre novembre décembre', 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.', 'dimanche lundi mardi mercredi jeudi vendredi samedi', 'dim. lun. mar. mer. jeu. ven. sam.'],
  de: ['Januar Februar März April Mai Juni Juli August September Oktober November Dezember', 'Jan. Feb. März Apr. Mai Juni Juli Aug. Sept. Okt. Nov. Dez.', 'Sonntag Montag Dienstag Mittwoch Donnerstag Freitag Samstag', 'So Mo Di Mi Do Fr Sa'],
  es: ['enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre', 'ene feb mar abr may jun jul ago sept oct nov dic', 'domingo lunes martes miércoles jueves viernes sábado', 'dom lun mar mié jue vie sáb'],
  it: ['gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre', 'gen feb mar apr mag giu lug ago set ott nov dic', 'domenica lunedì martedì mercoledì giovedì venerdì sabato', 'dom lun mar mer gio ven sab'],
  pt: ['janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro', 'jan. fev. mar. abr. mai. jun. jul. ago. set. out. nov. dez.', 'domingo segunda-feira terça-feira quarta-feira quinta-feira sexta-feira sábado', 'dom. seg. ter. qua. qui. sex. sáb.'],
  nl: ['januari februari maart april mei juni juli augustus september oktober november december', 'jan feb mrt apr mei jun jul aug sep okt nov dec', 'zondag maandag dinsdag woensdag donderdag vrijdag zaterdag', 'zo ma di wo do vr za']
};
class DateTimeFormat {
  constructor(l, o = {}) { this.l = lang(l); this.o = {...o}; this.format = this.format.bind(this); }
  format(v) { return this.formatToParts(v).map((p) => p.value).join(''); }
  formatToParts(v) {
    let d = v === undefined ? new Date() : new Date(v), o = this.o;
    if (Number.isNaN(+d)) throw new RangeError('Invalid time value');
    if (o.timeZone === 'UTC' || o.timeZone === 'GMT') d = new Date(+d + d.getTimezoneOffset() * 60000);
    if (o.dateStyle || o.timeStyle) o = {...{full: {weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'}, long: {year: 'numeric', month: 'long', day: 'numeric'}, medium: {year: 'numeric', month: 'short', day: 'numeric'}, short: {year: '2-digit', month: 'numeric', day: 'numeric'}}[o.dateStyle], ...(o.timeStyle ? {hour: 'numeric', minute: '2-digit', ...(o.timeStyle === 'short' ? {} : {second: '2-digit'})} : {}), hour12: o.hour12, dateStyle: o.dateStyle};
    if (!['weekday', 'year', 'month', 'day', 'hour', 'minute', 'second', 'dayPeriod', 'era'].some((k) => o[k])) o = {...o, year: 'numeric', month: 'numeric', day: 'numeric'};
    const b = base(this.l), us = this.l === 'en-US' || this.l === 'en' || !NAMES[b], [long, short, days, brief] = (NAMES[b] ?? NAMES.en).map((x) => x.split(' ')), two = (n) => String(n).padStart(2, '0'), num = o.month === 'numeric' || o.month === '2-digit', out = [], put = (type, value) => out.push({type, value}), gap = (s) => { if (out.length) put('literal', s); };
    const y = o.year && (o.year === '2-digit' ? two(d.getFullYear() % 100) : String(d.getFullYear())), day = o.day && (o.day === '2-digit' || (num && !us && b !== 'de' && b !== 'es') ? two(d.getDate()) : String(d.getDate())), n = d.getMonth();
    const m = o.month && (num ? (o.month === '2-digit' || (!us && b !== 'de' && b !== 'es') ? two(n + 1) : String(n + 1)) : o.month === 'short' ? short[n] : o.month === 'narrow' ? long[n][0].toUpperCase() : long[n]);
    if (o.weekday) put('weekday', o.weekday === 'long' ? days[d.getDay()] : o.weekday === 'narrow' ? days[d.getDay()][0].toUpperCase() : brief[d.getDay()]);
    const list = (us ? [['month', m], ['day', day], ['year', y]] : [['day', day], ['month', m], ['year', y]]).filter((x) => x[1]);
    list.forEach(([t, x], i) => { if (i) put('literal', num ? (b === 'de' ? '.' : b === 'nl' ? '-' : '/') : us ? (t === 'year' && day ? ', ' : ' ') : b === 'es' || b === 'pt' ? ' de ' : b === 'de' && t === 'month' ? '. ' : ' '); else gap(us || b === 'de' || b === 'es' || b === 'pt' ? ', ' : ' '); put(t, x); });
    if (o.hour || o.minute || o.second) {
      const half = o.hour12 ?? (o.hourCycle ? o.hourCycle.startsWith('h1') : us), h = d.getHours(), p = [];
      if (o.hour) { const q = half ? h % 12 || 12 : h; p.push(['hour', o.hour === '2-digit' || (!half && b !== 'es') ? two(q) : String(q)]); }
      if (o.minute) p.push(['minute', o.hour || o.minute === '2-digit' ? two(d.getMinutes()) : String(d.getMinutes())]);
      if (o.second) p.push(['second', o.minute || o.second === '2-digit' ? two(d.getSeconds()) : String(d.getSeconds())]);
      gap(o.dateStyle === 'full' || o.dateStyle === 'long' ? ({en: ' at ', fr: ' à ', de: ' um '}[b] ?? ', ') : b === 'fr' || b === 'nl' ? ' ' : ', ');
      p.forEach(([t, x], i) => { if (i) put('literal', ':'); put(t, x); });
      if (half && o.hour) { put('literal', '\u202f'); put('dayPeriod', h < 12 ? 'AM' : 'PM'); }
    }
    return out;
  }
  formatRange(a, b) { return `${this.format(a)} – ${this.format(b)}`; }
  resolvedOptions() { return {locale: this.l, calendar: 'gregory', numberingSystem: 'latn', timeZone: 'UTC', ...this.o}; }
}
class PluralRules { constructor(l, o = {}) { this.o = o; } select(n) { if (this.o.type === 'ordinal') { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'one' : a === 2 && b !== 12 ? 'two' : a === 3 && b !== 13 ? 'few' : 'other'; } return n === 1 ? 'one' : 'other'; } resolvedOptions() { return {locale: 'en-US'}; } }
class ListFormat { constructor(l, o = {}) { this.w = o.type === 'disjunction' ? 'or' : 'and'; } format(l) { l = [...l]; return l.length < 2 ? l.join('') : l.length === 2 ? `${l[0]} ${this.w} ${l[1]}` : `${l.slice(0, -1).join(', ')}, ${this.w} ${l[l.length - 1]}`; } }
class RelativeTimeFormat { constructor(l, o = {}) { this.o = o; } format(v, u) { u = u.replace(/s$/, ''); if (this.o.numeric === 'auto' && u === 'day' && Math.abs(v) < 2) return v === 0 ? 'today' : v > 0 ? 'tomorrow' : 'yesterday'; const a = Math.abs(v), t = `${new NumberFormat('en').format(a)} ${u}${a === 1 ? '' : 's'}`; return v < 0 || Object.is(v, -0) ? `${t} ago` : `in ${t}`; } }
class Collator { constructor(l, o = {}) { this.o = o; this.compare = this.compare.bind(this); } compare(a, b) { if (this.o.numeric) { const x = String(a).split(/(\d+)/), y = String(b).split(/(\d+)/); for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = i % 2 ? x[i] - y[i] : 0; if (d) return d < 0 ? -1 : 1; if (x[i] !== y[i] && !(i % 2)) return x[i] < y[i] ? -1 : 1; } return Math.sign(x.length - y.length); } const f = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : a === b ? 0 : a < b ? 1 : -1; } resolvedOptions() { return {locale: 'en-US'}; } }
// Letters with what joins onto them: accents, emoji with skin tones, families and flags.
class Segmenter {
  constructor(l, o = {}) { this.o = {granularity: 'grapheme', ...o}; }
  segment(s) {
    const o = [], word = this.o.granularity === 'word', re = word ? /[\p{L}\p{N}_'’]+|\s+|[^\p{L}\p{N}_\s]/gu : this.o.granularity === 'sentence' ? /[^.!?]+[.!?]*\s*/gu : /\p{RI}\p{RI}|(?:.|\n)(?:[\p{M}\ufe0f\u{1f3fb}-\u{1f3ff}\u20e3]|\u200d.)*/gu;
    for (const m of s.matchAll(re)) o.push({segment: m[0], index: m.index, input: s, ...(word ? {isWordLike: /[\p{L}\p{N}]/u.test(m[0])} : {})});
    return {[Symbol.iterator]: () => o[Symbol.iterator](), containing: (i) => o.find((x) => i >= x.index && i < x.index + x.segment.length)};
  }
}
const make = (C) => { const f = function (...a) { return new C(...a); }; f.prototype = C.prototype; f.supportedLocalesOf = (l) => (Array.isArray(l) ? l : [l]); return f; };
export const Intl = {NumberFormat: make(NumberFormat), DateTimeFormat: make(DateTimeFormat), PluralRules: make(PluralRules), ListFormat: make(ListFormat), RelativeTimeFormat: make(RelativeTimeFormat), Collator: make(Collator), Segmenter: make(Segmenter), getCanonicalLocales: (l) => (Array.isArray(l) ? l : l ? [l] : [])};
export const install = (g) => {
  if (g.Intl) return;
  g.Intl = Intl;
  const put = (o, n, f) => Object.defineProperty(o, n, {value: f, writable: true, configurable: true});
  put(Number.prototype, 'toLocaleString', function (l, o) { return new NumberFormat(l, o).format(this); });
  put(BigInt.prototype, 'toLocaleString', function (l, o) { return new NumberFormat(l, o).format(this); });
  const date = {year: 'numeric', month: 'numeric', day: 'numeric'}, time = {hour: 'numeric', minute: '2-digit', second: '2-digit'}, some = (o, l) => o && l.some((k) => o[k]);
  put(Date.prototype, 'toLocaleDateString', function (l, o) { return new DateTimeFormat(l, some(o, ['weekday', 'year', 'month', 'day', 'dateStyle']) ? o : {...date, ...o}).format(this); });
  put(Date.prototype, 'toLocaleTimeString', function (l, o) { return new DateTimeFormat(l, some(o, ['hour', 'minute', 'second', 'timeStyle']) ? o : {...time, ...o}).format(this); });
  put(Date.prototype, 'toLocaleString', function (l, o) { return new DateTimeFormat(l, o && Object.keys(o).some((k) => k !== 'timeZone' && k !== 'hour12') ? o : {...date, ...time, ...o}).format(this); });
  put(String.prototype, 'localeCompare', function (b, l, o) { return new Collator(l, o).compare(String(this), String(b)); });
  put(String.prototype, 'toLocaleUpperCase', function () { return this.toUpperCase(); }); put(String.prototype, 'toLocaleLowerCase', function () { return this.toLowerCase(); });
};
