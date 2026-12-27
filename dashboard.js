/* The numbers page. Signs in with a CHEF4U account and reads two functions, admin_dashboard and admin_store (migrations 096, 097), which answer admins only. */
'use strict';
const API = 'https://tsyivjdhfjapmdpzmxzu.supabase.co';
const KEY = 'sb_publishable_4UP70K7tJGN1KO2QMvBJ6Q_fj00vVAm'; // public by design: the server decides who may read
const STORE = 'chef4u-numbers';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Number(n || 0).toLocaleString('he-IL');
const dayHe = (d) => { const [, m, x] = String(d).slice(0, 10).split('-'); return `${+x}.${+m}`; };
const whenHe = (t) => (t ? new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }).replace(',', '') : 'עוד לא');
const people = (n) => (n === 1 ? 'משתמש אחד' : `${num(n)} משתמשים`);
const AREA = { recipe: 'צפייה במתכון', discover: 'גלה', create: 'יצירה וייבוא מתכון', pantry: 'המזווה', nutrition: 'יועץ תזונה', saved: 'שמורים', game: 'המשחק', planner: 'לוח ארוחות', academy: 'האקדמיה', cooking: 'מצב בישול', chef: 'שיחה עם השף', community: 'קהילה', voice: 'פקודות קוליות', messages: 'הודעות' };
const SIGNIN = { apple: 'אפל', google: 'גוגל', email: 'אימייל', facebook: 'פייסבוק' };
const AI = { nutrition_match: 'ערכים תזונתיים', pricing: 'מחירי מצרכים', chat: 'שיחה עם השף', weekly_trends_recipe: 'מתכוני השבוע: כתיבה', weekly_trends_photo: 'מתכוני השבוע: תמונות', weekly_trends_pick: 'מתכוני השבוע: בחירה', dish_photo_check: 'בדיקת תמונות', dish_photo_plan: 'תכנון תמונות', import: 'ייבוא מתכון', import_servings_estimate: 'ייבוא: מספר מנות', pantry_receipt: 'סריקת קבלה', pantry_receipt_names: 'סריקת קבלה: שמות', food_barcode: 'ברקוד', chat_dictation: 'הכתבה לשף', nutrition_meal: 'ניתוח ארוחה', create_recipe: 'יצירת מתכון', other: 'אחר' };
const CHAIN = { carrefour: 'קרפור', keshet: 'קשת טעמים', osherAd: 'אושר עד', ramiLevy: 'רמי לוי', shufersal: 'שופרסל', tivTaam: 'טיב טעם', victory: 'ויקטורי', yohananof: 'יוחננוף' };

let session = null, days = 30, team = false, asked = 0, shown = null, width = innerWidth;
try { session = JSON.parse(localStorage.getItem(STORE)); } catch { session = null; }
const keep = (s) => { session = s; try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch { /* private window: signed in until it closes */ } };

async function post(path, body, token) {
  const r = await fetch(API + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error((j && (j.msg || j.message)) || 'error'), { status: r.status, code: j && (j.code || j.error_code) });
  return j;
}
const fromAuth = (j) => ({ access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in - 60) * 1000 });
let renewing = null; // two reads at once must not spend the same refresh token twice
async function token() {
  if (Date.now() < session.until) return session.access;
  renewing = renewing || post('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh }).then((j) => keep(fromAuth(j))).finally(() => { renewing = null; });
  await renewing;
  return session.access;
}

function showLogin(text = '') { $('board').hidden = true; $('login').hidden = false; $('loginMsg').textContent = text; }
$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('go').disabled = true; $('go').textContent = 'נכנסים…'; $('loginMsg').textContent = '';
  try {
    keep(fromAuth(await post('/auth/v1/token?grant_type=password', { email: $('email').value.trim(), password: $('pass').value })));
    $('pass').value = '';
    await load();
  } catch (err) {
    showLogin(err.status === 400 ? 'האימייל או הסיסמה לא נכונים.' : err.status === 429 ? 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.' : 'אין חיבור. בדקו את האינטרנט ונסו שוב.');
  } finally { $('go').disabled = false; $('go').textContent = 'כניסה'; }
});
$('out').addEventListener('click', () => {
  const s = session; keep(null); shown = null; $('grid').innerHTML = ''; showLogin();
  if (s) post('/auth/v1/logout?scope=local', {}, s.access).catch(() => {});
});

