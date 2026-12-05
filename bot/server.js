// Rentday Telegram bot. No dependencies, Node 18+.
// Env: BOT_TOKEN (required), OWNER_ID (chat id of the owner), SITE_URL, DATA_URL,
//      WEBHOOK_SECRET, RENDER_EXTERNAL_URL (set by Render), TELEGRAM_API (tests only).
const http = require('http');
const BOT = process.env.BOT_TOKEN;
const OWNER = process.env.OWNER_ID ? Number(process.env.OWNER_ID) : null;
const SITE = (process.env.SITE_URL || 'https://rentday.uz').replace(/\/$/, '');
const DATA_URL = process.env.DATA_URL || SITE + '/data.js';
const API = (process.env.TELEGRAM_API || 'https://api.telegram.org') + '/bot' + BOT + '/';
const SECRET = process.env.WEBHOOK_SECRET || 'rd' + String(BOT || '').replace(/\W/g, '').slice(-16);
const PORT = process.env.PORT || 3000;
if (!BOT) { console.error('BOT_TOKEN is not set'); process.exit(1); }

const CITIES = { sam: 'Самарканд', tas: 'Ташкент' };
const CITY_EN = { sam: 'Samarkand', tas: 'Tashkent' };
const AM = {
  ru: { wifi: 'Wi-Fi', ac: 'кондиционер', kitchen: 'кухня', washer: 'стиральная машина', parking: 'парковка' },
  en: { wifi: 'Wi-Fi', ac: 'air conditioning', kitchen: 'kitchen', washer: 'washing machine', parking: 'parking' }
};
const T = {
  ru: {
    hello: 'Здравствуйте! Это Rentday: квартиры посуточно в Самарканде и Ташкенте. Бронь напрямую у владельца.',
    menu: 'Что вас интересует?', apts: '🏠 Квартиры', dates: '📅 Проверить даты', contact: '📞 Связаться', site: '🌐 Сайт', lang: '🌐 English',
    city: 'Выберите город:', pickApt: 'Квартиры в городе {c}:', back: '‹ Назад', night: 'за ночь', guests: 'до {n} гостей',
    cin: 'Заезд', cout: 'Выезд', askDates: 'Напишите даты заезда и выезда, например: 15.12-18.12 или 15.12.2026 - 18.12.2026',
    badDates: 'Не получилось понять даты. Напишите так: 15.12-18.12 (заезд и выезд).', past: 'Дата заезда уже прошла. Укажите будущие даты.',
    freeFor: 'Свободно на {i} – {o} ({n} н.):', noneFree: 'На эти даты свободных квартир нет. Попробуйте другие даты или напишите владельцу.',
    isFree: '✅ Свободно на {i} – {o}.\n{n} ноч., итого {sum}.', isBusy: '❌ На {i} – {o} занято.', other: 'Свободные варианты в этом городе:',
    send: '✉️ Отправить заявку', checkD: '📅 Проверить даты', book: '✉️ Забронировать', open: '🌐 Открыть на сайте',
    sent: 'Заявка отправлена. Владелец свяжется с вами в Telegram или по телефону. Спасибо!', needDates: 'Сначала укажите даты.',
    contactText: 'Владелец: {p}\nWhatsApp, Telegram и звонок по этому номеру.', wa: 'WhatsApp', call: 'Позвонить',
    noApts: 'Пока нет доступных квартир.', err: 'Что-то пошло не так. Попробуйте ещё раз или напишите владельцу: {p}'
  },
  en: {
    hello: 'Hello! This is Rentday: daily apartment rentals in Samarkand and Tashkent. Book directly with the owner.',
    menu: 'What would you like to do?', apts: '🏠 Apartments', dates: '📅 Check dates', contact: '📞 Contact', site: '🌐 Website', lang: '🌐 Русский',
    city: 'Choose a city:', pickApt: 'Apartments in {c}:', back: '‹ Back', night: 'per night', guests: 'up to {n} guests',
    cin: 'Check-in', cout: 'Check-out', askDates: 'Send your check-in and check-out dates, for example: 15.12-18.12 or 15.12.2026 - 18.12.2026',
    badDates: 'I could not read the dates. Please send them like this: 15.12-18.12 (check-in and check-out).', past: 'The check-in date has passed. Please send future dates.',
    freeFor: 'Available for {i} – {o} ({n} nights):', noneFree: 'No apartments are free for these dates. Try other dates or message the owner.',
    isFree: '✅ Available for {i} – {o}.\n{n} nights, total {sum}.', isBusy: '❌ Not available for {i} – {o}.', other: 'Free options in this city:',
    send: '✉️ Send request', checkD: '📅 Check dates', book: '✉️ Book', open: '🌐 Open on website',
    sent: 'Your request has been sent. The owner will contact you on Telegram or by phone. Thank you!', needDates: 'Please send your dates first.',
    contactText: 'Owner: {p}\nWhatsApp, Telegram and calls on this number.', wa: 'WhatsApp', call: 'Call',
    noApts: 'No apartments available yet.', err: 'Something went wrong. Please try again or message the owner: {p}'
  }
};

