import { FUELS } from './model.mjs';

const PRIORITY = { news: 1, notice: 2, official: 3, manual: 4 };

export function sourceFor(entry = {}, fuel) {
  if (entry.ranges?.[fuel]) return {
    kind: entry.fuelSources?.[fuel]?.kind ?? 'news',
    source: entry.fuelSources?.[fuel]?.source ?? entry.source ?? 'Provisional public range',
    ...(entry.fuelSources?.[fuel]?.sourceUrl && { sourceUrl: entry.fuelSources[fuel].sourceUrl }),
    ...(entry.fuelSources?.[fuel]?.items && { items: entry.fuelSources[fuel].items }),
    provisional: true,
    range: entry.ranges[fuel],
  };
  if (entry.fuelSources?.[fuel]) return entry.fuelSources[fuel];
  const { source = 'Manual entry', sourceUrl, items, provisional = false } = entry;
  const kind = /Oil Monitor/.test(source) ? 'official' : provisional ? /Prior Notice/.test(source) ? 'notice' : 'news' : 'manual';
  return { kind, source, ...(sourceUrl && { sourceUrl }), ...(items && { items }), provisional };
}

export const confirmed = (entry, fuel) => Number.isFinite(entry?.[fuel]) && !sourceFor(entry, fuel).provisional;

const validRange = (value) => Array.isArray(value) && value.length === 2
  && value.every((v) => Number.isFinite(v))
  && value[1] >= value[0];
const validRangeObject = (value) => value && Number.isFinite(value.low)
  && Number.isFinite(value.high) && value.high >= value.low;

export function estimateFromRange(range, forecast) {
  if (!validRangeObject(range)) return null;
  if (!Number.isFinite(forecast)) return (range.low + range.high) / 2;
  return Math.min(range.high, Math.max(range.low, forecast));
}

export function applyRangeEstimates(actuals, forecastLog) {
  for (const [date, entry] of Object.entries(actuals)) {
    for (const fuel of FUELS) {
      if (Number.isFinite(entry[fuel]) || !validRangeObject(entry.ranges?.[fuel])) continue;
      const estimate = estimateFromRange(entry.ranges[fuel], forecastLog[date]?.[fuel]?.value);
      if (Number.isFinite(estimate)) entry[fuel] = estimate;
    }
  }
  return actuals;
}

export function mergeActual(existing = {}, values, provenance) {
  const entry = { ...existing, fuelSources: { ...existing.fuelSources }, ranges: { ...existing.ranges } };
  for (const fuel of FUELS) {
    if (validRangeObject(existing.ranges?.[fuel]) && !entry.fuelSources[fuel]) entry.fuelSources[fuel] = sourceFor(existing, fuel);
    if (Number.isFinite(existing[fuel]) && !entry.fuelSources[fuel]) entry.fuelSources[fuel] = sourceFor(existing, fuel);
    if (validRange(values[fuel])) {
      if (Number.isFinite(existing[fuel]) && PRIORITY[sourceFor(existing, fuel).kind] >= PRIORITY[provenance.kind]) continue;
      const low = Math.min(...values[fuel]), high = Math.max(...values[fuel]);
      entry.ranges[fuel] = { low, high };
      delete entry[fuel];
      entry.fuelSources[fuel] = { ...provenance, range: { low, high }, provisional: true };
      continue;
    }
    if (!Number.isFinite(values[fuel])) continue;
    if (Number.isFinite(existing[fuel]) && PRIORITY[sourceFor(existing, fuel).kind] > PRIORITY[provenance.kind]) continue;
    entry[fuel] = values[fuel];
    delete entry.ranges[fuel];
    entry.fuelSources[fuel] = { ...provenance };
  }
  if (!Object.keys(entry.ranges).length) delete entry.ranges;
  const sources = FUELS.filter((f) => Number.isFinite(entry[f]) || validRangeObject(entry.ranges?.[f])).map((f) => entry.fuelSources[f]).filter(Boolean);
  const same = sources.length && sources.every((s) => s.kind === sources[0]?.kind && s.sourceUrl === sources[0]?.sourceUrl);
  entry.source = same ? sources[0].source : sources.length ? 'Mixed sources (see each fuel)' : existing.source ?? 'No source';
  delete entry.sourceUrl;
  delete entry.items;
  delete entry.provisional;
  if (same && sources[0].sourceUrl) entry.sourceUrl = sources[0].sourceUrl;
  if (same && sources[0].items) entry.items = sources[0].items;
  if (sources.some((s) => s.provisional)) entry.provisional = true;
  return entry;
}