async function load() {
  const mine = ++asked;
  $('login').hidden = true; $('board').hidden = false; $('msg').textContent = ''; $('when').textContent = 'טוענים…';
  document.querySelectorAll('[data-days]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.days === days)));
  try {
    const t = await token();
    const [d, shop] = await Promise.all([post('/rest/v1/rpc/admin_dashboard', { p_days: days, p_with_team: team }, t), post('/rest/v1/rpc/admin_store', {}, t).catch(() => null)]);
    d.shop = shop;
    if (mine !== asked || !session) return;
    shown = d; redraw(); $('when').textContent = `עודכן ${whenHe(d.at)}`;
  } catch (err) {
    if (mine !== asked) return;
    if (err.code === '42501') { keep(null); $('grid').innerHTML = ''; return showLogin('החשבון הזה לא מוגדר כמנהל, ולכן אין לו גישה לנתונים.'); }
    if (err.status === 400 || err.status === 401 || err.status === 403) { keep(null); $('grid').innerHTML = ''; return showLogin('הכניסה פגה. היכנסו שוב.'); }
    $('when').textContent = ''; console.error(err);
    $('msg').textContent = 'הנתונים לא נטענו. בדקו את החיבור ולחצו על רענון.';
  }
}

const card = (title, body, cls = '', extra = '', id = '') => `<section class="card ${cls}"${id ? ` id="${id}"` : ''}><div class="head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const kpi = (label, value, note) => `<div class="kpi"><span>${label}</span><b>${value}</b><span class="soft">${note}</span></div>`;

/** One series, one column a day. The same numbers are in a table behind "כטבלה". */
function columns(rows, key, unit, first = 'יום', name = (r) => dayHe(r.day), every = Math.ceil(rows.length / 6)) {
  const W = Math.max(240, Math.round(innerWidth < 760 ? innerWidth - 66 : (Math.min(innerWidth, 1080) - 44) / 2 - 34)), H = 190, base = H - 22, top = 12, max = Math.max(4, ...rows.map((r) => r[key])), step = W / rows.length, w = Math.max(2, Math.min(24, step - 2));
  const y = (v) => base - (v / max) * (base - top), half = Math.round(max / 2);
  const grid = [half, max].map((v) => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text class="axis" x="0" y="${y(v) - 3}">${v}</text>`).join('');
  const bars = rows.map((r, i) => {
    const x = i * step + (step - w) / 2, h = base - y(r[key]), c = Math.min(4, h, w / 2);
    const mark = r[key] ? `<path class="mark" fill="var(--mark)" d="M${x} ${base}v${-(h - c)}q0 ${-c} ${c} ${-c}h${w - 2 * c}q${c} 0 ${c} ${c}v${h - c}z"/>` : '';
    const label = (rows.length - 1 - i) % every === 0 ? `<text class="axis" text-anchor="${i === rows.length - 1 ? 'end' : 'middle'}" x="${i === rows.length - 1 ? W : x + w / 2}" y="${H - 4}">${name(r)}</text>` : '';
    return `<g data-tip="${name(r)}: ${num(r[key])} ${unit}" data-x="${((i + 0.5) / rows.length) * 100}">${mark}<rect class="hit" x="${i * step}" y="0" width="${step}" height="${base}"/>${label}</g>`;
  }).join('');
  const total = rows.reduce((s, r) => s + r[key], 0);
  return `<div class="plot"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit} לפי ${first}. המספרים בטבלה.">${grid}<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--soft)"/>${bars}</svg><div class="tip" hidden></div></div>
  <div class="scroll table" hidden><table><thead><tr><th>${first}</th><th>${unit}</th></tr></thead><tbody>${[...rows].reverse().filter((r) => r[key]).map((r) => `<tr><td>${name(r)}</td><td>${num(r[key])}</td></tr>`).join('') || `<tr><td colspan="2">${total ? '' : 'אין נתונים בטווח הזה'}</td></tr>`}</tbody></table></div>`;
}
const swap = '<button class="link" data-swap>כטבלה</button>';