// ---------- data ----------
let cache = { t: 0, d: null };
async function data() {
  if (cache.d && Date.now() - cache.t < 60000) return cache.d;
  try {
    const r = await fetch(DATA_URL + '?t=' + Date.now());
    if (!r.ok) throw new Error('data ' + r.status);
    const txt = (await r.text()).replace(/^\s*window\.SITE_DATA\s*=\s*/, '').replace(/;\s*$/, '');
    const d = JSON.parse(txt);
    if (!d.apts) throw new Error('bad data');
    cache = { t: Date.now(), d };
  } catch (e) { console.error('data error', e.message); if (!cache.d) throw e; }
  return cache.d;
}
const cityKey = a => (a.city === 'Самарканд' ? 'sam' : 'tas');
const phoneOf = d => '+' + String(d.phone || '998944723333');
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const money = (n, a) => (a.cur === 'USD' ? n + ' $' : Math.round(n).toLocaleString('ru-RU') + ' сум');
const tr = (a, k, lang) => (lang === 'en' && a.en && a.en[k]) ? a.en[k] : a[k];

// ---------- dates ----------
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => { const n = new Date(Date.now() + 5 * 3600e3); return n.getUTCFullYear() + '-' + pad(n.getUTCMonth() + 1) + '-' + pad(n.getUTCDate()); }; // Tashkent date
const addDay = (s, k) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
const nightsBetween = (i, o) => Math.round((new Date(o + 'T12:00:00Z') - new Date(i + 'T12:00:00Z')) / 864e5);
const show = s => s.split('-').reverse().join('.');
function parseDates(text) {
  const re = /(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?/g;
  const out = []; let m; const t = today(); const ty = Number(t.slice(0, 4));
  while ((m = re.exec(text)) && out.length < 2) {
    let y, mo, d;
    if (m[1]) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else { d = +m[4]; mo = +m[5]; y = m[6] ? (+m[6] < 100 ? 2000 + +m[6] : +m[6]) : ty; }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let s = y + '-' + pad(mo) + '-' + pad(d);
    if (!m[1] && !m[6] && s < t) s = (y + 1) + '-' + pad(mo) + '-' + pad(d);
    out.push(s);
  }
  if (out.length !== 2 || out[1] <= out[0]) return null;
  return { i: out[0], o: out[1] };
}
const isBusy = (a, day) => (a.booked || []).some(r => r[0] && r[1] && day >= r[0] && day <= r[1]);
function freeFor(a, i, o) { for (let d = i; d < o; d = addDay(d, 1)) if (isBusy(a, d)) return false; return true; }

// ---------- telegram ----------
async function tg(method, body) {
  const r = await fetch(API + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) console.error('tg', method, j.description || r.status);
  return j;
}
const send = (chat, text, kb) => tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: kb ? { inline_keyboard: kb } : undefined });
const btn = (text, cb) => ({ text, callback_data: cb });
const link = (text, url) => ({ text, url });

// ---------- state ----------
const S = new Map(); // chat -> {lang, await:{apt}|null, i,o, aptId}
const st = (chat, from) => {
  if (!S.has(chat)) S.set(chat, { lang: /^(ru|uz|kk|be|uk)/i.test((from && from.language_code) || '') ? 'ru' : 'en', aw: null });
  return S.get(chat);
};

