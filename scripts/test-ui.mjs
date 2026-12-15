import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const script = await fs.readFile(new URL('../assets/app.js', import.meta.url), 'utf8');
const index = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
const base = {
  target: '2026-11-17', asOf: '2026-11-11', generatedAt: new Date().toISOString(), confidence: 'low', basis: 'singapore', singaporeThrough: '2026-11-10',
  fuels: { gasoline: { value: -3, low: -5, high: -1, direction: 'decrease', daysOfData: 2 } },
  market: { fx: { pct: 0 }, mogas: { pct: -1 } },
  history: [{ date: '2026-11-10', provisional: true, source: 'News <unsafe>', items: [{ link: 'https://www.philstar.com/fuel' }], fuels: { gasoline: { forecast: -4, actual: -4.7 }, diesel: { forecast: null, actual: -6.4 }, kerosene: { forecast: null, actual: -6.9 } } }],
  liveTrack: { weeks: 0, pending: ['2026-11-17'], stages: [] },
};
async function render(data) {
  const elements = {};
  const document = { querySelector: (id) => elements[id] ??= { innerHTML: '', textContent: '', hidden: false } };
  vm.runInNewContext(script, { document, fetch: async () => ({ ok: true, json: async () => data }), Date, console });
  await new Promise((resolve) => setImmediate(resolve));
  assert.doesNotMatch(elements['#sub'].textContent, /could not be loaded/);
  return elements;
}
let elements = await render({
  ...base, benchmark: { checks: [
    { date: '2026-11-03', source: 'https://doe.gov.ph/report.pdf', status: 'matched', tolerance: 0.15, fuels: { gasoline: { doe: 2.8, opinet: 2.8, difference: 0 } } },
  ] },
});
assert.match(elements['#history'].innerHTML, /provisional/i);
assert.doesNotMatch(elements['#history'].innerHTML, /<sup/);
assert.match(elements['#history'].innerHTML, /title="Forecast was ₱0\.70 higher/);
assert.match(elements['#history'].innerHTML, /https:\/\/www.philstar.com\/fuel/);
assert.doesNotMatch(elements['#history'].innerHTML, /<unsafe>/);
assert.match(elements['#benchmark'].innerHTML, /2\.80/);
assert.match(elements['#benchmark'].innerHTML, /USD\/barrel/);
assert.match(elements['#benchmark'].innerHTML, /https:\/\/doe.gov.ph\/report.pdf/);
assert.doesNotMatch(elements['#board'].innerHTML, /3 of 4/);
assert.doesNotMatch(elements['#live'].innerHTML, /Every row above/);
elements = await render({
  ...base,
  history: [{
    date: '2026-12-01',
    pending: true,
    source: 'Pending official actual',
    fuels: {
      gasoline: { forecast: 2.99, actual: null, source: 'Pending official actual' },
      diesel: { forecast: 1.91, actual: null, source: 'Pending official actual' },
      kerosene: { forecast: 1.46, actual: null, source: 'Pending official actual' },
    },
  }],
});
assert.match(elements['#history'].innerHTML, /December 1/);
assert.match(elements['#history'].innerHTML, /Pending official actual/);
assert.match(elements['#history'].innerHTML, />—<\/span>/);
elements = await render({
  ...base,
  history: [{
    date: '2026-12-01',
    pending: false,
    provisional: true,
    source: 'Corroborated public range',
    fuels: {
      gasoline: { forecast: 2.99, actual: -3.01, source: 'Corroborated public range', provisional: true },
      diesel: { forecast: 1.91, actual: null, source: 'Pending official actual' },
      kerosene: { forecast: 1.46, actual: null, source: 'Pending official actual' },
    },
  }],
});
assert.match(elements['#history'].innerHTML, /−3\.01/);
assert.doesNotMatch(elements['#history'].innerHTML, /−3\.90–−2\.40|rollback Provisional range|Provisional estimate|badge/);
assert.doesNotMatch(elements['#history'].innerHTML, /<sup/);
elements = await render({
  ...base,
  sourceHealth: {
    fx: [
      { name: 'Frankfurter', role: 'main', status: 'unavailable' },
      { name: 'BSP', role: 'fallback', status: 'ok' },
    ],
    news: [
      { name: 'Google News', role: 'main', status: 'unavailable' },
      { name: 'GMA Network', role: 'fallback', status: 'ok' },
    ],
  },
});
assert.match(elements['#sourceHealth'].innerHTML, /Frankfurter/);
assert.match(elements['#sourceHealth'].innerHTML, /BSP/);
elements = await render({ ...base, benchmark: { checks: [{ date: '2026-10-27', source: 'javascript:alert(1)', status: 'report-window-mismatch', fuels: {} }] } });
assert.doesNotMatch(elements['#banner'].innerHTML, /benchmark/i);
assert.match(elements['#benchmark'].innerHTML, /trading dates/i);
assert.doesNotMatch(elements['#benchmark'].innerHTML, /href="javascript/);
elements = await render(base);
assert.match(elements['#benchmark'].innerHTML, /not available|not yet/i);
for (const host of ['opinet.co.kr', 'doe.gov.ph', 'frankfurter.dev', 'finance.yahoo.com', 'news.google.com']) assert.ok(index.includes(host), `source link: ${host}`);
assert.match(index, /assets\/app\.js\?v=\d+/);
elements = await render({
  ...base, liveTrack: { weeks: 1, pending: [], stages: [{ key: '2', metrics: {
    gasoline: { n: 1, mae: 0.5, bias: -0.5, directionCorrect: 1, covered: 1, intervalN: 1 },
    diesel: { n: 0, mae: null, bias: null, directionCorrect: 0, covered: 0, intervalN: 0 },
    kerosene: { n: 0, mae: null, bias: null, directionCorrect: 0, covered: 0, intervalN: 0 },
  } }] },
});
assert.match(elements['#live'].innerHTML, /n=1/);
assert.match(elements['#live'].innerHTML, /Bias/);
assert.match(elements['#live'].innerHTML, /Coverage/);
elements = await render({
  ...base,
  latestActuals: { date: '2026-11-17', missing: ['diesel', 'kerosene'], complete: false },
});
assert.match(elements['#actualsStatus'].innerHTML, /November 17/);
assert.match(elements['#actualsStatus'].innerHTML, /Diesel.*Kerosene/);
elements = await render({
  ...base,
  latestActuals: { date: '2026-11-17', missing: [], complete: true },
});
assert.doesNotMatch(elements['#actualsStatus'].innerHTML, /still pending/i);
elements = await render({
  ...base,
  latestActuals: { date: '2026-12-08', missing: [], ranged: [], estimated: ['gasoline', 'diesel', 'kerosene'], complete: false },
});
assert.match(elements['#actualsStatus'].innerHTML, /Provisional estimate/);
assert.match(elements['#actualsStatus'].innerHTML, /excluded from confirmed accuracy/);
elements = await render({
  ...base,
  newsStatus: { target: '2026-11-17', status: 'pending', estimate: null, items: [] },
});
assert.match(elements['#sources'].innerHTML, /pending/i);
elements = await render({
  ...base,
  newsStatus: { target: '2026-11-17', status: 'stale', staleTarget: '2026-11-10', estimate: { gasoline: -4.5 }, items: [{ title: 'Older estimate', source: 'GMA Network', published: '2026-11-07T04:14:00Z', link: 'https://www.gmanetwork.com/fuel' }] },
});
assert.match(elements['#sources'].innerHTML, /stale/i);
assert.match(elements['#sources'].innerHTML, /Older estimate/);
elements = await render({
  ...base,
  newsStatus: { target: '2026-11-17', status: 'unavailable', estimate: null, items: [], error: 'News headlines could not be read' },
});
assert.match(elements['#sources'].innerHTML, /unavailable/i);
elements = await render({
  ...base,
  newsStatus: { target: '2026-11-17', status: 'current', estimate: { gasoline: -4.5 }, items: [{ title: 'Current estimate', source: 'Philstar.com', published: '2026-11-12T04:14:00Z', link: 'https://www.philstar.com/fuel' }] },
  news: { updatedAt: '2026-11-12T05:00:00Z', items: [{ title: 'Current estimate', source: 'Philstar.com', published: '2026-11-12T04:14:00Z', link: 'https://www.philstar.com/fuel' }] },
});
assert.match(elements['#sources'].innerHTML, /Headlines that agree/);
assert.match(elements['#sources'].innerHTML, /Current estimate/);
console.log('Reader presentation tests passed');