const LANDS = (() => { try { return new Intl.DisplayNames(['he'], { type: 'region' }); } catch { return null; } })();
const land = (c) => { try { return (LANDS && LANDS.of(c)) || c; } catch { return c; } };
/** Why the daily read from Apple did not work, in words. The keys are the notes store-downloads writes. */
const SHOP_WHY = { key: 'אפל לא קיבלה את המפתח. בדקו את מספר המפתח ואת ה-Issuer ID', key_text: 'הטקסט של המפתח לא הודבק שלם', role: 'למפתח אין הרשאה לדוחות מכירות', vendor: 'אפל לא קיבלה את מספר הספק', mismatch: 'מספר הספק לא מתאים לאפליקציה', busy: 'אפל עמוסה, ננסה שוב מחר', apple: 'האתר של אפל לא ענה, ננסה שוב מחר' };
function storeCard(d) {
  const rows = d.shop ? d.shop.days : d.store, sync = d.shop && d.shop.sync, last = rows[rows.length - 1];
  if (!last) return '<p class="soft">עוד לא נרשמו נתונים מהחנות.</p>';
  const add = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0), auto = rows.filter((r) => r.source === 'apple'), lands = {};
  rows.forEach((r) => Object.entries(r.countries || {}).forEach(([c, n]) => { lands[c] = (lands[c] || 0) + n; }));
  const top = Object.entries(lands).sort((a, b) => b[1] - a[1]).slice(0, 6), seen = rows.filter((r) => r.views != null);
  const facts = [['הורדות מאז ההשקה', num(add('downloads'))]];
  if (auto.length) facts.push(['הורדות ב-7 הימים האחרונים בדוח', num(rows.filter((r) => Date.parse(last.day) - Date.parse(r.day) < 7 * 864e5).reduce((s, r) => s + r.downloads, 0))], ['הורדות חוזרות', num(add('redownloads'))], ['עדכוני גרסה', num(add('updates'))]);
  if (seen.length) facts.push([`צפיות בעמוד (עד ${dayHe(seen[seen.length - 1].day)})`, num(add('views'))]);
  const why = !sync || sync.note === 'not_connected' ? 'המספרים נרשמו ידנית. החיבור האוטומטי מוכן ומחכה למפתח מאפל.'
    : sync.ok ? `מתעדכן לבד פעם ביום, בערך ב-18:30. עודכן ${whenHe(sync.ran_at)}. אפל מפרסמת כל יום למחרת.`
      : `העדכון מאפל לא הצליח ב-${whenHe(sync.ran_at)}: ${SHOP_WHY[sync.note] || (String(sync.note).startsWith('missing') ? 'חסרים פרטים בהגדרות השרת' : 'תקלה בשרת')}.`;
  return `<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${auto.length > 1 ? columns(rows.slice(-60), 'downloads', 'הורדות') : ''}${top.length ? `<p>מדינות: ${top.map(([c, n]) => `${esc(land(c))} ${num(n)}`).join(', ')}</p>` : ''}<p class="soft">נכון ל-${dayHe(last.day)}. ${why}</p>`;
}