function menu(s) {
  const t = T[s.lang];
  return [[btn(t.apts, 'm:apts'), btn(t.dates, 'm:dates')], [btn(t.contact, 'm:contact'), link(t.site, SITE)], [btn(t.lang, 'm:lang')]];
}
async function sendMenu(chat, s, intro) {
  const t = T[s.lang];
  await send(chat, (intro ? t.hello + '\n\n' : '') + t.menu, menu(s));
}
function cityButtons(s) {
  const t = T[s.lang], n = s.lang === 'en' ? CITY_EN : CITIES;
  return [[btn(n.sam, 'c:sam'), btn(n.tas, 'c:tas')], [btn(t.back, 'm:home')]];
}
function card(a, s, d) {
  const t = T[s.lang], am = (a.am || Object.keys(AM.ru)).map(k => AM[s.lang][k]).filter(Boolean).join(' · ');
  const cn = s.lang === 'en' ? CITY_EN : CITIES;
  return `<b>${esc(a.name)}</b>\n${esc(cn[cityKey(a)])}, ${esc(tr(a, 'district', s.lang))}\n${esc(tr(a, 'rooms', s.lang))} · ${fill(t.guests, { n: a.guests })}\n<b>${money(a.price, a)}</b> ${t.night}\n\n${esc(tr(a, 'desc', s.lang) || '')}\n\n✓ ${esc(am)}\n${t.cin} ${a.cin || '14:00'} · ${t.cout} ${a.cout || '12:00'}`;
}
function cardKb(a, s) {
  const t = T[s.lang];
  return [[btn(t.checkD, 'ck:' + a.id), btn(t.book, 'bk:' + a.id)], [link(t.open, SITE), btn(t.back, 'c:' + cityKey(a))]];
}
function freeList(d, s, i, o, only) {
  const t = T[s.lang], list = d.apts.filter(a => (!only || cityKey(a) === only) && freeFor(a, i, o));
  return list;
}
async function showFree(chat, s, d, i, o, only, head) {
  const t = T[s.lang], n = nightsBetween(i, o), list = freeList(d, s, i, o, only);
  if (!list.length) return send(chat, t.noneFree, [[btn(t.back, 'm:home')]]);
  const kb = list.map(a => [btn(`${a.name}, ${money(a.price * n, a)}`, 'ap:' + a.id)]);
  kb.push([btn(t.back, 'm:home')]);
  return send(chat, (head || fill(t.freeFor, { i: show(i), o: show(o), n })), kb);
}
async function handleDates(chat, s, d, i, o) {
  const t = T[s.lang]; s.i = i; s.o = o;
  const apt = s.aw && s.aw.apt ? d.apts.find(a => a.id === s.aw.apt) : null;
  const intent = s.aw && s.aw.book;
  s.aw = null;
  if (!apt) return showFree(chat, s, d, i, o, null);
  const n = nightsBetween(i, o);
  if (freeFor(apt, i, o)) {
    s.aptId = apt.id;
    await send(chat, `<b>${esc(apt.name)}</b>\n` + fill(t.isFree, { i: show(i), o: show(o), n, sum: money(n * apt.price, apt) }), [[btn(t.send, 'sb:' + apt.id)], [btn(t.back, 'm:home')]]);
  } else {
    await send(chat, `<b>${esc(apt.name)}</b>\n` + fill(t.isBusy, { i: show(i), o: show(o) }));
    await showFree(chat, s, d, i, o, cityKey(apt), t.other);
  }
}
async function submit(chat, s, d, user, aptId) {
  const t = T[s.lang], apt = d.apts.find(a => a.id === aptId);
  if (!apt || !s.i || !s.o) return send(chat, t.needDates);
  if (!freeFor(apt, s.i, s.o)) return send(chat, fill(t.isBusy, { i: show(s.i), o: show(s.o) }));
  const n = nightsBetween(s.i, s.o), who = esc([user.first_name, user.last_name].filter(Boolean).join(' ') || 'Guest');
  const handle = user.username ? '@' + user.username : `<a href="tg://user?id=${user.id}">${who}</a>`;
  const msg = `🔔 <b>Новая заявка</b>\n${esc(apt.name)} (${esc(apt.city)})\n${show(s.i)} – ${show(s.o)}, ${n} ноч.\nИтого: ${money(n * apt.price, apt)}\nГость: ${who} ${handle}\nЯзык: ${s.lang}`;
  if (OWNER) await send(OWNER, msg);
  else console.log('NO OWNER_ID, request:', msg);
  await send(chat, t.sent, [[btn(t.back, 'm:home')]]);
}

