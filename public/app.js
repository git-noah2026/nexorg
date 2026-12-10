/* NEXORG – persönliche Finanzplanung by Andrerer */
'use strict';
(() => {
  // =============================================================== Hilfsfunktionen
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  const uid = () => {
    const b = crypto.getRandomValues(new Uint8Array(12));
    return [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 20);
  };
  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoDate(new Date());
  const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5);
  const fmtDate = (s) => {
    if (!s) return '';
    const [y, m, d] = String(s).slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
  };
  const byText = (f) => (a, b) => String(f(a) || '').localeCompare(String(f(b) || ''), 'de');
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const formData = (form) => {
    const o = {};
    new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
    return o;
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Geld wird immer in Cent (ganze Zahlen) gerechnet – keine Rundungsfehler wie 0,1 + 0,2 = 0,30000000000000004.
  const EUR = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
  const NUM0 = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0 });
  const NUM1 = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 1 });
  const money = (cents) => EUR.format((Number(cents) || 0) / 100);
  const money0 = (cents) => `${NUM0.format(Math.round((Number(cents) || 0) / 100))} €`;
  const signed = (cents) => (cents > 0 ? `+${money(cents)}` : money(cents));
  const toCents = (v, { negative = false } = {}) => {
    let s = String(v ?? '').trim().replace(/\s|€/g, '').replace(/^−/, '-');
    if (!s) return NaN;
    let sign = 1;
    if (negative && s.startsWith('-')) { sign = -1; s = s.slice(1); }
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56 → 1234.56
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.500 → 1500
    if (!/^\d+(\.\d{0,2})?$/.test(s)) return NaN;
    return sign * Math.round(Number(s) * 100);
  };
  const centsInput = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
  const MAX_CENTS = 100000000 * 100; // 100 Mio. €
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

  // ---------------------------------------------------------------- Monate ('JJJJ-MM')
  const curYM = () => today().slice(0, 7);
  const ymOf = (d) => String(d || '').slice(0, 7);
  const ymAdd = (ym, n) => {
    const [y, m] = ym.split('-').map(Number);
    const t = y * 12 + (m - 1) + n;
    return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
  };
  const ymDiff = (a, b) => {
    const [ay, am] = a.split('-').map(Number);
    const [by, bm] = b.split('-').map(Number);
    return (by - ay) * 12 + (bm - am);
  };
  const isYM = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ''));
  const ymDate = (ym) => new Date(`${ym}-15T12:00:00`);
  const MONTH_L = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' });
  const MONTH_M = new Intl.DateTimeFormat('de-AT', { month: 'long' });
  const MONTH_S = new Intl.DateTimeFormat('de-AT', { month: 'short' });
  const fmtYM = (ym) => (isYM(ym) ? MONTH_L.format(ymDate(ym)) : '');
  const fmtMonth = (ym) => (isYM(ym) ? MONTH_M.format(ymDate(ym)) : '');
  const fmtYMs = (ym) => `${MONTH_S.format(ymDate(ym)).replace('.', '')} ${ym.slice(2, 4)}`;
  const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  // Akzeptiert 2026-12, 12/2026, 12.2026
  const parseYM = (v) => {
    const s = String(v || '').trim();
    if (!s) return '';
    if (isYM(s)) return s;
    const m = s.match(/^(\d{1,2})[./-](\d{4})$/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${m[2]}-${pad(Number(m[1]))}`;
    return null;
  };

  // =============================================================== Icons
  const ICONS = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    trend: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
    in: '<path d="M17 7 7 17"/><path d="M17 17H7V7"/>',
    out: '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkc: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    circle: '<circle cx="12" cy="12" r="10"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    bank: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7"/><path d="m12 2 9 5H3z"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    pie: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
    piggy: '<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><path d="M16 11h.01"/>',
    smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  };
  const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  // =============================================================== Fachliches
  // Fixposten (items): { kind: 'in' | 'out', name, category, amount (Cent), every: 0|1|2|3|6|12 (0 = einmalig),
  //                      start: 'JJJJ-MM', end: 'JJJJ-MM' | '', day: 1–31 | '', note }
  const KIND = {
    in: { l: 'Einnahme', pl: 'Einnahmen', ic: 'in' },
    out: { l: 'Ausgabe', pl: 'Ausgaben', ic: 'out' },
  };
  const EVERY = { 1: 'monatlich', 3: 'vierteljährlich', 6: 'halbjährlich', 12: 'jährlich', 2: 'alle 2 Monate', 0: 'einmalig' };
  const EVERY_ORDER = [1, 3, 6, 12, 2, 0];
  const everyOf = (it) => (Number(it.every) in EVERY ? Number(it.every) : 1);
  const occurs = (it, ym) => {
    const e = everyOf(it);
    if (!isYM(it.start)) return false;
    if (e === 0) return ym === it.start;
    if (ym < it.start || (it.end && ym > it.end)) return false;
    return ymDiff(it.start, ym) % e === 0;
  };
  const dayOf = (it, ym) => Math.min(Math.max(1, Number(it.day) || 1), daysInMonth(ym));
  // Zählt für den Monatsdurchschnitt, wenn der Posten läuft bzw. innerhalb seines ersten Intervalls beginnt
  const isActive = (it, ym = curYM()) => {
    const e = everyOf(it);
    return e > 0 && isYM(it.start) && it.start <= ymAdd(ym, e - 1) && (!it.end || it.end >= ym);
  };
  const isEnded = (it) => (everyOf(it) === 0 ? it.start < curYM() : !!(it.end && it.end < curYM()));
  const perMonth = (it) => { const e = everyOf(it); return e ? Math.round(it.amount / e) : 0; };
  const nextOcc = (it, from) => {
    const e = everyOf(it);
    if (!isYM(it.start)) return '';
    if (e === 0) return it.start >= from ? it.start : '';
    const m = it.start >= from ? it.start : ymAdd(it.start, Math.ceil(ymDiff(it.start, from) / e) * e);
    return it.end && m > it.end ? '' : m;
  };
  // Nächste Fälligkeit ab heute (ein Termin im laufenden Monat, dessen Tag vorbei ist, zählt nicht mehr)
  const nextDue = (it) => {
    const cur = curYM();
    let m = nextOcc(it, cur);
    if (m === cur && it.day && dayOf(it, m) < Number(today().slice(8, 10))) m = nextOcc(it, ymAdd(cur, 1));
    return m;
  };
  const everyText = (it) => {
    const e = everyOf(it);
    if (e === 0) return `einmalig im ${fmtYM(it.start)}`;
    let t = EVERY[e];
    if (e === 12) t += ` im ${fmtMonth(it.start)}`;
    if (e === 1 && it.day) t += `, am ${it.day}.`;
    return t;
  };

  const DEFAULT_CATS = {
    in: ['Gehalt', 'Sonderzahlungen', 'Beihilfen', 'Nebeneinkünfte', 'Mieteinnahmen', 'Sonstiges'],
    out: ['Wohnen', 'Energie', 'Versicherungen', 'Mobilität', 'Kommunikation', 'Abos & Medien', 'Kredite', 'Kinder', 'Gesundheit', 'Sonstiges'],
  };
  // Vorschläge für den Start (Österreich: 13. und 14. Gehalt, Familienbeihilfe, ORF-Beitrag, Klimaticket)
  const SUGGEST_ITEMS = [
    { kind: 'in', name: 'Gehalt', category: 'Gehalt', every: 1 },
    { kind: 'in', name: 'Urlaubsgeld (13. Gehalt)', category: 'Sonderzahlungen', every: 12, month: '06' },
    { kind: 'in', name: 'Weihnachtsgeld (14. Gehalt)', category: 'Sonderzahlungen', every: 12, month: '11' },
    { kind: 'in', name: 'Familienbeihilfe', category: 'Beihilfen', every: 1 },
    { kind: 'out', name: 'Miete', category: 'Wohnen', every: 1 },
    { kind: 'out', name: 'Strom & Gas', category: 'Energie', every: 1 },
    { kind: 'out', name: 'Handy & Internet', category: 'Kommunikation', every: 1 },
    { kind: 'out', name: 'ORF-Beitrag', category: 'Abos & Medien', every: 1 },
    { kind: 'out', name: 'Streaming', category: 'Abos & Medien', every: 1 },
    { kind: 'out', name: 'Haushaltsversicherung', category: 'Versicherungen', every: 12 },
    { kind: 'out', name: 'Kfz-Versicherung', category: 'Mobilität', every: 3 },
    { kind: 'out', name: 'Klimaticket', category: 'Mobilität', every: 12 },
  ];
  const SUGGEST_BUDGETS = ['Lebensmittel', 'Drogerie', 'Essen gehen', 'Freizeit', 'Kleidung', 'Tanken', 'Geschenke'];

  // Budgets: { name, amount (Cent/Monat), note } · Ausgaben (expenses): { budget (ID), date, amount (Cent), note }
  // Sparziele (goals): { name, target (Cent), due: 'JJJJ-MM' | '', rate (Cent/Monat, 0 = automatisch), note,
  //                      deposits: [{ id, date, amount (Cent, Entnahme negativ), note }] }
  // Einstellungen (settings/plan): { balance (Cent, darf negativ sein), balanceDate: 'JJJJ-MM-TT', horizon }

  // =============================================================== Zustand
  const COLS = ['items', 'budgets', 'expenses', 'goals', 'settings'];
  const S = {
    authReady: false, session: null, loaded: false, schemaMissing: false, recovery: false,
    db: Object.fromEntries(COLS.map((c) => [c, new Map()])),
    rt: 'off', online: navigator.onLine,
  };
  const UI = { authTab: 'login', authMsg: null, f: { q: '', fixKind: 'all' } };

  const list = (col) => [...S.db[col].values()];
  const get = (col, id) => (id ? S.db[col].get(id) : undefined);
  const byCreated = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  const items = () => list('items');
  const budgets = () => list('budgets').sort(byCreated);
  const expenses = () => list('expenses');
  const goals = () => list('goals').sort(byCreated);
  const planOf = () => get('settings', 'plan') || {};
  const userId = () => S.session?.user?.id;
  const userName = () => {
    const u = S.session?.user;
    return String(u?.user_metadata?.name || '').trim() || String(u?.email || '').split('@')[0] || 'Ich';
  };
  const lc = (s) => String(s || '').toLocaleLowerCase('de');

  // ---------------------------------------------------------------- Budgets & Ausgaben
  const expIn = (ym, budgetId = null, upTo = '') => expenses().filter((e) => ymOf(e.date) === ym
    && (budgetId === null || e.budget === budgetId) && (!upTo || e.date <= upTo));
  const spentIn = (budgetId, ym, upTo = '') => sum(expIn(ym, budgetId, upTo), (e) => e.amount);
  const budgetState = (spent, amount) => (spent > amount ? 'bad' : amount && spent >= amount * 0.85 ? 'warn' : '');

  // ---------------------------------------------------------------- Sparziele
  const savedOf = (g) => Math.max(0, sum(g.deposits || [], (d) => d.amount));
  const depIn = (g, ym, upTo = '') => sum((g.deposits || []).filter((d) => !d.start && ymOf(d.date) === ym && (!upTo || d.date <= upTo)), (d) => d.amount);
  const goalDone = (g) => savedOf(g) >= (Number(g.target) || 0);
  // Nötige Sparrate: Rest (Stand zu Monatsbeginn) verteilt auf die Monate bis zum Zieldatum (inkl. laufendem Monat)
  const neededRate = (g) => {
    if (!isYM(g.due) || goalDone(g)) return 0;
    const cur = curYM();
    const months = Math.max(1, ymDiff(cur, g.due) + 1);
    const base = Math.max(0, g.target - (savedOf(g) - depIn(g, cur)));
    return Math.ceil(base / months);
  };
  const rateOf = (g) => (goalDone(g) ? 0 : (Number(g.rate) || neededRate(g)));
  const reachYM = (g) => {
    if (goalDone(g)) return 'done';
    const r = rateOf(g);
    if (!r) return '';
    let m = curYM();
    let saved = savedOf(g) + Math.max(0, r - depIn(g, m));
    for (let n = 0; saved < g.target; n++) {
      if (n > 600) return '';
      m = ymAdd(m, 1);
      saved += r;
    }
    return m;
  };

  // ---------------------------------------------------------------- Monatsplan (Durchschnitt)
  function monthly() {
    let inc = 0;
    let fix = 0;
    for (const it of items()) {
      if (!isActive(it)) continue;
      if (it.kind === 'in') inc += perMonth(it); else fix += perMonth(it);
    }
    const bud = sum(budgets(), (b) => b.amount);
    const save = sum(goals(), rateOf);
    return { inc, fix, bud, save, free: inc - fix - bud - save };
  }

  // ---------------------------------------------------------------- Prognose
  // Ab dem Monat des eingetragenen Kontostands: je Monat Einnahmen − Fixkosten − Budgets − Sparraten.
  // Im ersten Monat zählen nur Fixposten nach dem Stichtag, Budgets und Sparraten nur, soweit noch offen.
  function forecast(horizon) {
    const plan = planOf();
    const bDate = /^\d{4}-\d{2}-\d{2}$/.test(plan.balanceDate || '') ? plan.balanceDate : today();
    const startYM = ymOf(bDate);
    const bDay = Number(bDate.slice(8, 10));
    const n = Math.max(0, ymDiff(startYM, curYM())) + horizon;
    let bal = Number(plan.balance) || 0;
    const gs = goals().filter((g) => !goalDone(g)).map((g) => ({ g, saved: savedOf(g), rate: rateOf(g) }));
    let savings = sum(goals(), savedOf);
    const its = items();
    const bs = budgets();
    const rows = [];
    for (let i = 0; i < n; i++) {
      const m = ymAdd(startYM, i);
      const first = i === 0;
      let inc = 0;
      let fix = 0;
      for (const it of its) {
        if (!occurs(it, m) || (first && dayOf(it, m) <= bDay)) continue;
        if (it.kind === 'in') inc += it.amount; else fix += it.amount;
      }
      const bud = sum(bs, (b) => (first ? Math.max(0, b.amount - spentIn(b.id, m, bDate)) : b.amount));
      let save = 0;
      for (const s of gs) {
        let r = first ? Math.max(0, s.rate - depIn(s.g, m, bDate)) : s.rate;
        r = Math.min(r, Math.max(0, s.g.target - s.saved));
        s.saved += r;
        save += r;
      }
      savings += save;
      const start = bal;
      bal += inc - fix - bud - save;
      rows.push({ ym: m, start, inc, fix, bud, save, end: bal, savings });
    }
    return { rows, startYM, bDate, hasPlan: !!plan.balanceDate, balance: Number(plan.balance) || 0 };
  }

  // =============================================================== Supabase
  const CFG = window.NEXORG_CONFIG || {};
  const configured = !!(CFG.supabaseUrl && CFG.supabaseKey);
  const sb = configured && window.supabase
    ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'nexorg-auth' },
    })
    : null;

  const appBase = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`;
  const isNetworkMsg = (m) => /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String(m || ''));
  const isMissingSchema = (e) => e && (e.code === 'PGRST202' || e.code === 'PGRST205' || e.code === '42P01' || /could not find the (function|table)/i.test(e.message || ''));

  function putRow(row) {
    const m = S.db[row.collection];
    if (!m) return;
    if (row.deleted || !row.data) m.delete(row.id);
    else m.set(row.id, { ...row.data, id: row.id });
  }

  async function loadAll() {
    const fresh = Object.fromEntries(COLS.map((c) => [c, new Map()]));
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('no_records').select('collection,id,data,deleted')
        .eq('user_id', userId()).eq('deleted', false).order('id').range(from, from + 999);
      if (error) {
        if (isMissingSchema(error)) S.schemaMissing = true;
        throw new Error(isNetworkMsg(error.message) ? 'Keine Verbindung zum Server.' : error.message);
      }
      data.forEach((row) => { if (fresh[row.collection] && row.data) fresh[row.collection].set(row.id, { ...row.data, id: row.id }); });
      if (data.length < 1000) break;
    }
    S.db = fresh;
    S.loaded = true;
  }

  let channel = null;
  function subscribe() {
    unsubscribe();
    const me = userId();
    let wasDown = false;
    channel = sb.channel(`nexorg-${me}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'no_records', filter: `user_id=eq.${me}` }, (p) => {
        if (p.new && p.new.collection) { putRow(p.new); scheduleRender(); }
      })
      .subscribe((status) => {
        S.rt = status;
        if (status === 'SUBSCRIBED' && wasDown) loadAll().then(scheduleRender).catch(() => {});
        if (status !== 'SUBSCRIBED') wasDown = true;
        renderConn();
      });
  }
  function unsubscribe() {
    if (channel) { sb.removeChannel(channel); channel = null; }
    S.rt = 'off';
  }

  // Speichern: optimistisch lokal, dann in Supabase (bei Fehler wird zurückgerollt)
  async function save(col, obj) {
    const id = obj.id || uid();
    const prev = S.db[col].get(id);
    const data = { ...obj, id, updatedAt: new Date().toISOString() };
    if (!data.createdAt) data.createdAt = data.updatedAt;
    S.db[col].set(id, data);
    scheduleRender();
    const { error } = await sb.from('no_records')
      .upsert({ user_id: userId(), collection: col, id, data, deleted: false }, { onConflict: 'user_id,collection,id' });
    if (error) {
      if (prev) S.db[col].set(id, prev); else S.db[col].delete(id);
      scheduleRender();
      throw new Error(isNetworkMsg(error.message) ? 'Keine Verbindung – Änderung nicht gespeichert.' : error.message);
    }
    return data;
  }

  async function remove(col, id) {
    const prev = S.db[col].get(id);
    S.db[col].delete(id);
    scheduleRender();
    const { error } = await sb.from('no_records').update({ deleted: true, data: null }).match({ user_id: userId(), collection: col, id });
    if (error) {
      if (prev) S.db[col].set(id, prev);
      scheduleRender();
      throw new Error(isNetworkMsg(error.message) ? 'Keine Verbindung – nicht gelöscht.' : error.message);
    }
  }

  // =============================================================== Oberfläche: Bausteine
  function toast(msg, type = 'ok') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${icon(type === 'bad' ? 'alert' : 'checkc')}<span>${esc(msg)}</span>`;
    $('#toast-root').append(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, type === 'bad' ? 5200 : 2800);
    setTimeout(() => el.remove(), type === 'bad' ? 5600 : 3200);
  }
  const fail = (e) => toast(e?.message || String(e), 'bad');

  const inp = (name, label, val = '', attrs = '', hint = '') =>
    `<label class="field"><span>${label}</span><input name="${name}" value="${esc(val)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
  const area = (name, label, val = '', attrs = '') =>
    `<label class="field"><span>${label}</span><textarea name="${name}" ${attrs}>${esc(val)}</textarea></label>`;
  const moneyInp = (name, label, cents, hint = '', { required = true, small = false, negative = false } = {}) =>
    `<label class="field"><span>${label}</span><div class="money-in${small ? ' sm' : ''}"><input name="${name}" value="${esc(negative && cents < 0 ? `-${centsInput(-cents)}` : centsInput(cents))}" inputmode="decimal" autocomplete="off" placeholder="0,00"${required ? ' required' : ''}></div>${hint ? `<small>${hint}</small>` : ''}</label>`;
  const monthInp = (name, label, val = '', attrs = '', hint = '') =>
    inp(name, label, val, `type="month" placeholder="JJJJ-MM" pattern="\\d{4}-\\d{2}" ${attrs}`, hint);

  // Modal mit Formular. onSubmit(form, close) – Fehler werden als Toast gezeigt, Modal bleibt offen.
  function modal({ title, body, size = '', submit = 'Speichern', cancel = 'Abbrechen', danger = false, extra = '', onSubmit, onOpen, onClose }) {
    const root = $('#modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-bg';
    wrap.innerHTML = `<form class="modal ${size}" novalidate>
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="btn ghost icon sm" data-close aria-label="Schließen">${icon('x')}</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot">${extra ? `<div class="left">${extra}</div>` : ''}${cancel ? `<button type="button" class="btn" data-close>${esc(cancel)}</button>` : ''}
        ${submit ? `<button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${esc(submit)}</button>` : ''}</div>
    </form>`;
    const form = $('form', wrap);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      wrap.remove();
      document.removeEventListener('keydown', onKey);
      onClose?.();
    };
    const onKey = (e) => { if (e.key === 'Escape' && root.lastElementChild === wrap) close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    $$('[data-close]', wrap).forEach((b) => b.addEventListener('click', close));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const invalid = $$('[required]', form).find((x) => !String(x.value).trim());
      if (invalid) { invalid.focus(); toast('Bitte fülle alle Pflichtfelder aus.', 'bad'); return; }
      if (!onSubmit) return close();
      const btn = $('button[type="submit"]', form);
      btn.disabled = true;
      try { if ((await onSubmit(form, close)) !== false) close(); } catch (err) { fail(err); } finally { btn.disabled = false; }
    });
    root.append(wrap);
    onOpen?.(form, close);
    const first = $('[autofocus], input:not([type="hidden"]):not([type="radio"]), select, textarea', form);
    if (first && !matchMedia('(max-width: 560px)').matches) first.focus();
    return close;
  }

  const confirmBox = (title, text, { ok = 'Bestätigen', danger = false } = {}) => new Promise((resolve) => {
    let yes = false;
    modal({ title, size: 'sm', submit: ok, danger, body: `<p>${text}</p>`, onSubmit: () => { yes = true; }, onClose: () => resolve(yes) });
  });

  const empty = (ic, title, text, action = '') =>
    `<div class="empty"><div class="ic">${icon(ic)}</div><b>${esc(title)}</b><p>${text}</p>${action}</div>`;
  const pageHead = (title, sub = '', actions = '') => `<div class="page-head"><div class="titles"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
  const sumCard = (cls, ic, label, value, sub) =>
    `<div class="sum ${cls}"><div class="label"><span class="ic">${icon(ic)}</span>${label}</div><div class="value" title="${esc(value)}">${value}</div><div class="sub">${sub}</div></div>`;
  const alertBox = (cls, ic, html) => `<div class="alert ${cls}">${icon(ic)}<p>${html}</p></div>`;
  const meter = (value, max, cls = '') => `<div class="meter ${cls}" role="meter" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.max(0, value)}"><i style="width:${max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0}%"></i></div>`;
  const searchBox = (ph) => `<div class="search">${icon('search')}<input type="search" data-filter="q" data-keep="q" value="${esc(UI.f.q)}" placeholder="${esc(ph)}"></div>`;

  // ---------------------------------------------------------------- Diagramme
  // Achsenbeschriftung: ganze Euro, ab 10.000 € als „Tsd.“, ab 1 Mio. als „Mio.“ – eine Schreibweise je Achse
  const axisMoney = (c, big) => {
    const v = c / 100;
    if (big >= 1e8) return `${NUM1.format(v / 1e6)} Mio. €`;
    if (big >= 1e6) return `${NUM0.format(v / 1000)} Tsd. €`;
    return `${NUM0.format(v)} €`;
  };
  function niceTicks(lo, hi, n) {
    const raw = (hi - lo) / n;
    const p = 10 ** Math.floor(Math.log10(raw));
    const f = raw / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const out = [];
    for (let t = Math.floor(lo / step) * step; t <= Math.ceil(hi / step) * step + step / 2; t += step) out.push(Math.round(t));
    return out;
  }

  const CH = new Map(); // id → { rows, h, label, savings }
  const chartBox = (id, rows, opts) => {
    CH.set(id, { rows, ...opts });
    return `<div class="chart" data-chart="${id}" tabindex="0" role="img" aria-label="${esc(opts.label)}" style="height:${opts.h}px"></div>`;
  };
  const chartLegend = (rows, savings) => {
    const last = rows[rows.length - 1];
    if (!last) return '';
    return `<div class="legend" style="margin:0 0 10px">
      <span><i class="ln" style="background:var(--s1)"></i>Kontostand <b>${money0(last.end)}</b></span>
      ${savings ? `<span><i class="ln" style="background:var(--s2)"></i>Ersparnisse in Sparzielen <b>${money0(last.savings)}</b></span>` : ''}
      <span class="muted">Ende ${esc(fmtYM(last.ym))}</span></div>`;
  };

  function drawChart(el) {
    const c = CH.get(el.dataset.chart);
    if (!c || !c.rows.length) { el.innerHTML = ''; return; }
    const { rows } = c;
    const W = Math.max(260, el.clientWidth || 600);
    const H = c.h;
    const vals = rows.flatMap((r) => (c.savings ? [r.end, r.savings] : [r.end]));
    let lo = Math.min(0, ...vals);
    let hi = Math.max(0, ...vals);
    if (hi === lo) hi = lo + 100000;
    const ticks = niceTicks(lo, hi, H < 260 ? 3 : 5);
    lo = ticks[0];
    hi = ticks[ticks.length - 1];
    const big = Math.max(Math.abs(lo), Math.abs(hi));
    const padL = Math.max(...ticks.map((t) => axisMoney(t, big).length)) * 6.3 + 12;
    const padR = 14;
    const padT = 10;
    const padB = 26;
    const iw = W - padL - padR;
    const ih = H - padT - padB;
    const n = rows.length;
    const x = (i) => padL + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
    const y = (v) => padT + ih - ((v - lo) / (hi - lo)) * ih;
    const line = (f) => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(f(r)).toFixed(1)}`).join('');
    const y0 = y(0).toFixed(1);
    const area = `${line((r) => r.end)}L${x(n - 1).toFixed(1)} ${y0}L${x(0).toFixed(1)} ${y0}Z`;
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 62))));
    const xt = rows.map((r, i) => (i % every === 0 ? `<text class="tick" x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : 'middle'}">${esc(fmtYMs(r.ym))}</text>` : '')).join('');
    const yt = ticks.map((t) => `${t === 0 ? '' : `<line class="gridl" x1="${padL}" x2="${W - padR}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`}
      <text class="tick" x="${padL - 8}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${esc(axisMoney(t, big))}</text>`).join('');
    el.innerHTML = `<svg class="plot" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${lo < 0 ? `<rect class="neg" x="${padL}" y="${y0}" width="${iw}" height="${(y(lo) - y(0)).toFixed(1)}"/>` : ''}
      ${yt}
      <path class="a1" d="${area}"/>
      <line class="zero" x1="${padL}" x2="${W - padR}" y1="${y0}" y2="${y0}"/>
      ${c.savings ? `<path class="l2" d="${line((r) => r.savings)}"/>` : ''}
      <path class="l1" d="${line((r) => r.end)}"/>
      <circle class="dot1" cx="${x(n - 1).toFixed(1)}" cy="${y(rows[n - 1].end).toFixed(1)}" r="4"/>
      ${xt}
      <g data-hover hidden><line class="cross" y1="${padT}" y2="${padT + ih}"/>${c.savings ? '<circle class="dot2" r="4.5"/>' : ''}<circle class="dot1" r="4.5"/></g>
    </svg><div class="tip" hidden></div>`;
    c.geo = { x, y, padL, iw, n, W };
    let idx = -1;
    const show = (i) => {
      idx = Math.max(0, Math.min(n - 1, i));
      const r = rows[idx];
      const g = $('[data-hover]', el);
      g.hidden = false;
      const cx = x(idx).toFixed(1);
      $('line', g).setAttribute('x1', cx);
      $('line', g).setAttribute('x2', cx);
      const d1 = $('.dot1', g);
      d1.setAttribute('cx', cx);
      d1.setAttribute('cy', y(r.end).toFixed(1));
      const d2 = $('.dot2', g);
      if (d2) { d2.setAttribute('cx', cx); d2.setAttribute('cy', y(r.savings).toFixed(1)); }
      const tip = $('.tip', el);
      const delta = r.end - r.start;
      tip.innerHTML = `<div class="h">Ende ${esc(fmtYM(r.ym))}</div>
        <div class="r"><i class="ln" style="background:var(--s1)"></i><b>${money(r.end)}</b><span>Kontostand</span></div>
        ${c.savings ? `<div class="r"><i class="ln" style="background:var(--s2)"></i><b>${money(r.savings)}</b><span>Ersparnisse</span></div>` : ''}
        <div class="r" style="margin-top:4px"><span>Im Monat: ${esc(signed(delta))}</span></div>`;
      tip.hidden = false;
      const tw = tip.offsetWidth;
      let left = x(idx) + 14;
      if (left + tw > W) left = x(idx) - tw - 14;
      tip.style.left = `${Math.max(0, left)}px`;
      tip.style.top = `${Math.max(0, Math.min(y(r.end) - 20, H - tip.offsetHeight - 30))}px`;
    };
    const hide = () => { idx = -1; $('[data-hover]', el).hidden = true; $('.tip', el).hidden = true; };
    el.onpointermove = (e) => {
      const rect = el.getBoundingClientRect();
      show(Math.round(((e.clientX - rect.left - padL) / iw) * (n - 1)));
    };
    el.onpointerleave = hide;
    el.onblur = hide;
    el.onkeydown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        show(idx < 0 ? n - 1 : idx + (e.key === 'ArrowRight' ? 1 : -1));
      } else if (e.key === 'Escape') hide();
    };
  }
  const drawCharts = () => $$('[data-chart]').forEach(drawChart);

  // Aufteilung des Monatseinkommens als segmentierter Balken (feste Farbreihenfolge)
  function splitBar(m) {
    const parts = [
      { l: 'Fixkosten', v: m.fix, c: 'var(--s1)' },
      { l: 'Budgets', v: m.bud, c: 'var(--s2)' },
      { l: 'Sparen', v: m.save, c: 'var(--s3)' },
      { l: 'Frei', v: Math.max(0, m.free), c: 'var(--s4)' },
    ];
    const total = Math.max(m.inc, m.fix + m.bud + m.save);
    if (!total) return '';
    const shown = parts.filter((p) => p.v > 0);
    return `<div class="segbar" role="img" aria-label="${esc(shown.map((p) => `${p.l} ${money0(p.v)}`).join(', '))}">
        ${shown.map((p) => `<i tabindex="0" style="flex:${p.v} 1 0;background:${p.c}" title="${esc(`${p.l}: ${money(p.v)} (${pct(p.v, total)} %)`)}"></i>`).join('')}
      </div>
      <div class="legend">${parts.map((p) => `<span><i class="sw" style="background:${p.c}"></i>${p.l} <b>${money0(p.v)}</b>${m.inc ? ` <small>${pct(p.v, m.inc)} %</small>` : ''}</span>`).join('')}</div>`;
  }

  // =============================================================== Rendern
  let renderQueued = false;
  const scheduleRender = () => {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; render(); });
  };

  function render() {
    const app = $('#app');
    const a = document.activeElement;
    const keep = a && app.contains(a) ? a.dataset.keep : null;
    const selStart = keep && 'selectionStart' in a ? a.selectionStart : null;
    CH.clear();
    app.innerHTML = view();
    drawCharts();
    if (keep) {
      const el = $(`[data-keep="${keep}"]`, app);
      if (el) { el.focus(); try { if (selStart != null) el.setSelectionRange(selStart, selStart); } catch { /* */ } }
    }
  }

  function view() {
    if (!configured || !sb) return viewMessage('Supabase ist nicht verbunden', 'In <code>public/config.js</code> fehlen Project URL und Publishable Key.');
    if (!S.authReady) return bootScreen('Anmeldung wird geprüft …');
    if (!S.session) return viewAuth();
    if (S.recovery) return viewRecovery();
    if (S.schemaMissing) return viewSetup();
    if (!S.loaded) return bootScreen('Daten werden geladen …');
    return viewShell();
  }

  const bootScreen = (t) => `<div class="boot"><img src="icon.svg" alt="" width="56" height="56"><span>${esc(t)}</span></div>`;
  const viewMessage = (title, text) => `<div class="auth-panel" style="min-height:100vh"><div class="auth-box"><img src="icon.svg" width="48" height="48" alt="" style="border-radius:12px;margin-bottom:18px"><h2>${esc(title)}</h2><p class="muted">${text}</p></div></div>`;

  function viewSetup() {
    return `<div class="auth-panel" style="min-height:100vh"><div class="auth-box" style="max-width:560px">
      <img src="icon.svg" width="48" height="48" alt="" style="border-radius:12px;margin-bottom:18px">
      <h2>Datenbank wird noch eingerichtet</h2>
      <p class="muted">Die Anmeldung hat geklappt – aber im Supabase-Projekt fehlt noch die NEXORG-Tabelle.</p>
      <div class="alert" style="margin-bottom:16px">${icon('info')}<p>Auf GitHub unter <b>Actions → „Supabase-Datenbank“ → Run workflow</b> starten
      (braucht das Secret <code>SUPABASE_ACCESS_TOKEN</code>) – oder den Inhalt von
      <code>supabase/migrations/…_nexorg_init.sql</code> einmal im Supabase SQL-Editor ausführen.</p></div>
      <div class="row"><button class="btn primary" data-act="retry">${icon('undo')} Erneut prüfen</button><button class="btn ghost" data-act="logout">Abmelden</button></div>
    </div></div>`;
  }

  // ---------------------------------------------------------------- Anmeldung
  function authArt() {
    return `<div class="auth-art">
      <img src="logo-dark.svg" alt="NEXORG by Andrerer">
      <div class="claim">
        <h1>Dein Geld. <em>Mit Plan.</em></h1>
        <p>NEXORG ist die Finanzplanung der NEX-Familie – damit du heute schon weißt, wie es in einem Jahr auf deinem Konto aussieht.</p>
        <ul>
          <li>${icon('repeat')} Fixkosten &amp; Einnahmen – monatlich, quartalsweise, jährlich</li>
          <li>${icon('wallet')} Monatsbudget je Kategorie mit Plan/Ist-Vergleich</li>
          <li>${icon('target')} Sparziele mit der nötigen Sparrate pro Monat</li>
          <li>${icon('trend')} Kontostand-Prognose für 12 bis 36 Monate</li>
        </ul>
      </div>
      <div class="fine">Ein Andrerer-Konto für alle NEX-Apps. Deine Planung sieht nur du.</div>
    </div>`;
  }

  function viewAuth() {
    const t = UI.authTab;
    const msg = UI.authMsg ? `<div class="alert ${UI.authMsg.type || ''} err">${icon(UI.authMsg.type === 'bad' ? 'alert' : 'info')}<p>${esc(UI.authMsg.text)}</p></div>` : '';
    let box;
    if (t === 'forgot') {
      box = `<h2>Passwort vergessen</h2><p>Wir schicken dir einen Link zum Zurücksetzen.</p>${msg}
        <form class="form" data-form="forgot">${inp('email', 'E-Mail', '', 'type="email" autocomplete="email" required')}
        <button class="btn primary lg block">Link senden</button></form>
        <div class="switch"><a href="#" data-act="auth-tab" data-tab="login">Zurück zur Anmeldung</a></div>`;
    } else {
      box = `<h2>${t === 'login' ? 'Willkommen zurück' : 'Konto erstellen'}</h2>
        <p>${t === 'login' ? 'Melde dich mit deinem Andrerer-Konto an.' : 'In unter einer Minute startklar – kostenlos.'}</p>
        <div class="tabs2"><button type="button" class="${t === 'login' ? 'on' : ''}" data-act="auth-tab" data-tab="login">Anmelden</button><button type="button" class="${t === 'register' ? 'on' : ''}" data-act="auth-tab" data-tab="register">Registrieren</button></div>
        ${msg}
        <form class="form" data-form="${t}">
          ${t === 'register' ? inp('name', 'Dein Name', '', 'autocomplete="name" required') : ''}
          ${inp('email', 'E-Mail', '', 'type="email" autocomplete="email" required')}
          ${inp('password', 'Passwort', '', `type="password" autocomplete="${t === 'login' ? 'current-password' : 'new-password'}" required ${t === 'register' ? 'minlength="8"' : ''}`, t === 'register' ? 'Mindestens 8 Zeichen.' : '')}
          <button class="btn primary lg block">${t === 'login' ? 'Anmelden' : 'Konto erstellen'}</button>
        </form>
        ${t === 'login' ? '<div class="switch"><a href="#" data-act="auth-tab" data-tab="forgot">Passwort vergessen?</a></div>' : '<div class="switch"><small>Du hast schon ein Konto bei einer anderen NEX-App (NEXCOUNT, NEXDEPT …)? Dann einfach anmelden.</small></div>'}`;
    }
    return `<div class="auth">${authArt()}<div class="auth-panel"><div class="auth-box"><img class="logo-m" src="logo.svg" alt="NEXORG">${box}</div></div></div>`;
  }

  function viewRecovery() {
    return `<div class="auth">${authArt()}<div class="auth-panel"><div class="auth-box">
      <img class="logo-m" src="logo.svg" alt="NEXORG"><h2>Neues Passwort</h2><p>Lege ein neues Passwort für dein Konto fest.</p>
      <form class="form" data-form="recovery">${inp('password', 'Neues Passwort', '', 'type="password" autocomplete="new-password" minlength="8" required', 'Mindestens 8 Zeichen.')}
      <button class="btn primary lg block">Passwort speichern</button></form></div></div></div>`;
  }

  const authError = (m) => {
    m = String(m || '');
    if (/invalid login credentials/i.test(m)) return 'E-Mail oder Passwort ist falsch.';
    if (/email not confirmed/i.test(m)) return 'Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Bestätigungsmail).';
    if (/already registered|already been registered/i.test(m)) return 'Diese E-Mail ist bereits registriert – melde dich einfach an (auch Konten anderer NEX-Apps funktionieren).';
    if (/rate limit|too many/i.test(m)) return 'Zu viele Versuche – bitte warte kurz und versuche es dann erneut.';
    if (/password.*(at least|short|weak)/i.test(m)) return 'Das Passwort ist zu kurz oder zu schwach (mindestens 8 Zeichen).';
    if (isNetworkMsg(m)) return 'Keine Verbindung zum Server.';
    return m;
  };

  // ---------------------------------------------------------------- App-Rahmen
  const route = () => {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    return { name: parts[0] || 'home', id: parts[1] };
  };

  const connHtml = () => {
    if (!S.online) return '<span class="dot off" title="Offline"></span>';
    if (S.rt === 'SUBSCRIBED') return '<span class="dot" title="Live verbunden"></span>';
    return '<span class="dot wait" title="Verbinde …"></span>';
  };
  const renderConn = () => { const el = $('#conn'); if (el) el.innerHTML = connHtml(); };

  function viewShell() {
    const r = route();
    const tabs = [['home', 'Übersicht', 'home'], ['fix', 'Fixposten', 'repeat'], ['budget', 'Budget', 'wallet'], ['goals', 'Sparziele', 'target'], ['forecast', 'Prognose', 'trend']];
    const V = { home: viewHome, fix: viewFix, budget: viewBudget, goals: viewGoals, forecast: viewForecast, account: viewAccount };
    const body = V[r.name] ? V[r.name](r) : empty('alert', 'Seite nicht gefunden', 'Diese Seite gibt es nicht.', '<a class="btn" href="#/">Zur Übersicht</a>');
    return `<header class="head"><div class="in">
        <a class="brand" href="#/"><img src="logo-dark.svg" alt="NEXORG by Andrerer"></a>
        <nav class="tabs">${tabs.map(([k, l, ic]) => `<a href="#/${k === 'home' ? '' : k}" class="${r.name === k ? 'on' : ''}" title="${l}">${icon(ic)}<span class="lbl">${l}</span></a>`).join('')}</nav>
        <a class="me" href="#/account" title="Mein Konto"><span id="conn">${connHtml()}</span><span class="nm">${esc(userName())}</span><span class="avatar">${esc(initials(userName()))}</span></a>
      </div></header>
      <main class="content">${body}</main>
      <button class="fab" data-act="fab" aria-label="Neu erfassen">${icon('plus')}</button>`;
  }

  // ---------------------------------------------------------------- Übersicht
  function onboarding() {
    const its = items();
    const steps = [
      [!!planOf().balanceDate, 'Aktuellen Kontostand eintragen', 'Startpunkt für die Prognose', 'plan', {}],
      [its.some((i) => i.kind === 'in'), 'Einnahmen eintragen', 'Gehalt, 13./14. Gehalt, Familienbeihilfe …', 'new-item', { kind: 'in' }],
      [its.some((i) => i.kind === 'out'), 'Fixkosten eintragen', 'Miete, Strom, Versicherungen, Abos …', 'new-item', { kind: 'out' }],
      [budgets().length > 0, 'Monatsbudgets festlegen', 'Lebensmittel, Freizeit, Kleidung …', 'new-budget', {}],
      [goals().length > 0, 'Ein Sparziel anlegen', 'Notgroschen, Urlaub, neues Auto …', 'new-goal', {}],
    ];
    const done = steps.filter((s) => s[0]).length;
    if (done === steps.length) return '';
    return `<section class="card" style="margin-bottom:16px"><div class="card-head"><h2>${icon('flag')} So startest du</h2><small class="muted">${done} von ${steps.length} erledigt</small></div>
      <div class="list">${steps.map(([ok, t, s, act, d]) => `<button type="button" class="li" data-act="${act}"${d.kind ? ` data-kind="${d.kind}"` : ''}${ok ? ' disabled style="cursor:default"' : ''}>
        <span class="avatar ${ok ? 'in' : 'goal'}">${icon(ok ? 'check' : 'plus')}</span>
        <span class="grow"><span class="t"${ok ? ' style="text-decoration:line-through;color:var(--muted)"' : ''}>${t}</span><span class="s">${s}</span></span>
        ${ok ? '' : icon('right')}</button>`).join('')}</div></section>`;
  }

  function viewHome() {
    const m = monthly();
    const cur = curYM();
    const first = userName().split(' ')[0];
    const fc = forecast(12);
    const rows = fc.rows;
    const last = rows[rows.length - 1];
    const low = rows.reduce((a, r) => (r.end < a.end ? r : a), rows[0]);
    const neg = rows.find((r) => r.end < 0);

    const alerts = [];
    if (m.inc && m.free < 0) alerts.push(alertBox('bad', 'alert', `Du planst im Schnitt <b>${money(-m.free)}</b> pro Monat mehr aus, als hereinkommt. Prüfe Budgets und Sparraten.`));
    if (neg && fc.hasPlan) alerts.push(alertBox('warn', 'alert', `Laut Prognose rutscht dein Konto im <b>${esc(fmtYM(neg.ym))}</b> ins Minus (${money(neg.end)}). <a href="#/forecast">Zur Prognose</a>`));
    const over = budgets().filter((b) => spentIn(b.id, cur) > b.amount);
    if (over.length) alerts.push(alertBox('warn', 'wallet', `${over.length === 1 ? `Budget <b>${esc(over[0].name)}</b> ist` : `${over.length} Budgets sind`} diesen Monat überzogen. <a href="#/budget">Zum Budget</a>`));

    // Fällig diesen Monat
    const day = Number(today().slice(8, 10));
    const due = items().filter((it) => occurs(it, cur)).sort((a, b) => dayOf(a, cur) - dayOf(b, cur) || byText((x) => x.name)(a, b));
    const dueList = due.length
      ? `<div class="list">${due.map((it) => {
        const d = dayOf(it, cur);
        const past = it.day && d < day;
        return `<button type="button" class="li${past ? ' past' : ''}" data-act="edit-item" data-id="${esc(it.id)}">
          <span class="avatar ${it.kind}">${icon(KIND[it.kind].ic)}</span>
          <span class="grow"><span class="t">${esc(it.name)}</span><span class="s">${it.day ? `am ${d}.` : 'ohne Tag'}${it.category ? ` · ${esc(it.category)}` : ''}${everyOf(it) !== 1 ? ` · ${esc(EVERY[everyOf(it)])}` : ''}</span></span>
          <span class="end"><span class="amt c-${it.kind}">${it.kind === 'in' ? '+' : '−'}${money(it.amount)}</span></span></button>`;
      }).join('')}</div>`
      : empty('calendar', 'Nichts fällig', 'In diesem Monat stehen keine Fixposten an.');

    // Budgets diesen Monat
    const bs = budgets();
    const budList = bs.length
      ? `<div class="card-body" style="display:grid;gap:14px">${bs.slice(0, 6).map((b) => {
        const sp = spentIn(b.id, cur);
        const st = budgetState(sp, b.amount);
        return `<div><div class="row" style="gap:8px;margin-bottom:6px;font-size:13.5px"><b class="grow">${esc(b.name)}</b>
          <span class="amt" style="font-weight:600">${money0(sp)} <small>/ ${money0(b.amount)}</small></span></div>${meter(sp, b.amount, st)}
          ${st === 'bad' ? `<small class="c-bad" style="display:flex;gap:5px;align-items:center;margin-top:4px">${icon('alert')} überzogen um ${money(sp - b.amount)}</small>` : ''}</div>`;
      }).join('')}</div>`
      : empty('wallet', 'Noch keine Budgets', 'Lege fest, wie viel du pro Monat für Lebensmittel, Freizeit & Co. ausgeben willst.', `<button class="btn" data-act="new-budget">${icon('plus')} Budget anlegen</button>`);

    // Sparziele
    const gs = goals().filter((g) => !goalDone(g)).slice(0, 4);
    const goalList = gs.length
      ? `<div class="card-body" style="display:grid;gap:14px">${gs.map((g) => {
        const sv = savedOf(g);
        return `<div><div class="row" style="gap:8px;margin-bottom:6px;font-size:13.5px"><b class="grow">${esc(g.name)}</b>
          <span class="amt" style="font-weight:600">${money0(sv)} <small>/ ${money0(g.target)}</small></span></div>${meter(sv, g.target, 'goal')}
          <small>${rateOf(g) ? `${money(rateOf(g))} pro Monat` : 'keine Sparrate'}${isYM(g.due) ? ` · Ziel ${esc(fmtYM(g.due))}` : ''}</small></div>`;
      }).join('')}</div>`
      : empty('target', goals().length ? 'Alle Ziele erreicht' : 'Noch keine Sparziele', goals().length ? 'Zeit für ein neues Ziel?' : 'Notgroschen, Urlaub, neues Auto – leg fest, worauf du sparst.', `<button class="btn" data-act="new-goal">${icon('plus')} Sparziel anlegen</button>`);

    const freeSub = !m.inc ? 'Trag deine Einnahmen ein.' : m.free >= 0 ? 'Nach Fixkosten, Budgets und Sparen' : 'Du planst mehr aus, als hereinkommt';
    return `${pageHead(`Hallo ${esc(first)}!`, `Dein Plan für ${esc(fmtYM(cur))}`, `<button class="btn" data-act="new-expense">${icon('minus')} Ausgabe erfassen</button>`)}
      ${onboarding()}
      ${alerts.length ? `<div class="alerts">${alerts.join('')}</div>` : ''}
      <div class="sums">
        ${sumCard('in', 'in', 'Einnahmen / Monat', money0(m.inc), 'Ø inkl. Sonderzahlungen')}
        ${sumCard('out', 'repeat', 'Fixkosten / Monat', money0(m.fix), 'Ø aller regelmäßigen Ausgaben')}
        ${sumCard('goal', 'pie', 'Budgets + Sparen', money0(m.bud + m.save), `${money0(m.bud)} Budgets · ${money0(m.save)} Sparen`)}
        ${sumCard(`hero${m.free < 0 ? ' neg' : ''}`, 'coins', 'Frei verfügbar / Monat', money0(m.free), freeSub)}
      </div>
      ${m.inc || m.fix ? `<section class="card" style="margin-bottom:16px"><div class="card-head"><h2>${icon('pie')} Wohin dein Einkommen geht</h2><small class="muted">Ø pro Monat</small></div>
        <div class="card-body">${splitBar(m)}</div></section>` : ''}
      <section class="card" style="margin-bottom:16px"><div class="card-head"><h2>${icon('trend')} Kontostand in 12 Monaten</h2><a class="btn sm" href="#/forecast">Prognose ${icon('right')}</a></div>
        <div class="card-body">${fc.hasPlan
    ? `<div class="sums s3" style="margin-bottom:14px">
          ${sumCard('', 'bank', 'Kontostand', money0(fc.balance), `laut Eingabe vom ${fmtDate(fc.bDate)}`)}
          ${sumCard(last.end < 0 ? 'out' : 'in', 'trend', `Ende ${esc(fmtYM(last.ym))}`, money0(last.end), `${signed(last.end - fc.balance)} gegenüber heute`)}
          ${sumCard(low.end < 0 ? 'out' : '', 'down', 'Tiefster Stand', money0(low.end), `Ende ${esc(fmtYM(low.ym))}`)}
        </div>${chartLegend(rows, goals().length > 0)}${chartBox('home', rows, { h: 220, savings: goals().length > 0, label: `Kontostand-Prognose bis ${fmtYM(last.ym)}: ${money0(last.end)}` })}`
    : empty('bank', 'Wie viel ist jetzt auf deinem Konto?', 'Trag deinen aktuellen Kontostand ein – dann rechnet NEXORG aus, wie er sich mit deinen Fixposten, Budgets und Sparzielen entwickelt.', `<button class="btn primary" data-act="plan">${icon('bank')} Kontostand eintragen</button>`)}</div></section>
      <div class="grid g3">
        <section class="card"><div class="card-head"><h2>${icon('calendar')} Fällig im ${esc(fmtMonth(cur))}</h2><a class="btn sm ghost" href="#/fix">Alle</a></div>${dueList}</section>
        <section class="card"><div class="card-head"><h2>${icon('wallet')} Budget ${esc(fmtMonth(cur))}</h2><a class="btn sm ghost" href="#/budget">Alle</a></div>${budList}</section>
        <section class="card"><div class="card-head"><h2>${icon('target')} Sparziele</h2><a class="btn sm ghost" href="#/goals">Alle</a></div>${goalList}</section>
      </div>`;
  }

  // ---------------------------------------------------------------- Fixposten
  function itemRow(it) {
    const nd = nextDue(it);
    const e = everyOf(it);
    const badges = [
      it.end && !isEnded(it) ? `<span class="badge">bis ${esc(fmtYM(it.end))}</span>` : '',
      isYM(it.start) && it.start > curYM() && e ? `<span class="badge pri">ab ${esc(fmtYM(it.start))}</span>` : '',
      isEnded(it) ? '<span class="badge">beendet</span>' : '',
    ].filter(Boolean).join('');
    return `<button type="button" class="li" data-act="edit-item" data-id="${esc(it.id)}">
      <span class="avatar ${it.kind}">${icon(KIND[it.kind].ic)}</span>
      <span class="grow"><span class="t">${esc(it.name)}</span>
        <span class="s">${esc(everyText(it))}${nd && !isEnded(it) && e !== 1 && e !== 0 ? ` · nächste: ${esc(fmtYM(nd))}` : ''}</span>
        ${badges ? `<span class="meta">${badges}</span>` : ''}</span>
      <span class="end"><span class="amt c-${it.kind}">${money(it.amount)}</span>${e > 1 ? `<small>Ø ${money(perMonth(it))} / Monat</small>` : ''}</span>
    </button>`;
  }

  function fixColumn(kind, arr) {
    const q = lc(UI.f.q);
    const f = arr.filter((it) => !q || lc(`${it.name} ${it.category} ${it.note}`).includes(q));
    const total = sum(f.filter((it) => isActive(it)), perMonth);
    const groups = new Map();
    for (const it of f.sort(byText((x) => x.name))) {
      const k = it.category || 'Ohne Kategorie';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    const keys = [...groups.keys()].sort((a, b) => (a === 'Ohne Kategorie') - (b === 'Ohne Kategorie') || a.localeCompare(b, 'de'));
    return `<section class="card"><div class="card-head"><h2><span class="avatar ${kind}" style="width:28px;height:28px">${icon(KIND[kind].ic)}</span>${kind === 'in' ? 'Regelmäßige Einnahmen' : 'Fixkosten'}</h2>
        ${f.length ? `<span class="amt total c-${kind}">${money(total)}<small style="font-weight:500"> / Monat</small></span>` : ''}
        <button class="btn sm" data-act="new-item" data-kind="${kind}">${icon('plus')} Neu</button></div>
      ${f.length ? keys.map((k) => {
        const g = groups.get(k);
        return `<div class="group-t"><span>${esc(k)}</span><span>${money(sum(g.filter((it) => isActive(it)), perMonth))}</span></div><div class="list">${g.map(itemRow).join('')}</div>`;
      }).join('') : UI.f.q ? empty('search', 'Nichts gefunden', 'Kein Posten passt zur Suche.') : empty(KIND[kind].ic, kind === 'in' ? 'Noch keine Einnahmen' : 'Noch keine Fixkosten', kind === 'in' ? 'Gehalt, Sonderzahlungen, Beihilfen …' : 'Miete, Strom, Versicherungen, Abos …')}
    </section>`;
  }

  function viewFix() {
    const all = items();
    const k = UI.f.fixKind;
    const running = all.filter((it) => everyOf(it) > 0 && !isEnded(it));
    const once = all.filter((it) => everyOf(it) === 0 && !isEnded(it)).sort((a, b) => a.start.localeCompare(b.start));
    const ended = all.filter(isEnded).sort((a, b) => String(b.end || b.start).localeCompare(String(a.end || a.start)));
    const m = monthly();
    const chip = (v, l) => `<button class="chip ${k === v ? 'on' : ''}" data-act="fix-kind" data-k="${v}">${l}</button>`;

    if (!all.length) {
      return `${pageHead('Fixposten', 'Alles, was regelmäßig hereinkommt oder abgebucht wird – und geplante Einmal-Posten.')}
        <div class="card">${empty('repeat', 'Noch keine Fixposten', 'Fang mit dem Gehalt an – oder tippe auf einen Vorschlag. Beträge trägst du selbst ein.',
    `<div class="chips" style="justify-content:center;max-width:620px;margin:0 auto">${SUGGEST_ITEMS.map((s, i) => `<button class="chip" data-act="suggest-item" data-i="${i}">${icon(KIND[s.kind].ic)} ${esc(s.name)}</button>`).join('')}</div>
            <div class="row" style="justify-content:center;margin-top:14px"><button class="btn primary" data-act="new-item">${icon('plus')} Eigener Posten</button></div>`)}</div>`;
    }

    const onceList = once.length ? `<section class="card mt"><div class="card-head"><h2>${icon('calendar')} Geplante Einmal-Posten</h2><small class="muted">fließen nur in die Prognose ein</small>
        <button class="btn sm" data-act="new-item" data-every="0">${icon('plus')} Neu</button></div>
      <div class="list">${once.map(itemRow).join('')}</div></section>` : '';
    const endedList = ended.length ? `<details class="card mt more" style="padding:0"><summary class="card-head" style="width:100%;border-bottom:0">${icon('down')} Beendet (${ended.length})</summary>
      <div class="list" style="border-top:1px solid var(--border)">${ended.map(itemRow).join('')}</div></details>` : '';

    return `${pageHead('Fixposten', 'Alles, was regelmäßig hereinkommt oder abgebucht wird – und geplante Einmal-Posten.', `<button class="btn" data-act="new-item" data-every="0">${icon('calendar')} Einmal-Posten</button><button class="btn primary" data-act="new-item">${icon('plus')} Fixposten</button>`)}
      <div class="sums s3">
        ${sumCard('in', 'in', 'Einnahmen / Monat', money0(m.inc), 'Ø – jährliche Posten anteilig')}
        ${sumCard('out', 'out', 'Fixkosten / Monat', money0(m.fix), `${money0(m.fix * 12)} pro Jahr`)}
        ${sumCard('', 'coins', 'Bleibt nach Fixkosten', money0(m.inc - m.fix), m.inc ? `${pct(m.fix, m.inc)} % gehen für Fixkosten weg` : '')}
      </div>
      <div class="toolbar">${searchBox('Posten oder Kategorie suchen …')}<div class="chips">${chip('all', 'Alle')}${chip('in', 'Einnahmen')}${chip('out', 'Ausgaben')}</div></div>
      <div class="grid ${k === 'all' ? 'g2' : ''}">
        ${k !== 'out' ? fixColumn('in', running.filter((it) => it.kind === 'in')) : ''}
        ${k !== 'in' ? fixColumn('out', running.filter((it) => it.kind === 'out')) : ''}
      </div>
      ${onceList}${endedList}`;
  }

  // ---------------------------------------------------------------- Budget
  function viewBudget(r) {
    const cur = curYM();
    const ym = isYM(r.id) ? r.id : cur;
    const bs = budgets();
    const exp = expIn(ym).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
    const total = sum(bs, (b) => b.amount);
    const spent = sum(exp, (e) => e.amount);
    const nav = `<div class="month-nav"><a class="btn ghost icon sm" href="#/budget/${ymAdd(ym, -1)}" aria-label="Voriger Monat">${icon('left')}</a><b>${esc(fmtYM(ym))}</b>
      <a class="btn ghost icon sm" href="#/budget/${ymAdd(ym, 1)}" aria-label="Nächster Monat">${icon('right')}</a></div>${ym !== cur ? `<a class="btn sm" href="#/budget">Heute</a>` : ''}`;
    const actions = `${nav}<button class="btn" data-act="new-budget">${icon('plus')} Budget</button><button class="btn primary" data-act="new-expense" data-ym="${ym}">${icon('minus')} Ausgabe</button>`;

    if (!bs.length && !exp.length) {
      return `${pageHead('Budget', 'Wie viel willst du pro Monat für Lebensmittel, Freizeit & Co. ausgeben – und wie viel war es wirklich?')}
        <div class="card">${empty('wallet', 'Noch keine Budgets', 'Lege für jede Kategorie fest, wie viel du pro Monat ausgeben möchtest. Danach erfasst du deine Ausgaben und siehst sofort, wie viel noch übrig ist.',
    `<div class="chips" style="justify-content:center;max-width:560px;margin:0 auto">${SUGGEST_BUDGETS.map((n) => `<button class="chip" data-act="new-budget" data-name="${esc(n)}">${icon('plus')} ${esc(n)}</button>`).join('')}</div>`)}</div>`;
    }

    const isCur = ym === cur;
    const daysLeft = isCur ? daysInMonth(ym) - Number(today().slice(8, 10)) + 1 : 0;
    const left = total - spent;
    const ids = new Set(bs.map((b) => b.id));
    const orphan = exp.filter((e) => !ids.has(e.budget));
    const cards = bs.map((b) => {
      const sp = spentIn(b.id, ym);
      const rest = b.amount - sp;
      const st = budgetState(sp, b.amount);
      const perDay = isCur && rest > 0 && daysLeft > 0 ? ` · ${money(Math.floor(rest / daysLeft))} pro Tag` : '';
      return `<button type="button" class="card budget" data-act="open-budget" data-id="${esc(b.id)}" data-ym="${ym}">
        <div class="top"><b>${esc(b.name)}</b><span class="amt">${money(sp)}</span></div>
        ${meter(sp, b.amount, st)}
        <div class="nums"><span>Budget <b>${money(b.amount)}</b></span><span>${pct(sp, b.amount)} %</span></div>
        <div class="left">${rest >= 0 ? `${icon('checkc')}<span>Noch <b>${money(rest)}</b> übrig${perDay}</span>` : `<span class="c-bad" style="display:flex;gap:6px;align-items:center">${icon('alert')} Überzogen um <b>${money(-rest)}</b></span>`}</div>
      </button>`;
    }).join('');

    const byDay = new Map();
    for (const e of exp) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); }
    const expList = exp.length
      ? [...byDay.entries()].map(([d, arr]) => `<div class="group-t"><span>${fmtDate(d)}</span><span>${money(sum(arr, (e) => e.amount))}</span></div>
        <div class="list">${arr.map((e) => {
          const b = get('budgets', e.budget);
          return `<button type="button" class="li" data-act="edit-expense" data-id="${esc(e.id)}"><span class="grow"><span class="t">${esc(e.note || b?.name || 'Ausgabe')}</span><span class="s">${b ? esc(b.name) : 'Ohne Budget'}</span></span><span class="end"><span class="amt">${money(e.amount)}</span></span></button>`;
        }).join('')}</div>`).join('')
      : empty('wallet', 'Keine Ausgaben', `Im ${esc(fmtYM(ym))} ist noch nichts erfasst.`, `<button class="btn" data-act="new-expense" data-ym="${ym}">${icon('minus')} Ausgabe erfassen</button>`);

    return `${pageHead('Budget', 'Plan und Ist je Kategorie – tippe auf ein Budget für die Details.', actions)}
      <div class="sums s3">
        ${sumCard('', 'wallet', 'Budget gesamt', money0(total), plural(bs.length, 'Kategorie', 'Kategorien'))}
        ${sumCard('out', 'minus', 'Ausgegeben', money0(spent), `${pct(spent, total)} % vom Budget${orphan.length ? ` · ${money0(sum(orphan, (e) => e.amount))} ohne Budget` : ''}`)}
        ${sumCard(`hero${left < 0 ? ' neg' : ''}`, 'coins', left >= 0 ? 'Noch übrig' : 'Überzogen', money0(Math.abs(left)), isCur ? `noch ${plural(daysLeft, 'Tag', 'Tage')} im ${esc(fmtMonth(ym))}` : ym < cur ? 'Monat abgeschlossen' : 'kommender Monat')}
      </div>
      ${bs.length ? `<div class="budgets">${cards}</div>` : ''}
      <section class="card mt"><div class="card-head"><h2>${icon('minus')} Ausgaben im ${esc(fmtYM(ym))}</h2><small class="muted">${plural(exp.length, 'Eintrag', 'Einträge')}</small></div>${expList}</section>`;
  }

  // ---------------------------------------------------------------- Sparziele
  function goalCard(g) {
    const sv = savedOf(g);
    const done = goalDone(g);
    const rate = rateOf(g);
    const need = neededRate(g);
    const reach = reachYM(g);
    const cur = curYM();
    const late = isYM(g.due) && reach && reach !== 'done' && reach > g.due;
    const overdue = isYM(g.due) && !done && g.due < cur;
    const thisMonth = depIn(g, cur);
    const status = done ? '<span class="badge ok">' + icon('checkc') + ' erreicht</span>'
      : overdue ? `<span class="badge bad">${icon('alert')} Zieldatum vorbei</span>`
        : late ? `<span class="badge warn">${icon('clock')} verspätet</span>` : '';
    return `<section class="card goal-card">
      <div class="top"><span class="avatar ${done ? 'in' : 'goal'}">${icon(done ? 'check' : 'target')}</span><div class="grow"><b>${esc(g.name)}</b>
        <small>${isYM(g.due) ? `Ziel: ${esc(fmtYM(g.due))}` : 'ohne Zieldatum'}</small></div>${status}</div>
      <div class="big">${money(sv)} <small class="muted">von ${money(g.target)}</small></div>
      ${meter(sv, g.target, done ? 'done' : 'goal')}
      <div class="facts">
        <div><span>Noch offen</span><b>${money(Math.max(0, g.target - sv))}</b></div>
        <div><span>Sparrate</span><b>${rate ? `${money(rate)} / Monat` : '–'}</b>${Number(g.rate) && need && need > Number(g.rate) ? `<small class="c-bad" style="display:block">nötig: ${money(need)}</small>` : ''}</div>
        <div><span>Erreicht</span><b>${done ? 'ja 🎉' : reach ? esc(fmtYM(reach)) : 'offen'}</b></div>
        <div><span>Im ${esc(fmtMonth(cur))}</span><b>${money(thisMonth)}</b></div>
      </div>
      <div class="row wrap">${!done && rate && thisMonth < rate ? `<button class="btn primary sm" data-act="deposit-rate" data-id="${esc(g.id)}">${icon('plus')} ${money(rate - thisMonth)} einzahlen</button>` : ''}
        <button class="btn sm" data-act="deposit" data-id="${esc(g.id)}" data-sign="1">${icon('plus')} Einzahlen</button>
        <button class="btn sm" data-act="deposit" data-id="${esc(g.id)}" data-sign="-1">${icon('minus')} Entnehmen</button>
        <button class="btn ghost sm icon" data-act="open-goal" data-id="${esc(g.id)}" title="Details" aria-label="Details">${icon('right')}</button></div>
    </section>`;
  }

  function viewGoals() {
    const gs = goals();
    const open = gs.filter((g) => !goalDone(g));
    const done = gs.filter(goalDone);
    const m = monthly();
    if (!gs.length) {
      return `${pageHead('Sparziele', 'Worauf sparst du? NEXORG rechnet aus, wie viel du dafür pro Monat zur Seite legen musst.')}
        <div class="card">${empty('target', 'Noch keine Sparziele', 'Ein Notgroschen von drei Monatsausgaben ist ein guter Anfang – oder der nächste Urlaub.',
    `<div class="row wrap" style="justify-content:center"><button class="btn" data-act="new-goal" data-name="Notgroschen" data-target="${Math.max(0, (m.fix + m.bud) * 3)}">${icon('piggy')} Notgroschen</button>
          <button class="btn" data-act="new-goal" data-name="Urlaub">${icon('plus')} Urlaub</button><button class="btn primary" data-act="new-goal">${icon('plus')} Eigenes Ziel</button></div>`)}</div>`;
    }
    const saved = sum(gs, savedOf);
    const target = sum(open, (g) => g.target);
    return `${pageHead('Sparziele', 'Worauf sparst du? Die Sparraten fließen in den Monatsplan und die Prognose ein.', `<button class="btn primary" data-act="new-goal">${icon('plus')} Sparziel</button>`)}
      <div class="sums s3">
        ${sumCard('goal', 'piggy', 'Gespart', money0(saved), `in ${plural(gs.length, 'Ziel', 'Zielen')}`)}
        ${sumCard('', 'target', 'Offene Ziele', money0(target), `noch ${money0(Math.max(0, target - sum(open, savedOf)))} offen`)}
        ${sumCard('hero', 'coins', 'Sparrate / Monat', money0(m.save), m.inc ? `${pct(m.save, m.inc)} % deiner Einnahmen` : 'Summe aller Sparraten')}
      </div>
      ${open.length ? `<div class="goals">${open.map(goalCard).join('')}</div>` : `<div class="card">${empty('smile', 'Alle Ziele erreicht', 'Glückwunsch! Zeit für ein neues Ziel?')}</div>`}
      ${done.length ? `<div class="section-t" style="margin-top:24px">Erreicht</div><div class="goals">${done.map(goalCard).join('')}</div>` : ''}`;
  }

  // ---------------------------------------------------------------- Prognose
  function viewForecast() {
    const horizon = [12, 24, 36].includes(Number(planOf().horizon)) ? Number(planOf().horizon) : 12;
    const fc = forecast(horizon);
    const { rows } = fc;
    const last = rows[rows.length - 1];
    const low = rows.reduce((a, r) => (r.end < a.end ? r : a), rows[0]);
    const neg = rows.find((r) => r.end < 0);
    const chip = (v) => `<button class="chip ${horizon === v ? 'on' : ''}" data-act="horizon" data-k="${v}">${v} Monate</button>`;
    const age = fc.hasPlan ? daysBetween(fc.bDate, today()) : 0;
    const alerts = [];
    if (!fc.hasPlan) alerts.push(alertBox('', 'info', 'Die Prognose startet bei 0 €, weil noch kein Kontostand eingetragen ist. <a href="#" data-act="plan">Kontostand eintragen</a>'));
    else if (age > 14) alerts.push(alertBox('warn', 'clock', `Dein Kontostand ist vom ${fmtDate(fc.bDate)} (vor ${age} Tagen). <a href="#" data-act="plan">Jetzt aktualisieren</a> – dann wird die Prognose genauer.`));
    if (neg) alerts.push(alertBox('bad', 'alert', `Im <b>${esc(fmtYM(neg.ym))}</b> rutscht dein Konto voraussichtlich ins Minus (${money(neg.end)}). Tiefster Stand: ${money(low.end)} Ende ${esc(fmtYM(low.ym))}.`));
    else if (rows.length && fc.hasPlan) alerts.push(alertBox('ok', 'checkc', `Dein Konto bleibt im ganzen Zeitraum im Plus. Tiefster Stand: <b>${money(low.end)}</b> Ende ${esc(fmtYM(low.ym))}.`));
    const tot = (f) => sum(rows, f);
    const cur = curYM();
    const tbl = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Monat</th><th>Einnahmen</th><th>Fixkosten</th><th>Budgets</th><th>Sparen</th><th>Saldo</th><th>Kontostand Ende</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.ym === cur ? 'cur' : ''}"><td>${esc(fmtYM(r.ym))}${r.ym === fc.startYM && fc.hasPlan ? ` <small>ab ${fmtDate(fc.bDate)}</small>` : ''}</td>
        <td>${money(r.inc)}</td><td>${r.fix ? `−${money(r.fix)}` : money(0)}</td><td>${r.bud ? `−${money(r.bud)}` : money(0)}</td><td>${r.save ? `−${money(r.save)}` : money(0)}</td>
        <td class="${r.end - r.start < 0 ? 'neg' : ''}">${signed(r.end - r.start)}</td><td class="${r.end < 0 ? 'neg' : ''}"><b>${money(r.end)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Summe</td><td>${money(tot((r) => r.inc))}</td><td>−${money(tot((r) => r.fix))}</td><td>−${money(tot((r) => r.bud))}</td><td>−${money(tot((r) => r.save))}</td><td>${signed(last.end - (rows[0]?.start || 0))}</td><td>${money(last.end)}</td></tr></tfoot></table></div>`;
    const hasSav = goals().length > 0;
    return `${pageHead('Prognose', 'So entwickelt sich dein Kontostand mit deinen Fixposten, Budgets und Sparzielen.', `<div class="chips">${chip(12)}${chip(24)}${chip(36)}</div><button class="btn" data-act="csv-forecast">${icon('download')} CSV</button>`)}
      ${alerts.length ? `<div class="alerts">${alerts.join('')}</div>` : ''}
      <div class="sums">
        <button type="button" class="sum" data-act="plan" style="text-align:left;font:inherit;color:inherit;cursor:pointer">
          <div class="label"><span class="ic">${icon('bank')}</span>Kontostand ${icon('edit')}</div><div class="value">${money0(fc.balance)}</div>
          <div class="sub">${fc.hasPlan ? `Stand ${fmtDate(fc.bDate)} · ändern` : 'noch nicht eingetragen'}</div></button>
        ${sumCard(last.end < 0 ? 'out' : 'in', 'trend', `Ende ${esc(fmtYM(last.ym))}`, money0(last.end), `${signed(last.end - fc.balance)} gegenüber jetzt`)}
        ${sumCard(low.end < 0 ? 'out' : '', 'down', 'Tiefster Stand', money0(low.end), `Ende ${esc(fmtYM(low.ym))}`)}
        ${sumCard('hero', 'piggy', 'Ersparnisse dann', money0(last.savings), hasSav ? 'in deinen Sparzielen' : 'noch keine Sparziele')}
      </div>
      <section class="card"><div class="card-head"><h2>${icon('trend')} Kontostand Monatsende, ${esc(fmtYM(rows[0].ym))} bis ${esc(fmtYM(last.ym))}</h2></div>
        <div class="card-body">${chartLegend(rows, hasSav)}${chartBox('forecast', rows, { h: 320, savings: hasSav, label: `Kontostand-Prognose: Ende ${fmtYM(last.ym)} ${money0(last.end)}, tiefster Stand ${money0(low.end)}` })}
        <small class="muted" style="display:block;margin-top:8px">Annahme: Budgets werden voll ausgegeben, Sparraten wie geplant eingezahlt. Pfeiltasten ← → zeigen die Werte je Monat.</small></div></section>
      <section class="card mt"><div class="card-head"><h2>Monat für Monat</h2></div>${tbl}</section>`;
  }

  // ---------------------------------------------------------------- Konto
  function viewAccount() {
    let theme = 'system';
    try { theme = localStorage.getItem('no-theme') || 'system'; } catch { /* privat */ }
    return `${pageHead('Mein Konto', 'Dein Andrerer-Konto gilt für alle NEX-Apps. Deine Finanzplanung sieht nur du.', `<button class="btn" data-act="logout">${icon('logout')} Abmelden</button>`)}
      <div class="grid g2" style="max-width:960px">
        <div class="card"><div class="card-head"><h2>Profil</h2></div><div class="card-body">
          <form class="form" data-form="profile">${inp('name', 'Name', userName(), 'required maxlength="80"')}<div><button class="btn primary">Speichern</button></div></form></div></div>
        <div class="card"><div class="card-head"><h2>Darstellung</h2></div><div class="card-body">
          <div class="chips">${[['system', 'Wie System'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([k, l]) => `<button class="chip ${theme === k ? 'on' : ''}" data-act="theme" data-k="${k}">${l}</button>`).join('')}</div></div></div>
        <div class="card"><div class="card-head"><h2>E-Mail-Adresse</h2></div><div class="card-body">
          <form class="form" data-form="email">${inp('email', 'E-Mail', S.session.user.email, 'type="email" required')}<small class="muted">Du bekommst einen Bestätigungslink an die neue Adresse.</small><div><button class="btn">Ändern</button></div></form></div></div>
        <div class="card"><div class="card-head"><h2>Passwort</h2></div><div class="card-body">
          <form class="form" data-form="password">${inp('current', 'Aktuelles Passwort', '', 'type="password" autocomplete="current-password" required')}${inp('password', 'Neues Passwort', '', 'type="password" autocomplete="new-password" minlength="8" required', 'Mindestens 8 Zeichen.')}<div><button class="btn">Passwort ändern</button></div></form></div></div>
        <div class="card"><div class="card-head"><h2>Daten</h2></div><div class="card-body">
          <p class="muted">Als CSV-Datei (für Excel).</p>
          <div class="row wrap"><button class="btn" data-act="csv-items">${icon('download')} Fixposten</button><button class="btn" data-act="csv-expenses">${icon('download')} Ausgaben</button><button class="btn" data-act="csv-forecast">${icon('download')} Prognose</button></div></div></div>
        <div class="card"><div class="card-head"><h2>Sicherheit</h2></div><div class="card-body">
          <p class="muted">Meldet dich überall ab – in allen NEX-Apps.</p><button class="btn" data-act="logout-all">Auf allen Geräten abmelden</button></div></div>
      </div>`;
  }

  // =============================================================== Formulare (Modals)
  const amountOrThrow = (v, label = 'Betrag') => {
    const c = toCents(v);
    if (!Number.isFinite(c) || c <= 0) throw new Error(`Bitte gib einen gültigen ${label} an, z. B. 25 oder 12,50.`);
    if (c > MAX_CENTS) throw new Error(`Der ${label} ist zu hoch.`);
    return c;
  };
  const ymOrThrow = (v, label, required = false) => {
    const m = parseYM(v);
    if (m === null) throw new Error(`„${label}“ bitte als Monat angeben, z. B. 2027-03 oder 03/2027.`);
    if (required && !m) throw new Error(`Bitte „${label}“ angeben.`);
    return m;
  };

  function planForm() {
    const p = planOf();
    modal({
      title: 'Aktueller Kontostand',
      size: 'sm',
      body: `<div class="form">
        <p class="muted" style="margin:0">Wie viel ist gerade auf deinem Konto (Girokonto, ohne Sparziele)? Ein Minus mit „-“ davor eintragen.</p>
        ${moneyInp('balance', 'Kontostand', p.balanceDate ? (Number(p.balance) || 0) : 0, '', { negative: true })}
        ${inp('date', 'Stand vom', today(), 'type="date" required', 'Fixposten mit späterem Tag in diesem Monat werden noch abgezogen bzw. hinzugerechnet.')}
      </div>`,
      onOpen: (form) => { const a = form.elements.balance; setTimeout(() => { a.focus(); a.select(); }, 0); },
      onSubmit: async (form) => {
        const v = formData(form);
        const c = toCents(v.balance, { negative: true });
        if (!Number.isFinite(c) || Math.abs(c) > MAX_CENTS) throw new Error('Bitte gib einen gültigen Betrag an, z. B. 1.250,40 oder -300.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) throw new Error('Bitte ein gültiges Datum angeben.');
        if (v.date > today()) throw new Error('Das Datum darf nicht in der Zukunft liegen.');
        await save('settings', { ...p, id: 'plan', balance: c, balanceDate: v.date });
        toast('Kontostand gespeichert.');
      },
    });
  }

  function categoryList(kind) {
    const used = items().filter((i) => i.kind === kind).map((i) => i.category).filter(Boolean);
    const all = [...new Set([...used, ...DEFAULT_CATS[kind]])].sort((a, b) => a.localeCompare(b, 'de'));
    return all.map((c) => `<option value="${esc(c)}">`).join('');
  }

  function itemForm(existing = null, preset = {}) {
    const it = existing || {
      kind: preset.kind || '', name: preset.name || '', category: preset.category || '',
      every: preset.every ?? 1, start: preset.start || curYM(), end: '', day: '', note: '',
    };
    const e0 = everyOf(it);
    const radio = (v, l) => `<input type="radio" name="kind" id="k-${v}" value="${v}"${it.kind === v ? ' checked' : ''}><label for="k-${v}">${icon(KIND[v].ic)} ${l}</label>`;
    const ev = (v) => `<input type="radio" name="every" id="ev-${v}" value="${v}"${e0 === v ? ' checked' : ''}><label for="ev-${v}">${EVERY[v]}</label>`;
    modal({
      title: existing ? 'Posten bearbeiten' : e0 === 0 ? 'Neuer Einmal-Posten' : 'Neuer Fixposten',
      submit: existing ? 'Speichern' : 'Anlegen',
      extra: existing ? `<button type="button" class="btn ghost icon danger" data-m="delete" title="Löschen" aria-label="Löschen">${icon('trash')}</button>` : '',
      body: `<div class="form">
        <div class="dir" role="radiogroup" aria-label="Art">${radio('in', 'Einnahme')}${radio('out', 'Ausgabe')}</div>
        ${inp('name', 'Bezeichnung', it.name, `required maxlength="80" autocomplete="off" placeholder="z. B. Gehalt, Miete, Netflix"${it.kind && !it.name ? ' autofocus' : ''}`)}
        ${moneyInp('amount', 'Betrag je Zahlung', it.amount)}
        <div class="field"><span>Wie oft?</span><div class="pick" role="radiogroup" aria-label="Intervall">${EVERY_ORDER.map(ev).join('')}</div></div>
        <div class="cols">${monthInp('start', e0 === 0 ? 'Im Monat' : 'Erstmals im', it.start, 'required', '')}${inp('day', 'Tag im Monat', it.day, 'type="number" min="1" max="31" inputmode="numeric" placeholder="optional"', 'für die Prognose des laufenden Monats')}</div>
        <div class="calc" data-calc></div>
        <label class="field"><span>Kategorie</span><input name="category" value="${esc(it.category)}" list="no-cats" maxlength="60" autocomplete="off" placeholder="z. B. Wohnen, Versicherungen"><datalist id="no-cats">${categoryList(it.kind || 'out')}</datalist></label>
        <details class="more"${it.end || it.note ? ' open' : ''}><summary>${icon('down')} Ende &amp; Notiz</summary><div>
          <div data-end>${monthInp('end', 'Letztmals im', it.end, '', 'leer = läuft unbefristet (z. B. Kreditende, Vertragsende)')}</div>
          ${area('note', 'Notiz', it.note, 'maxlength="1000" rows="2" placeholder="z. B. Vertragsnummer, Kündigungsfrist"')}
        </div></details>
      </div>`,
      onOpen: (form, close) => {
        const calc = () => {
          const v = formData(form);
          const e = Number(v.every);
          $('[data-end]', form).hidden = e === 0;
          $('[name="start"]', form).closest('.field').querySelector('span').textContent = e === 0 ? 'Im Monat' : 'Erstmals im';
          const a = toCents(v.amount);
          const start = parseYM(v.start);
          const parts = [];
          if (Number.isFinite(a) && a > 0 && e > 0) parts.push(`≈ <b>${money(Math.round(a / e))}</b> pro Monat · <b>${money(Math.round((a * 12) / e))}</b> pro Jahr`);
          if (start) {
            const tmp = { every: e, start, end: parseYM(v.end) || '', day: v.day };
            const nd = nextDue(tmp);
            parts.push(nd ? `nächste Fälligkeit: <b>${esc(fmtYM(nd))}</b>` : 'liegt in der Vergangenheit');
          }
          const el = $('[data-calc]', form);
          el.innerHTML = parts.join(' · ');
          el.hidden = !parts.length;
        };
        form.addEventListener('input', calc);
        form.addEventListener('change', (e) => {
          if (e.target.name === 'kind') $('#no-cats', form).innerHTML = categoryList(e.target.value);
          calc();
        });
        calc();
        form.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-m="delete"]')) return;
          e.preventDefault();
          close();
          if (!(await confirmBox('Posten löschen?', `„${esc(existing.name)}“ (${money(existing.amount)}, ${esc(everyText(existing))}) wird gelöscht. Tipp: Wenn der Vertrag nur endet, trag stattdessen „Letztmals im“ ein – dann bleibt die Vergangenheit stimmig.`, { ok: 'Löschen', danger: true }))) { itemForm(existing); return; }
          try { await remove('items', existing.id); toast('Gelöscht.'); } catch (err) { fail(err); }
        });
      },
      onSubmit: async (form) => {
        const v = formData(form);
        if (!KIND[v.kind]) throw new Error('Bitte wähle oben: Einnahme oder Ausgabe.');
        const amount = amountOrThrow(v.amount);
        const every = Number(v.every);
        if (!(every in EVERY)) throw new Error('Bitte wähle, wie oft.');
        const start = ymOrThrow(v.start, every === 0 ? 'Im Monat' : 'Erstmals im', true);
        const end = every === 0 ? '' : ymOrThrow(v.end, 'Letztmals im');
        if (end && end < start) throw new Error('„Letztmals im“ liegt vor dem ersten Monat.');
        let day = '';
        if (v.day) {
          day = Number(v.day);
          if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error('Der Tag muss zwischen 1 und 31 liegen.');
        }
        const data = { ...(existing || {}), kind: v.kind, name: v.name.replace(/\s+/g, ' '), amount, every, start, end, day, category: v.category.replace(/\s+/g, ' '), note: v.note || '' };
        await save('items', data);
        toast(existing ? 'Gespeichert.' : `Angelegt: ${data.name} ${money(amount)} ${every === 0 ? `im ${fmtYM(start)}` : EVERY[every]}.`);
      },
    });
  }

  function budgetForm(existing = null, preset = {}) {
    const b = existing || { name: preset.name || '', amount: 0, note: '' };
    const avg = existing ? avgSpent(existing.id, 3) : 0;
    modal({
      title: existing ? 'Budget bearbeiten' : 'Neues Budget',
      size: 'sm',
      submit: existing ? 'Speichern' : 'Anlegen',
      extra: existing ? `<button type="button" class="btn ghost icon danger" data-m="delete" title="Löschen" aria-label="Löschen">${icon('trash')}</button>` : '',
      body: `<div class="form">
        ${inp('name', 'Kategorie', b.name, 'required maxlength="60" autocomplete="off" placeholder="z. B. Lebensmittel, Freizeit"')}
        ${moneyInp('amount', 'Budget pro Monat', b.amount, avg ? `Ø der letzten 3 Monate: ${money(avg)}` : 'Wie viel willst du dafür pro Monat höchstens ausgeben?')}
        ${inp('note', 'Notiz', b.note, 'maxlength="200" placeholder="optional"')}
      </div>`,
      onOpen: (form, close) => {
        if (b.name && !existing) setTimeout(() => form.elements.amount.focus(), 0);
        form.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-m="delete"]')) return;
          e.preventDefault();
          close();
          const n = expenses().filter((x) => x.budget === existing.id).length;
          if (!(await confirmBox('Budget löschen?', `Das Budget „${esc(existing.name)}“ wird gelöscht.${n ? ` Die ${plural(n, 'erfasste Ausgabe bleibt', 'erfassten Ausgaben bleiben')} erhalten und ${n === 1 ? 'erscheint' : 'erscheinen'} als „Ohne Budget“.` : ''}`, { ok: 'Löschen', danger: true }))) { budgetForm(existing); return; }
          try { await remove('budgets', existing.id); toast('Budget gelöscht.'); } catch (err) { fail(err); }
        });
      },
      onSubmit: async (form) => {
        const v = formData(form);
        const amount = amountOrThrow(v.amount);
        const name = v.name.replace(/\s+/g, ' ');
        if (budgets().some((x) => x.id !== existing?.id && lc(x.name) === lc(name))) throw new Error(`Ein Budget „${name}“ gibt es schon.`);
        await save('budgets', { ...(existing || {}), name, amount, note: v.note || '' });
        toast(existing ? 'Gespeichert.' : `Budget „${name}“ angelegt: ${money(amount)} pro Monat.`);
      },
    });
  }

  // Durchschnitt der letzten n abgeschlossenen Monate (nur Monate mit Ausgaben zählen nicht extra – echte Monatsmittel)
  function avgSpent(budgetId, n) {
    const cur = curYM();
    const first = expenses().filter((e) => e.budget === budgetId).reduce((m, e) => (ymOf(e.date) < m ? ymOf(e.date) : m), cur);
    const months = Math.min(n, ymDiff(first, cur));
    if (months <= 0) return 0;
    let t = 0;
    for (let i = 1; i <= months; i++) t += spentIn(budgetId, ymAdd(cur, -i));
    return Math.round(t / months);
  }

  function expenseForm(existing = null, preset = {}) {
    const bs = budgets();
    if (!bs.length && !existing) {
      modal({
        title: 'Zuerst ein Budget anlegen', size: 'sm', submit: 'Budget anlegen',
        body: '<p>Ausgaben werden einem Budget zugeordnet (z. B. Lebensmittel), damit du siehst, wie viel davon noch übrig ist.</p>',
        onSubmit: () => { setTimeout(() => budgetForm(), 0); },
      });
      return;
    }
    const ym0 = preset.ym && preset.ym !== curYM() ? preset.ym : '';
    const e = existing || { budget: preset.budget || '', date: ym0 ? `${ym0}-01` : today(), amount: 0, note: '' };
    const ymE = ymOf(e.date);
    const pick = bs.map((b) => {
      const rest = b.amount - spentIn(b.id, ymE) + (existing && existing.budget === b.id ? existing.amount : 0);
      return `<input type="radio" name="budget" id="b-${esc(b.id)}" value="${esc(b.id)}"${e.budget === b.id ? ' checked' : ''}><label for="b-${esc(b.id)}">${esc(b.name)} <small class="${rest < 0 ? 'c-bad' : ''}">${money0(rest)}</small></label>`;
    }).join('');
    modal({
      title: existing ? 'Ausgabe bearbeiten' : 'Ausgabe erfassen',
      submit: existing ? 'Speichern' : 'Erfassen',
      extra: existing ? `<button type="button" class="btn ghost icon danger" data-m="delete" title="Löschen" aria-label="Löschen">${icon('trash')}</button>` : '',
      body: `<div class="form">
        ${moneyInp('amount', 'Betrag', e.amount)}
        <div class="field"><span>Budget <small>(Rest im ${esc(fmtMonth(ymE))})</small></span><div class="pick" role="radiogroup" aria-label="Budget">${pick}</div>
          ${existing && !get('budgets', existing.budget) ? '<small>Das bisherige Budget wurde gelöscht – bitte ein neues wählen.</small>' : ''}</div>
        <div class="cols">${inp('date', 'Datum', e.date, 'type="date" required')}${inp('note', 'Wofür?', e.note, 'maxlength="120" placeholder="optional, z. B. Billa, Kino"')}</div>
      </div>`,
      onOpen: (form, close) => {
        setTimeout(() => { const a = form.elements.amount; a.focus(); a.select(); }, 0);
        form.addEventListener('click', async (ev) => {
          if (!ev.target.closest('[data-m="delete"]')) return;
          ev.preventDefault();
          close();
          if (!(await confirmBox('Ausgabe löschen?', `Die Ausgabe über <b>${money(existing.amount)}</b> vom ${fmtDate(existing.date)} wird gelöscht.`, { ok: 'Löschen', danger: true }))) { expenseForm(existing); return; }
          try { await remove('expenses', existing.id); toast('Gelöscht.'); } catch (err) { fail(err); }
        });
      },
      onSubmit: async (form) => {
        const v = formData(form);
        const amount = amountOrThrow(v.amount);
        if (!get('budgets', v.budget)) throw new Error('Bitte wähle ein Budget.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) throw new Error('Bitte ein gültiges Datum angeben.');
        const data = { ...(existing || {}), budget: v.budget, amount, date: v.date, note: v.note || '' };
        await save('expenses', data);
        const b = get('budgets', v.budget);
        const rest = b.amount - spentIn(b.id, ymOf(v.date));
        toast(existing ? 'Gespeichert.' : rest >= 0 ? `Erfasst – ${b.name}: noch ${money(rest)} übrig.` : `Erfasst – ${b.name} ist um ${money(-rest)} überzogen.`, rest >= 0 || existing ? 'ok' : 'bad');
      },
    });
  }

  function budgetDetail(id, ym) {
    const b = get('budgets', id);
    if (!b) return;
    const exp = expIn(ym, id).sort((x, y) => y.date.localeCompare(x.date));
    const sp = sum(exp, (e) => e.amount);
    const avg = avgSpent(id, 3);
    const hist = [5, 4, 3, 2, 1, 0].map((i) => ymAdd(ym, -i)).map((m) => ({ m, v: spentIn(id, m) }));
    const maxH = Math.max(b.amount, ...hist.map((h) => h.v)) || 1;
    modal({
      title: b.name,
      submit: '', cancel: 'Schließen',
      extra: `<button type="button" class="btn ghost icon" data-m="edit" title="Bearbeiten" aria-label="Bearbeiten">${icon('edit')}</button>`,
      body: `<div class="detail-top"><div class="grow"><small class="muted">${esc(fmtYM(ym))}</small><div class="big">${money(sp)} <small class="muted" style="font-size:15px;font-weight:500">von ${money(b.amount)}</small></div></div></div>
        ${meter(sp, b.amount, budgetState(sp, b.amount))}
        <dl class="kv" style="margin-top:14px">
          <dt>${sp <= b.amount ? 'Noch übrig' : 'Überzogen'}</dt><dd><b class="${sp > b.amount ? 'c-bad' : ''}">${money(Math.abs(b.amount - sp))}</b></dd>
          ${avg ? `<dt>Ø 3 Monate</dt><dd>${money(avg)} ${avg > b.amount ? '<span class="badge warn">über Budget</span>' : '<span class="badge ok">im Rahmen</span>'}</dd>` : ''}
          ${b.note ? `<dt>Notiz</dt><dd>${esc(b.note)}</dd>` : ''}
        </dl>
        <div class="section-t">Letzte 6 Monate</div>
        <div style="display:grid;gap:6px">${hist.map((h) => `<div class="row" style="gap:10px;font-size:12.5px"><span style="width:58px" class="muted">${esc(fmtYMs(h.m))}</span>
          <span class="grow" title="${esc(`${fmtYM(h.m)}: ${money(h.v)}`)}">${meter(h.v, maxH, h.v > b.amount ? 'bad' : '')}</span><span class="amt" style="width:86px;text-align:right;font-weight:600">${money0(h.v)}</span></div>`).join('')}</div>
        <div class="section-t">Ausgaben im ${esc(fmtMonth(ym))}</div>
        ${exp.length ? `<ul class="pays">${exp.map((e) => `<li><span class="grow">${fmtDate(e.date)}${e.note ? ` · ${esc(e.note)}` : ''}</span><span class="amt">${money(e.amount)}</span>
          <button type="button" class="btn ghost icon sm" data-m="exp" data-eid="${esc(e.id)}" title="Bearbeiten">${icon('edit')}</button></li>`).join('')}
          <li class="total"><span class="grow">Summe</span><span class="amt">${money(sp)}</span><span style="width:30px"></span></li></ul>` : '<p class="muted">Noch nichts erfasst.</p>'}
        <div class="row" style="margin-top:16px"><button type="button" class="btn primary" data-m="add">${icon('minus')} Ausgabe erfassen</button></div>`,
      onOpen: (form, close) => {
        form.addEventListener('click', (e) => {
          const t = e.target.closest('[data-m]');
          if (!t) return;
          e.preventDefault();
          close();
          if (t.dataset.m === 'edit') budgetForm(b);
          if (t.dataset.m === 'add') expenseForm(null, { budget: id, ym });
          if (t.dataset.m === 'exp') { const x = get('expenses', t.dataset.eid); if (x) expenseForm(x); }
        });
      },
    });
  }

  function goalForm(existing = null, preset = {}) {
    const g = existing || { name: preset.name || '', target: Number(preset.target) || 0, due: '', rate: 0, note: '' };
    modal({
      title: existing ? 'Sparziel bearbeiten' : 'Neues Sparziel',
      submit: existing ? 'Speichern' : 'Anlegen',
      extra: existing ? `<button type="button" class="btn ghost icon danger" data-m="delete" title="Löschen" aria-label="Löschen">${icon('trash')}</button>` : '',
      body: `<div class="form">
        ${inp('name', 'Wofür sparst du?', g.name, 'required maxlength="60" autocomplete="off" placeholder="z. B. Notgroschen, Urlaub, Auto"')}
        ${moneyInp('target', 'Zielbetrag', g.target, preset.target ? 'Vorschlag: drei Monate Fixkosten und Budgets.' : '')}
        <div class="cols">${monthInp('due', 'Bis wann?', g.due, '', 'optional')}${moneyInp('rate', 'Sparrate pro Monat', g.rate, 'leer = automatisch aus dem Datum', { required: false, small: true })}</div>
        ${existing ? '' : moneyInp('saved', 'Schon gespart', 0, 'optional – wird als erste Einzahlung eingetragen', { required: false, small: true })}
        <div class="calc" data-calc></div>
        ${inp('note', 'Notiz', g.note, 'maxlength="200" placeholder="optional, z. B. welches Sparkonto"')}
      </div>`,
      onOpen: (form, close) => {
        const calc = () => {
          const v = formData(form);
          const target = toCents(v.target);
          const due = parseYM(v.due);
          const rate = toCents(v.rate);
          const saved = existing ? savedOf(existing) : (toCents(v.saved) || 0);
          const tmp = { target: Number.isFinite(target) ? target : 0, due: due || '', rate: Number.isFinite(rate) ? rate : 0, deposits: existing ? existing.deposits : (saved ? [{ date: today(), amount: saved, start: true }] : []) };
          const parts = [];
          if (tmp.target > 0) {
            const need = neededRate(tmp);
            if (due && need) parts.push(`Nötig: <b>${money(need)}</b> pro Monat bis ${esc(fmtYM(due))}`);
            const reach = reachYM(tmp);
            if (reach === 'done') parts.push('Ziel schon erreicht');
            else if (reach) parts.push(`erreicht im <b>${esc(fmtYM(reach))}</b>`);
            else if (!due) parts.push('Gib ein Datum oder eine Sparrate an.');
          }
          const el = $('[data-calc]', form);
          el.innerHTML = parts.join(' · ');
          el.hidden = !parts.length;
        };
        form.addEventListener('input', calc);
        calc();
        form.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-m="delete"]')) return;
          e.preventDefault();
          close();
          if (!(await confirmBox('Sparziel löschen?', `„${esc(existing.name)}“ mit ${money(savedOf(existing))} Erspartem und allen Einzahlungen wird gelöscht. Das Geld selbst bleibt natürlich, wo es ist.`, { ok: 'Löschen', danger: true }))) { goalForm(existing); return; }
          try { await remove('goals', existing.id); toast('Sparziel gelöscht.'); } catch (err) { fail(err); }
        });
      },
      onSubmit: async (form) => {
        const v = formData(form);
        const target = amountOrThrow(v.target, 'Zielbetrag');
        const due = ymOrThrow(v.due, 'Bis wann?');
        let rate = 0;
        if (v.rate) {
          rate = toCents(v.rate);
          if (!Number.isFinite(rate) || rate < 0 || rate > MAX_CENTS) throw new Error('Bitte gib eine gültige Sparrate an oder lass das Feld leer.');
        }
        const deposits = existing ? existing.deposits || [] : [];
        if (!existing && v.saved) {
          const s = toCents(v.saved);
          if (!Number.isFinite(s) || s < 0 || s > MAX_CENTS) throw new Error('„Schon gespart“ ist ungültig.');
          if (s) deposits.push({ id: uid(), date: today(), amount: s, note: 'Startbetrag', start: true });
        }
        await save('goals', { ...(existing || {}), name: v.name.replace(/\s+/g, ' '), target, due, rate, note: v.note || '', deposits });
        toast(existing ? 'Gespeichert.' : `Sparziel „${v.name}“ angelegt.`);
      },
    });
  }

  function depositForm(g, sign = 1, amount0 = 0) {
    const sv = savedOf(g);
    modal({
      title: sign > 0 ? `Einzahlen: ${g.name}` : `Entnehmen: ${g.name}`,
      size: 'sm',
      submit: sign > 0 ? 'Einzahlen' : 'Entnehmen',
      body: `<div class="form"><p class="muted" style="margin:0">Gespart: <b>${money(sv)}</b> von ${money(g.target)}</p>
        ${moneyInp('amount', 'Betrag', amount0 || (sign > 0 ? Math.max(0, rateOf(g) - depIn(g, curYM())) : 0))}
        <div class="cols">${inp('date', 'Datum', today(), 'type="date" required')}${inp('note', 'Notiz', '', 'maxlength="120" placeholder="optional"')}</div></div>`,
      onOpen: (form) => { setTimeout(() => { const a = form.elements.amount; a.focus(); a.select(); }, 0); },
      onSubmit: async (form) => {
        const v = formData(form);
        const amount = amountOrThrow(v.amount);
        const cur = get('goals', g.id) || g;
        if (sign < 0 && amount > savedOf(cur)) throw new Error(`Du kannst höchstens ${money(savedOf(cur))} entnehmen.`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) throw new Error('Bitte ein gültiges Datum angeben.');
        const next = { ...cur, deposits: [...(cur.deposits || []), { id: uid(), date: v.date, amount: sign * amount, note: v.note || '' }] };
        await save('goals', next);
        toast(goalDone(next) && !goalDone(cur) ? `Ziel „${cur.name}“ erreicht! 🎉` : `${sign > 0 ? 'Eingezahlt' : 'Entnommen'}: ${money(amount)}.`);
      },
    });
  }

  function goalDetail(id) {
    const g = get('goals', id);
    if (!g) return;
    const deps = [...(g.deposits || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    modal({
      title: g.name,
      submit: '', cancel: 'Schließen',
      extra: `<button type="button" class="btn ghost icon" data-m="edit" title="Bearbeiten" aria-label="Bearbeiten">${icon('edit')}</button>`,
      body: `<div class="detail-top"><span class="avatar goal" style="width:46px;height:46px">${icon('target')}</span><div class="grow"><div class="big">${money(savedOf(g))}</div><small class="muted">von ${money(g.target)} · ${pct(savedOf(g), g.target)} %</small></div></div>
        ${meter(savedOf(g), g.target, goalDone(g) ? 'done' : 'goal')}
        <dl class="kv" style="margin-top:14px">
          <dt>Zieldatum</dt><dd>${isYM(g.due) ? esc(fmtYM(g.due)) : '–'}</dd>
          <dt>Sparrate</dt><dd>${Number(g.rate) ? `${money(g.rate)} / Monat (fest)` : rateOf(g) ? `${money(rateOf(g))} / Monat (automatisch)` : '–'}</dd>
          ${g.note ? `<dt>Notiz</dt><dd>${esc(g.note)}</dd>` : ''}
        </dl>
        <div class="section-t">Einzahlungen &amp; Entnahmen</div>
        ${deps.length ? `<ul class="pays">${deps.map((d) => `<li><span class="grow">${fmtDate(d.date)}${d.note ? ` · <span class="muted">${esc(d.note)}</span>` : ''}</span>
          <span class="amt ${d.amount < 0 ? 'c-out' : ''}">${signed(d.amount)}</span>
          <button type="button" class="btn ghost icon sm danger" data-m="del" data-did="${esc(d.id)}" title="Löschen">${icon('x')}</button></li>`).join('')}</ul>` : '<p class="muted">Noch keine Einzahlungen.</p>'}
        <div class="row wrap" style="margin-top:16px"><button type="button" class="btn primary" data-m="in">${icon('plus')} Einzahlen</button><button type="button" class="btn" data-m="out">${icon('minus')} Entnehmen</button></div>`,
      onOpen: (form, close) => {
        form.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-m]');
          if (!t) return;
          e.preventDefault();
          const cur = get('goals', id);
          if (!cur) { close(); return; }
          close();
          try {
            if (t.dataset.m === 'edit') goalForm(cur);
            if (t.dataset.m === 'in') depositForm(cur, 1);
            if (t.dataset.m === 'out') depositForm(cur, -1);
            if (t.dataset.m === 'del') {
              const d = (cur.deposits || []).find((x) => x.id === t.dataset.did);
              if (!d) return;
              if (!(await confirmBox('Buchung löschen?', `${d.amount < 0 ? 'Entnahme' : 'Einzahlung'} über <b>${money(Math.abs(d.amount))}</b> vom ${fmtDate(d.date)} löschen?`, { ok: 'Löschen', danger: true }))) { goalDetail(id); return; }
              const now = get('goals', id) || cur;
              const rest = (now.deposits || []).filter((x) => x.id !== d.id);
              if (sum(rest, (x) => x.amount) < 0) throw new Error('Dann wäre mehr entnommen als eingezahlt – lösche zuerst die Entnahme.');
              await save('goals', { ...now, deposits: rest });
              toast('Gelöscht.');
              goalDetail(id);
            }
          } catch (err) { fail(err); }
        });
      },
    });
  }

  // =============================================================== CSV
  function downloadCsv(rows, name) {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const blob = new Blob([`﻿${rows.map((r) => r.map(q).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexorg-${name}-${today()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const eur = (c) => ((Number(c) || 0) / 100).toFixed(2).replace('.', ',');
  const CSV = {
    items: () => downloadCsv([['Art', 'Bezeichnung', 'Kategorie', 'Betrag', 'Intervall', 'Erstmals', 'Letztmals', 'Tag', 'Ø pro Monat', 'Notiz'],
      ...items().sort(byText((i) => `${i.kind}${i.category}${i.name}`)).map((i) => [KIND[i.kind]?.l, i.name, i.category, eur(i.amount), EVERY[everyOf(i)], i.start, i.end, i.day, eur(perMonth(i)), i.note])], 'fixposten'),
    expenses: () => downloadCsv([['Datum', 'Budget', 'Betrag', 'Wofür'],
      ...expenses().sort((a, b) => a.date.localeCompare(b.date)).map((e) => [fmtDate(e.date), get('budgets', e.budget)?.name || 'Ohne Budget', eur(e.amount), e.note])], 'ausgaben'),
    forecast: () => {
      const h = [12, 24, 36].includes(Number(planOf().horizon)) ? Number(planOf().horizon) : 12;
      downloadCsv([['Monat', 'Kontostand Anfang', 'Einnahmen', 'Fixkosten', 'Budgets', 'Sparen', 'Kontostand Ende', 'Ersparnisse'],
        ...forecast(h).rows.map((r) => [r.ym, eur(r.start), eur(r.inc), eur(r.fix), eur(r.bud), eur(r.save), eur(r.end), eur(r.savings)])], 'prognose');
    },
  };

  // =============================================================== Aktionen
  const fabAction = () => {
    const r = route().name;
    if (r === 'fix') return itemForm();
    if (r === 'goals') return goalForm();
    if (r === 'forecast') return planForm();
    if (r === 'budget' || budgets().length) return expenseForm(null, { ym: route().id });
    return itemForm();
  };
  const ACT = {
    'auth-tab': (d) => { UI.authTab = d.tab; UI.authMsg = null; render(); },
    logout: async () => { await sb.auth.signOut(); location.hash = ''; },
    'logout-all': async () => { if (await confirmBox('Überall abmelden?', 'Du wirst auf allen Geräten abgemeldet – in allen NEX-Apps.', { ok: 'Abmelden' })) await sb.auth.signOut({ scope: 'global' }); },
    retry: () => { S.schemaMissing = false; S.loaded = false; render(); afterLogin(); },
    theme: (d) => { try { localStorage.setItem('no-theme', d.k); } catch { /* privat */ } applyTheme(); render(); },
    fab: fabAction,
    plan: () => planForm(),
    'new-item': (d) => itemForm(null, { kind: d.kind || '', every: d.every !== undefined ? Number(d.every) : 1 }),
    'suggest-item': (d) => {
      const s = SUGGEST_ITEMS[Number(d.i)];
      const y = curYM().slice(0, 4);
      itemForm(null, { ...s, start: s.month ? `${y}-${s.month}` : curYM() });
    },
    'edit-item': (d) => { const it = get('items', d.id); if (it) itemForm(it); },
    'fix-kind': (d) => { UI.f.fixKind = d.k; render(); },
    'new-budget': (d) => budgetForm(null, { name: d.name || '' }),
    'open-budget': (d) => budgetDetail(d.id, d.ym || curYM()),
    'new-expense': (d) => expenseForm(null, { ym: d.ym }),
    'edit-expense': (d) => { const e = get('expenses', d.id); if (e) expenseForm(e); },
    'new-goal': (d) => goalForm(null, { name: d.name || '', target: d.target || 0 }),
    'open-goal': (d) => goalDetail(d.id),
    deposit: (d) => { const g = get('goals', d.id); if (g) depositForm(g, Number(d.sign) || 1); },
    'deposit-rate': async (d) => {
      const g = get('goals', d.id);
      if (!g) return;
      const amount = rateOf(g) - depIn(g, curYM());
      if (amount <= 0) return;
      const next = { ...g, deposits: [...(g.deposits || []), { id: uid(), date: today(), amount, note: 'Monatsrate' }] };
      await save('goals', next);
      toast(goalDone(next) ? `Ziel „${g.name}“ erreicht! 🎉` : `Eingezahlt: ${money(amount)}.`);
    },
    horizon: async (d) => { await save('settings', { ...planOf(), id: 'plan', horizon: Number(d.k) }); },
    'csv-items': () => CSV.items(),
    'csv-expenses': () => CSV.expenses(),
    'csv-forecast': () => CSV.forecast(),
  };

  const FORMS = {
    async login(v) {
      const { error } = await sb.auth.signInWithPassword({ email: v.email, password: v.password });
      if (error) throw new Error(authError(error.message));
    },
    async register(v) {
      if (String(v.password).length < 8) throw new Error('Das Passwort braucht mindestens 8 Zeichen.');
      const { data, error } = await sb.auth.signUp({ email: v.email, password: v.password, options: { data: { name: v.name }, emailRedirectTo: appBase() } });
      if (error) throw new Error(authError(error.message));
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error(authError('already registered'));
      if (!data.session) { UI.authTab = 'login'; UI.authMsg = { type: '', text: `Fast geschafft! Wir haben dir einen Bestätigungslink an ${v.email} geschickt.` }; render(); }
    },
    async forgot(v) {
      const { error } = await sb.auth.resetPasswordForEmail(v.email, { redirectTo: appBase() });
      if (error) throw new Error(authError(error.message));
      UI.authMsg = { type: '', text: 'Falls ein Konto existiert, ist der Link unterwegs. Bitte prüfe dein Postfach.' };
      render();
    },
    async recovery(v) {
      const { error } = await sb.auth.updateUser({ password: v.password });
      if (error) throw new Error(authError(error.message));
      S.recovery = false;
      toast('Passwort gespeichert.');
      render();
    },
    async profile(v) {
      const name = String(v.name || '').trim().slice(0, 80);
      if (!name) throw new Error('Name darf nicht leer sein.');
      const { data, error } = await sb.auth.updateUser({ data: { name } });
      if (error) throw new Error(authError(error.message));
      if (data?.user) S.session = { ...S.session, user: data.user };
      render();
      toast('Profil gespeichert.');
    },
    async email(v) {
      const { error } = await sb.auth.updateUser({ email: v.email }, { emailRedirectTo: appBase() });
      if (error) throw new Error(authError(error.message));
      toast('Bitte bestätige die Änderung über den Link in deinem Postfach.');
    },
    async password(v, form) {
      const { error: e1 } = await sb.auth.signInWithPassword({ email: S.session.user.email, password: v.current });
      if (e1) throw new Error('Das aktuelle Passwort stimmt nicht.');
      const { error } = await sb.auth.updateUser({ password: v.password });
      if (error) throw new Error(authError(error.message));
      form.reset();
      toast('Passwort geändert.');
    },
  };

  // =============================================================== Ereignisse
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && !b.closest('.modal-bg')) {
      e.preventDefault();
      if (b.tagName === 'BUTTON') { b.disabled = true; setTimeout(() => { b.disabled = false; }, 400); }
      Promise.resolve().then(() => ACT[b.dataset.act]?.(b.dataset, b)).catch(fail);
    }
  });
  const debouncedRender = debounce(render, 120);
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.filter;
    if (!k) return;
    UI.f[k] = e.target.value;
    debouncedRender();
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-form]');
    if (!f || f.closest('.modal-bg')) return;
    e.preventDefault();
    const btn = $('button:not([type="button"])', f);
    if (btn) btn.disabled = true;
    try { await FORMS[f.dataset.form]?.(formData(f), f); } catch (err) {
      if (!S.session && ['login', 'register', 'forgot'].includes(f.dataset.form)) { UI.authMsg = { type: 'bad', text: err.message }; render(); } else fail(err);
    } finally { if (btn && document.contains(btn)) btn.disabled = false; }
  });
  document.addEventListener('keydown', (e) => {
    // „n“ = neu erfassen (nicht beim Tippen)
    if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && S.loaded && S.session && !$('#modal-root').children.length
      && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) { e.preventDefault(); fabAction(); }
  });
  window.addEventListener('hashchange', () => { UI.f.q = ''; render(); window.scrollTo(0, 0); });
  window.addEventListener('resize', debounce(drawCharts, 150));
  window.addEventListener('online', () => { S.online = true; renderConn(); if (S.loaded) loadAll().then(scheduleRender).catch(() => {}); });
  window.addEventListener('offline', () => { S.online = false; renderConn(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.loaded) loadAll().then(scheduleRender).catch(() => {});
  });

  // =============================================================== Start
  function applyTheme() {
    let t = null;
    try { t = localStorage.getItem('no-theme'); } catch { /* privat */ }
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
  }

  function resetData() {
    unsubscribe();
    S.loaded = false;
    S.db = Object.fromEntries(COLS.map((c) => [c, new Map()]));
  }

  async function afterLogin() {
    try {
      await loadAll();
      subscribe();
    } catch (e) {
      if (!S.schemaMissing) { fail(e); S.loaded = true; }
    }
    render();
  }

  applyTheme();
  if (sb) {
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') S.recovery = true;
      const prev = S.session?.user?.id;
      S.session = session;
      S.authReady = true;
      if (!session) { resetData(); UI.authMsg = null; render(); return; }
      if (prev !== session.user.id) {
        resetData();
        render();
        setTimeout(afterLogin, 0); // nicht innerhalb des Auth-Callbacks auf Supabase warten
        return;
      }
      render();
    });
  } else {
    render();
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