function draw(d) {
  const sum = (k) => d.daily.reduce((s, r) => s + r[k], 0), range = `ב-${d.days} הימים האחרונים`;
  const maxUsers = Math.max(1, ...d.areas.map((a) => a.users));
  const state = (level, icon, text) => `<li class="state ${level}"><b aria-hidden="true">${icon}</b><span>${text}</span></li>`;
  const stale = d.care.chains.filter((c) => !c.prices || Date.now() - new Date(c.prices) > 3 * 864e5);
  const list = (rows) => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const viewed = (rows, what) => (rows.length ? `<div class="scroll"><table><thead><tr><th>${what}</th><th>משתמשים</th><th>צפיות</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="n">${esc(r.title)}</td><td>${num(r.people)}</td><td>${num(r.views)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="soft">אין צפיות ${range}.</p>`);
  const hourHe = (r) => `${String(r.hour).padStart(2, '0')}:00`;
  const maxAi = Math.max(1, ...d.ai_parts.map((a) => a.calls));
  $('grid').innerHTML = `
  <div class="kpis" id="s-top">
    ${kpi('נרשמו עד היום', num(d.users.total), `${num(d.users.ready)} סיימו את ההרשמה`)}
    ${kpi('חדשים ב-7 ימים', num(d.users.week), `היום ${num(d.users.today)}, שבוע קודם ${num(d.users.week_before)}`)}
    ${kpi('פעילים ב-7 ימים', num(d.active.week), `היום ${num(d.active.today)}, שבוע קודם ${num(d.active.week_before)}`)}
    ${kpi('חזרו ביום אחר', d.returned.of ? `${num(d.returned.n)} <small>מתוך ${num(d.returned.of)}</small>` : 'עוד אין', 'מי שנרשמו לפני היום')}
  </div>
  ${card('נרשמים חדשים', columns(d.daily, 'joined', 'נרשמים'), 'half', swap)}
  ${card('משתמשים פעילים', columns(d.daily, 'active', 'פעילים'), 'half', swap)}
  ${card('המשתמשים', `<div class="scroll who"><table><thead><tr><th>שם</th><th>הצטרפו</th><th>ימי שימוש</th><th>כניסה אחרונה</th></tr></thead><tbody>${d.people.map((p) => `<tr><td class="n">${esc(p.name)}${p.team ? ' <span class="soft">(צוות)</span>' : ''}${p.ready ? '' : ' <span class="soft">(לא סיימו הרשמה)</span>'}</td><td>${dayHe(p.joined)}</td><td>${num(p.days)}</td><td>${whenHe(p.last)}</td></tr>`).join('')}</tbody></table></div>${d.users.total > d.people.length ? `<p class="soft">מוצגים ${num(d.people.length)} האחרונים.</p>` : ''}<p class="soft">איך נכנסים לחשבון: ${d.signin.map((x) => `${SIGNIN[x.key] || esc(x.key)} ${num(x.users)}`).join(', ') || 'אין נתונים'}.</p>`, '', '', 's-users')}
  ${card('במה משתמשים', d.areas.length ? `<p class="soft">כמה משתמשים שונים נכנסו לכל חלק ${range}</p><ul class="rows">${d.areas.map((a) => `<li><div class="t"><span>${AREA[a.key] || esc(a.key)}</span><span>${people(a.users)} <span class="soft">(${num(a.uses)} פעמים)</span></span></div><div class="track"><i style="width:${(a.users / maxUsers) * 100}%"></i></div></li>`).join('')}</ul>` : '<p class="soft">אין שימוש בטווח הזה.</p>', 'half', '', 's-use')}
  <div class="col half">
    ${card('באיזו שעה משתמשים', `<p class="soft">סך הביקורים בכל שעה ${range}</p>${columns(d.hours, 'users', 'ביקורים', 'שעה', hourHe, 6)}`, '', swap)}
    ${card('מה עשו', `<p class="soft">${range}</p>${list([['הודעות לשף', num(sum('chef'))], ['כניסות למצב בישול', num(d.did.cooking)], ['בישולים שסומנו', num(sum('cooked'))], ['הפעלות של פקודות קוליות', num(d.did.voice)], ['מתכונים שנוספו לרשימות', num(d.did.to_list)], ['ייבוא מתכונים שהצליח', d.imports.n ? `${num(d.imports.ok)} מתוך ${num(d.imports.n)}` : '0'], ['שלבים במשחק', num(d.did.levels)], ['שיעורים באקדמיה', num(d.did.lessons)], ['הודעות בין משתמשים', num(d.did.dms)]])}`)}
  </div>
  ${card('המתכונים הנצפים', viewed(d.top_recipes, 'מתכון'), 'half', '', 's-content')}
  ${card('הכתבות הנצפות', viewed(d.top_articles, 'כתבה'), 'half')}
  ${card('תוכן וקהילה', `<p class="soft">מאז ההתחלה, לא רק בטווח שנבחר</p>${list([['מתכונים במאגר', num(d.content.catalog)], ['מתכונים שמשתמשים הוסיפו', num(d.content.by_users)], ['כתבות', num(d.content.articles)], ['מתכונים במועדפים', num(d.content.favorites)], ['פוסטים בקהילה', num(d.content.posts)], ['תגובות', num(d.content.comments)], ['הצטרפויות לקהילות', num(d.content.community_joins)], ['עוקבים', num(d.content.follows)], ['מקבלים התראות', num(d.content.push)]])}`, 'half')}
  ${card('בחנות של אפל', `${storeCard(d)}
    <div class="links"><a href="https://appstoreconnect.apple.com/apps/6832597191/analytics" rel="noreferrer" target="_blank">הנתונים באפל</a><a href="https://play.google.com/console" rel="noreferrer" target="_blank">גוגל פליי</a><a href="https://admob.google.com" rel="noreferrer" target="_blank">הכנסות מפרסומות</a></div>`, 'half', d.shop && d.shop.days.filter((r) => r.source === 'apple').length > 1 ? swap : '', 's-store')}
  ${card('מה דורש תשומת לב', `<ul class="rows">
    ${d.care.reports ? state('bad', '!', `${num(d.care.reports)} דיווחים מחכים לטיפול`) : state('good', '✓', 'אין דיווחים פתוחים')}
    ${d.care.waiting_posts ? state('warn', '!', `${num(d.care.waiting_posts)} פוסטים מחכים לבדיקה`) : state('good', '✓', 'אין פוסטים שמחכים לבדיקה')}
    ${d.care.errors_week ? state('warn', '!', `${num(d.care.errors_week)} תקלות נרשמו באפליקציה ב-7 ימים (כולל הצוות)`) : state('good', '✓', 'אין תקלות ב-7 ימים')}
    ${stale.length ? stale.map((c) => state('warn', '!', `מחירי ${CHAIN[c.chain] || esc(c.chain)}: ${c.prices ? `לא התעדכנו מאז ${dayHe(c.prices)}` : 'עוד לא נטענו'}${c.ok ? '' : ', כי האתר של הרשת לא עונה לשרת שלנו'}. באפליקציה מוצגת הערכה.`)).join('') : state('good', '✓', 'מחירי הרשתות מעודכנים')}
    </ul>${d.errors.length ? `<details><summary>התקלות האחרונות (30 יום, כולל הצוות)</summary><ul class="rows">${d.errors.map((e) => `<li><code dir="ltr">${esc(e.text)}</code><span class="soft">${e.n === 1 ? 'פעם אחת' : `${num(e.n)} פעמים`}, לאחרונה ${whenHe(e.last)}</span></li>`).join('')}</ul></details>` : ''}`, 'half', '', 's-care')}
  ${card('בינה מלאכותית', `${list([[`קריאות ${range}`, num(d.ai.calls)], ['מתוכן של משתמשים', num(d.ai.by_people)], ['נכשלו', num(d.ai.failed)], ['עלות משוערת', `<span dir="ltr">$${Number(d.ai.usd).toFixed(2)}</span>`]])}
    <p class="soft">כולל הצוות והעבודות האוטומטיות.${d.ai.unpriced ? ` ${num(d.ai.unpriced)} קריאות למודלים שאין להם מחיר רשום לא נכללו בעלות.` : ''}</p>
    <ul class="rows">${d.ai_parts.map((a) => `<li><div class="t"><span>${AI[a.key] || esc(a.key)}</span><span>${num(a.calls)}</span></div><div class="track"><i style="width:${(a.calls / maxAi) * 100}%"></i></div></li>`).join('')}</ul>`, 'half')}
  <p class="soft" style="grid-column:span 12">${d.team_included ? `כולל ${num(d.team_accounts)} חשבונות של הצוות ושל בדיקות.` : `לא כולל ${num(d.team_accounts)} חשבונות של הצוות ושל בדיקות.`} הימים והשעות לפי שעון ישראל. העמוד מתעדכן לבד כל 5 דקות.</p>`;
}