async function onMessage(m) {
  const chat = m.chat.id, s = st(chat, m.from), t = T[s.lang], text = (m.text || '').trim();
  if (/^\/id\b/.test(text)) return send(chat, 'Chat ID: <code>' + chat + '</code>');
  if (/^\/(start|menu)\b/.test(text)) { s.aw = null; return sendMenu(chat, s, true); }
  let d; try { d = await data(); } catch (e) { return send(chat, fill(t.err, { p: '+998944723333' })); }
  const dt = parseDates(text);
  if (s.aw || dt) {
    if (!dt) return send(chat, t.badDates);
    if (dt.i < today()) return send(chat, t.past);
    return handleDates(chat, s, d, dt.i, dt.o);
  }
  return sendMenu(chat, s, false);
}
async function onCallback(q) {
  const chat = q.message.chat.id, s = st(chat, q.from), t = T[s.lang], c = q.data || '';
  tg('answerCallbackQuery', { callback_query_id: q.id });
  let d; try { d = await data(); } catch (e) { return send(chat, fill(T[s.lang].err, { p: '+998944723333' })); }
  const [k, v] = [c.split(':')[0], c.split(':').slice(1).join(':')];
  if (k === 'm') {
    if (v === 'home') { s.aw = null; return sendMenu(chat, s); }
    if (v === 'lang') { s.lang = s.lang === 'ru' ? 'en' : 'ru'; return sendMenu(chat, s, true); }
    if (v === 'apts') return send(chat, T[s.lang].city, cityButtons(s));
    if (v === 'dates') { s.aw = { apt: null }; return send(chat, T[s.lang].askDates); }
    if (v === 'contact') {
      const p = phoneOf(d), digits = p.replace('+', '');
      return send(chat, fill(T[s.lang].contactText, { p }), [[link(T[s.lang].wa, 'https://wa.me/' + digits), link('Telegram', 'https://t.me/+' + digits)], [link(T[s.lang].call, 'tel:' + p)], [btn(T[s.lang].back, 'm:home')]]);
    }
  }
  if (k === 'c') {
    const list = d.apts.filter(a => cityKey(a) === v);
    if (!list.length) return send(chat, T[s.lang].noApts, cityButtons(s));
    const kb = list.map(a => [btn(`${a.name}, ${money(a.price, a)}`, 'ap:' + a.id)]); kb.push([btn(T[s.lang].back, 'm:apts')]);
    return send(chat, fill(T[s.lang].pickApt, { c: (s.lang === 'en' ? CITY_EN : CITIES)[v] }), kb);
  }
  const apt = d.apts.find(a => String(a.id) === v);
  if (k === 'ap' && apt) { s.aptId = apt.id; return send(chat, card(apt, s, d), cardKb(apt, s)); }
  if (k === 'ck' && apt) { s.aw = { apt: apt.id }; return send(chat, T[s.lang].askDates); }
  if (k === 'bk' && apt) {
    if (s.i && s.o && s.i >= today()) { s.aw = { apt: apt.id }; return handleDates(chat, s, d, s.i, s.o); }
    s.aw = { apt: apt.id, book: true }; return send(chat, T[s.lang].askDates);
  }
  if (k === 'sb') return submit(chat, s, d, q.from, Number(v));
}
async function onUpdate(u) {
  try { if (u.message) await onMessage(u.message); else if (u.callback_query) await onCallback(u.callback_query); }
  catch (e) { console.error('update error', e); }
}

// ---------- run ----------
const srv = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/hook') {
    if (req.headers['x-telegram-bot-api-secret-token'] !== SECRET) { res.writeHead(403); return res.end(); }
    let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { res.writeHead(200); res.end('ok'); try { onUpdate(JSON.parse(b)); } catch (e) {} });
  } else { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Rentday bot is running'); }
});
srv.listen(PORT, async () => {
  console.log('listening', PORT);
  await tg('setMyCommands', { commands: [{ command: 'start', description: 'Меню / Menu' }, { command: 'id', description: 'Chat ID' }] });
  const base = process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL;
  if (base) { const r = await tg('setWebhook', { url: base.replace(/\/$/, '') + '/hook', secret_token: SECRET, allowed_updates: ['message', 'callback_query'] }); console.log('webhook', r.ok); }
  else { await tg('deleteWebhook', {}); let off = 0; console.log('polling mode');
    for (;;) { const r = await tg('getUpdates', { offset: off, timeout: 25 }); if (r.ok) for (const u of r.result) { off = u.update_id + 1; await onUpdate(u); } else await new Promise(z => setTimeout(z, 3000)); } }
});
