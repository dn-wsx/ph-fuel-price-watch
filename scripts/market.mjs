// Market data: Yahoo Finance futures (unofficial endpoint) and USD/PHP from Frankfurter (ECB rates).
import { barDate, addDays, isWeekend } from './model.mjs';
import { readUrl } from './http.mjs';

const NY = 'America/New_York';
const SETTLE_MINUTES = 14 * 60 + 35; // NYMEX settles at 14:30 ET; give Yahoo five minutes
const getJson = async (url, signal) => (await readUrl(url, { format: 'json', signal, headers: { 'User-Agent': 'Mozilla/5.0 ph-fuel-price-watch' } })).body;

function clock(ms, tz = NY) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}

// The most recent weekday whose NYMEX settlement has already happened.
export function latestSettleDate(now = Date.now()) {
  const { date, minutes } = clock(now);
  let d = !isWeekend(date) && minutes >= SETTLE_MINUTES ? date : addDays(date, -1);
  while (isWeekend(d)) d = addDays(d, -1);
  return d;
}

// Daily closes by trade date. Skips bars with no close and anything not settled yet: during the New York evening
// session Yahoo stamps a live quote with the next trade date and leaves the finished day's close empty.
export function settledBars(result, now = Date.now()) {
  const tz = result.meta.exchangeTimezoneName || NY, close = result.indicators.quote[0].close, cutoff = latestSettleDate(now), out = {};
  result.timestamp.forEach((t, i) => {
    const d = barDate(t, tz);
    if (close[i] != null && d && d <= cutoff) out[d] = +close[i].toFixed(4);
  });
  return out;
}

// Price at the 14:30 ET settlement from five-minute bars (the bar starting 14:25 ends at the settlement).
export function intradayClose(result, date) {
  const tz = result.meta.exchangeTimezoneName || NY, close = result.indicators.quote[0].close;
  let best = null;
  result.timestamp.forEach((t, i) => {
    const c = clock(t * 1000, tz);
    if (c.date === date && c.minutes <= 14 * 60 + 25 && close[i] != null) best = +close[i].toFixed(4);
  });
  return best;
}

const chart = async (symbol, range, interval, signal) => (await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, signal)).chart.result[0];

export async function yahoo(symbol, now = Date.now(), signal) { // daily closes, USD per gallon (barrel for Brent)
  const bars = settledBars(await chart(symbol, '6mo', '1d', signal), now), want = latestSettleDate(now);
  if (!bars[want] && Object.keys(bars).sort().at(-1) < want) { // the finished day has no close yet: use the 14:30 ET price
    try { const px = intradayClose(await chart(symbol, '5d', '5m', signal), want); if (px) bars[want] = px; }
    catch (e) { console.warn(`${symbol}: intraday settlement unavailable (${e.message}); keeping daily bars.`); }
  }
  return bars;
}

export const BSP_USDPHP_URL = 'https://www.bsp.gov.ph/statistics/external/day99_data.aspx';
export const YAHOO_USDPHP_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/PHP=X?range=6mo&interval=1d';
export const OPEN_ER_USDPHP_URL = 'https://open.er-api.com/v6/latest/USD';