/** Draws again without closing what the person opened: tables stay tables, the error list stays open. */
function redraw() {
  const tables = [...$('grid').querySelectorAll('.plot')].map((x) => x.hidden), open = $('grid').querySelector('details[open]');
  draw(shown);
  $('grid').querySelectorAll('[data-swap]').forEach((b, i) => { if (tables[i]) b.click(); });
  if (open) { const x = $('grid').querySelector('details'); if (x) x.open = true; }
}

const grid = $('grid');
grid.addEventListener('click', (e) => {
  const b = e.target.closest('[data-swap]'); if (!b) return;
  const c = b.closest('.card'), plot = c.querySelector('.plot'), t = c.querySelector('.table');
  plot.hidden = !plot.hidden; t.hidden = !t.hidden; b.textContent = plot.hidden ? 'כגרף' : 'כטבלה';
});
const tip = (e) => {
  const g = e.target.closest && e.target.closest('g[data-tip]');
  grid.querySelectorAll('.tip').forEach((t) => { t.hidden = true; }); grid.querySelectorAll('g.on').forEach((x) => x.classList.remove('on'));
  if (!g) return;
  const t = g.closest('.plot').querySelector('.tip');
  t.textContent = g.dataset.tip; t.style.left = `${Math.min(84, Math.max(16, +g.dataset.x))}%`; t.hidden = false; g.classList.add('on');
};
grid.addEventListener('pointermove', tip); grid.addEventListener('pointerdown', tip); grid.addEventListener('pointerleave', tip);
document.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', () => { days = +b.dataset.days; load(); }));
$('team').addEventListener('change', (e) => { team = e.target.checked; load(); });
$('reload').addEventListener('click', load);
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (shown && session) redraw(); } }); // the charts are drawn to the screen's width
let seen = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && session && Date.now() - seen > 60000) { seen = Date.now(); load(); } });
setInterval(() => { if (!document.hidden && session) load(); }, 5 * 60000);
if (session && session.refresh) load(); else showLogin();