export function parseBspUsdPhp(html) {
  if (typeof html !== 'string') throw new Error('BSP USD/PHP response is not text');
  const tableText = html
    .replace(/<tr[^>]*>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<t(?:d|h)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[^\S\r\n]+/g, ' ');
  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const lines = tableText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let months = null, out = {};
  for (const line of lines) {
    const headers = [...line.matchAll(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{2})\b/gi)];
    if (headers.length >= 1) {
      months = headers.map((match) => ({
        month: monthNames.indexOf(match[1].toLowerCase()) + 1,
        year: 2000 + Number(match[2]),
      }));
      continue;
    }
    if (!months) continue;
    const cells = line.split(/\s+/);
    const day = Number(cells[0]);
    if (!Number.isInteger(day) || day < 1 || day > 31) continue;
    for (let i = 0; i < months.length; i++) {
      const value = Number(cells[i + 1]?.replace(/,/g, ''));
      if (!Number.isFinite(value) || value <= 50 || value >= 200) continue;
      const date = `${months[i].year}-${String(months[i].month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date) out[date] = value;
    }
  }
  if (!Object.keys(out).length) throw new Error('BSP USD/PHP table has no usable observations');
  return out;
}

export function parseOpenErUsdPhp(json, now = Date.now()) {
  const php = Number(json?.rates?.PHP);
  if (!Number.isFinite(php) || php <= 50 || php >= 200) throw new Error('ExchangeRate-API has no usable USD/PHP');
  const unix = Number(json.time_last_update_unix);
  const date = Number.isFinite(unix)
    ? new Date(unix * 1000 + 8 * 3600e3).toISOString().slice(0, 10)
    : new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
  return { [date]: php };
}

async function readJson(url, signal, fetchImpl) {
  return (await readUrl(url, {
    fetchImpl, signal, format: 'json', timeoutMs: 25_000, attempts: 1,
    headers: { 'User-Agent': 'Mozilla/5.0 ph-fuel-price-watch' },
  })).body;
}

export async function usdphpDetailed(start, signal, fetchImpl = fetch) {
  const statuses = [];
  const providers = [
    {
      name: 'Frankfurter', role: 'main',
      load: async () => {
        const json = await readJson(`https://api.frankfurter.dev/v1/${start}..?base=USD&symbols=PHP`, signal, fetchImpl);
        const series = Object.fromEntries(Object.entries(json.rates ?? {}).map(([date, values]) => [date, Number(values.PHP)]).filter(([, value]) => Number.isFinite(value) && value > 50 && value < 200));
        if (!Object.keys(series).length) throw new Error('No usable Frankfurter USD/PHP observations');
        return series;
      },
    },
    {
      name: 'BSP', role: 'fallback',
      load: async () => {
        const html = (await readUrl(BSP_USDPHP_URL, {
          fetchImpl, signal, format: 'text', timeoutMs: 25_000, attempts: 1, maxBytes: 1_500_000,
          headers: { 'User-Agent': 'Mozilla/5.0 ph-fuel-price-watch' },
        })).body;
        return Object.fromEntries(Object.entries(parseBspUsdPhp(html)).filter(([date]) => date >= start));
      },
    },
    {
      name: 'Yahoo PHP/X', role: 'fallback',
      load: async () => {
        const json = await readJson(YAHOO_USDPHP_URL, signal, fetchImpl);
        const result = json.chart?.result?.[0];
        const closes = result?.indicators?.quote?.[0]?.close ?? [];
        const out = {};
        (result?.timestamp ?? []).forEach((timestamp, index) => {
          const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
          const value = Number(closes[index]);
          if (date >= start && Number.isFinite(value) && value > 50 && value < 200) out[date] = value;
        });
        if (!Object.keys(out).length) throw new Error('No usable Yahoo PHP/X observations');
        return out;
      },
    },
    {
      name: 'ExchangeRate-API', role: 'fallback',
      load: async () => {
        const json = await readJson(OPEN_ER_USDPHP_URL, signal, fetchImpl);
        return parseOpenErUsdPhp(json);
      },
    },
  ];

  for (const provider of providers) {
    try {
      const series = await provider.load();
      statuses.push({ name: provider.name, role: provider.role, status: 'ok' });
      return { series, source: provider.name, statuses };
    } catch (error) {
      statuses.push({ name: provider.name, role: provider.role, status: 'unavailable', error: error.message });
    }
  }
  statuses.push({ name: 'Cached USD/PHP', role: 'cache', status: 'cache' });
  return { series: {}, source: 'Cached USD/PHP', statuses };
}

export async function usdphp(start, signal, fetchImpl = fetch) { // compatibility wrapper
  return (await usdphpDetailed(start, signal, fetchImpl)).series;
}

// ---- Singapore (Platts) product prices from Korea's Opinet (KNOC): daily USD/bbl, a day behind ----
// Opinet's "international oil price > petroleum products" page lists the Singapore price of each product, back to 2008,
// collected the day after (Tuesday to Saturday). The weekly adjustment is the change in these prices' Mon-Fri average, and
// the model uses the reported values without changing them to fit external forecasts.
export const OPINET_URL = 'https://www.opinet.co.kr/glopopdSelect.do';
// Table columns: 95RON, 92RON, kerosene, diesel 0.001%S, diesel 0.05%S, fuel oil, naphtha.
const OPINET_COLUMNS = { MOPS92: 2, MOPSK: 3, MOPSD: 4 };

export function parseOpinet(html) {
  const usd = html.match(/<tbody id="tbody2"[^>]*>([\s\S]*?)<\/tbody>/)?.[1]; // tbody1 is the same table in won per liter
  if (!usd) throw new Error('Opinet price table not found');
  const out = Object.fromEntries(Object.keys(OPINET_COLUMNS).map((k) => [k, {}]));
  for (const [, row] of usd.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const cells = [...row.matchAll(/<td[^>]*>\s*([^<]*?)\s*<\/td>/g)].map((c) => c[1].trim());
    const d = cells[0]?.match(/(\d\d)년(\d\d)월(\d\d)일/);
    if (!d) continue;
    for (const [key, i] of Object.entries(OPINET_COLUMNS)) {
      const v = Number(cells[i]);
      if (Number.isFinite(v) && v > 0) out[key][`20${d[1]}-${d[2]}-${d[3]}`] = v; // "-" = Singapore market closed
    }
  }
  if (Object.values(out).some((s) => !Object.keys(s).length)) throw new Error('Opinet price table has no usable product prices');
  return out;
}

export async function opinet(from, to, signal) {
  const ymd = (d) => d.replaceAll('-', '');
  const body = new URLSearchParams({ TERM: 'D', HOLIDAY_YN: 'N', STA_Y: from.slice(0, 4), STA_M: from.slice(5, 7), STA_D: from.slice(8, 10), END_Y: to.slice(0, 4), END_M: to.slice(5, 7), END_D: to.slice(8, 10), STDDATE: ymd(from), ENDDATE: ymd(to), SEL_DIV: 'div_dar' });
  ['B001', 'B007', 'C001', 'D009', 'D008', 'E001', 'F001'].forEach((code, i) => { body.set(`OILSRTCD${i + 1}`, code); body.append('OILSRTCD', code); });
  const response = await readUrl(OPINET_URL, { signal, method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Mozilla/5.0 ph-fuel-price-watch', referer: OPINET_URL }, body });
  return parseOpinet(response.body);
}
