// The year: the realm's cycle of reproduction drawn as flows. People work; the field grows and is reaped or lost to
// the frost; the harvest is shared out among those who hold it; stores feed the people and seed the field again.
// Every band is sized by what moved in the period chosen. A valve sits on each flow a law or an office acts on.

import { almanac, total, type Flows, type FlowWeek } from '../readers/flows.ts';
import type { State } from '../sim/types.ts';

export type Period = 'year' | 'season' | 'last';
export const PERIODS: [Period, string][] = [['year', 'Past year'], ['season', 'This season'], ['last', 'Last season']];
const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn'];
/** The week of the year in the realm's own reckoning, where a season is thirteen weeks and winter begins four weeks before the year turns. */
const seasonIndex = (t: number): number => Math.floor((((t % 52) + 52 + 4) % 52) / 13);
const seasonStart = (t: number): number => t - ((((t % 52) + 52 + 4) % 52) % 13);

export function periodWeeks(F: Flows, now: number, p: Period): { weeks: FlowWeek[]; label: string } {
  if (p === 'year') return { weeks: F.span(now - 52, now), label: 'the past year' };
  const start = seasonStart(now - 1 < 0 ? 0 : now - 1);
  if (p === 'season') return { weeks: F.span(start, now), label: `this ${SEASONS[seasonIndex(start)]!.toLowerCase()} so far` };
  const prev = seasonStart(start - 1);
  return { weeks: F.span(prev, start), label: `last ${SEASONS[seasonIndex(prev)]!.toLowerCase()}` };
}

const n = (x: number): string => (Math.round(x) || 0).toLocaleString('en-GB');

/** What each valve is called on the drawing, and what flow it sits on. */
export const VALVES: Record<string, { name: string; on: string }> = {
  boon: { name: 'Lord’s boon-work cap', on: 'The days tenants give to their lord’s fields instead of their own.' },
  rest: { name: 'Rest for worn ground', on: 'Sowing: whether worn ground is sown again.' },
  waters: { name: 'Stint of the waters', on: 'The days spent netting, and the fish they bring in.' },
  woods: { name: 'Stint of the woods', on: 'The days spent felling.' },
  herds: { name: 'Stint of the herds', on: 'The days spent culling the herds, and the meat they bring in.' },
  tithe: { name: 'Parish tithe', on: 'The share of each reaping that goes to the parish.' },
  credit: { name: 'Terms of credit', on: 'Grain lent and repaid between houses.' },
  relief: { name: 'Relief in dearth', on: 'Grain taken from well-stocked houses or estates and sent to the hungry, and debts held off.' },
  rates: { name: 'Schedule of assized rates', on: 'What every good is worth in days of work when it changes hands.' },
};

/** The season clock: the year as a ring of weeks, coloured from the almanac, with a hand at this week. */
function clock(s: State, size = 76): string {
  const { grows, frost } = almanac(s), w = ((s.t % 52) + 52) % 52, r = size / 2 - 4, c = size / 2;
  const ticks = grows.map((g, i) => {
    const a = (i / 52) * Math.PI * 2 - Math.PI / 2, a2 = ((i + 0.8) / 52) * Math.PI * 2 - Math.PI / 2;
    const col = frost[i] ? 'var(--blue)' : g ? 'var(--green)' : 'var(--rule)';
    return `<path d="M${c + r * Math.cos(a)} ${c + r * Math.sin(a)} A${r} ${r} 0 0 1 ${c + r * Math.cos(a2)} ${c + r * Math.sin(a2)}" stroke="${col}" stroke-width="6" fill="none"/>`;
  }).join('');
  const ah = (w / 52) * Math.PI * 2 - Math.PI / 2;
  return `<svg class="clock" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="The year: week ${w + 1}. Corn grows in the green weeks; frost usually comes in the blue.">${ticks}
    <line x1="${c}" y1="${c}" x2="${c + (r - 8) * Math.cos(ah)}" y2="${c + (r - 8) * Math.sin(ah)}" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/><circle cx="${c}" cy="${c}" r="2.5" fill="var(--ink)"/></svg>`;
}

/** The race between the reapers and the frost, in plain words, when there is corn standing. */
function race(s: State, F: Flows): string {
  const last = F.weeks.at(-1);
  if (!last || last.standing < 50) return '';
  const { frost } = almanac(s), w = ((s.t % 52) + 52) % 52;
  let toFrost = 0;
  while (toFrost < 52 && !frost[(w + toFrost) % 52]) toFrost++;
  const recent = F.weeks.slice(-4), pace = recent.reduce((a, x) => a + (x.f['reaped'] ?? 0), 0) / Math.max(1, recent.length);
  if (toFrost === 0) return `<p class="race bad">The frosts have come. Of the ${n(last.standing)} of corn still standing, the cold takes a share every week until it is reaped.</p>`;
  const growing = almanac(s).grows[w]!;
  if (toFrost > 8 && growing) return `<p class="race">${n(last.standing)} of corn stands in the fields, still growing. The frosts usually come in about ${toFrost} weeks; whatever is not reaped by then is lost to the cold.</p>`;
  if (toFrost > 20) return '';
  const inBy = Math.min(last.standing, pace * toFrost);
  const lost = last.standing - inBy;
  return `<p class="race${lost > last.standing * 0.25 ? ' bad' : ''}">${n(last.standing)} of corn stands in the fields. The frosts usually come in about ${toFrost} week${toFrost === 1 ? '' : 's'}. ${pace < 1 ? 'Nobody is reaping yet.' : `At the last month’s pace of reaping (${n(pace)} a week), about ${n(inBy)} will be in by then${lost > 1 ? ` and ${n(lost)} left to the cold` : ''}.`}</p>`;
}

const valveBtn = (key: string, open: string, label = ''): string => `<button class="valve${open === key ? ' on' : ''}" data-valve="${key}" aria-label="${VALVES[key]!.name}"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="var(--panel)" stroke="currentColor" stroke-width="1.5"/><path d="M5 10h10M10 3v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>${label ? `<span>${label}</span>` : ''}</button>`;

/** The work of the period: the days of all the realm's houses, divided by kind of work. */
function labour(weeks: FlowWeek[], open: string): string {
  const T = total(weeks), d = T.days, g = T.greatDays;
  const sum = (o: Record<string, number>, ids: string[]): number => ids.reduce((a, id) => a + (o[id] ?? 0), 0);
  const rows: { key: string; name: string; q: number; col: string; valve?: string; note?: string }[] = [
    { key: 'field', name: 'Own fields', q: sum(d, ['sowing', 'reaping']), col: 'var(--green)', valve: 'rest', note: `sowing ${n(d['sowing'] ?? 0)} · reaping ${n(d['reaping'] ?? 0)}` },
    { key: 'great', name: 'Lords’ and church work', q: Object.values(g).reduce((a, x) => a + x, 0), col: '#6e4a6b', valve: 'boon', note: `${n(T.boon)} of it boon-work called from tenants` },
    { key: 'waters', name: 'Netting', q: sum(d, ['netting']), col: 'var(--blue)', valve: 'waters' },
    { key: 'woods', name: 'Felling', q: sum(d, ['felling']), col: '#7d8f5a', valve: 'woods' },
    { key: 'herds', name: 'Herds', q: sum(d, ['culling']), col: '#b5643c', valve: 'herds' },
    { key: 'crafts', name: 'Crafts and building', q: sum(d, ['digging', 'panning', 'forging', 'wrighting', 'weaving', 'salting', 'smoking', 'brewing', 'raising']), col: 'var(--amber)' },
    { key: 'rest', name: 'Rest', q: sum(d, ['resting']), col: 'var(--rule)' },
  ];
  const all = rows.reduce((a, r) => a + r.q, 0);
  if (all < 1) return '';
  return `<section class="yr-work"><div class="yr-h"><span class="label">Work</span><span>${n(all)} days</span></div>
    <div class="workbar" role="img" aria-label="Days of work by kind">${rows.filter(r => r.q > 0).map(r => `<i style="flex:${r.q};background:${r.col}" title="${r.name}"></i>`).join('')}</div>
    <ul class="workkey">${rows.map(r => `<li><i style="background:${r.col}"></i><span class="wk-name">${r.name}${r.note && r.q > 0 ? `<small>${r.note}</small>` : ''}</span><span class="wk-q">${n(r.q)}<small>${Math.round((100 * r.q) / all)}%</small></span>${r.valve ? valveBtn(r.valve, open) : '<span class="valve-gap"></span>'}</li>`).join('')}</ul></section>`;
}

/** The cycle of grain and food, drawn as bands. */
function cycle(weeks: FlowWeek[], open: string): string {
  const T = total(weeks).f, last = weeks.at(-1)!;
  const g = (k: string): number => T[k] ?? 0;
  const grew = g('grew'), lostField = g('frost') + g('blight') + g('field flood'), reaped = g('reaped'), sown = g('sown');
  const eaten = g('eaten grain') + g('eaten other'), spoiled = g('spoiled grain') + g('spoiled other') + g('vermin') + g('store flood');
  const brewed = g('brewed'), caught = g('fish') + g('meat');
  const lordsGet = g('reaped by lords') + g('rent'), churchGet = g('reaped by priests') + g('tithe'), crownGet = g('reaped by bailiffs') + g('crown');
  const commonsKeep = Math.max(0, reaped - lordsGet - churchGet - crownGet);
  const big = Math.max(grew, lostField, reaped, eaten, caught, sown, 1), k = 30 / big;
  const W = (q: number): number => (q <= 0 ? 0 : Math.max(1.5, q * k));
  const cx = 118, H = 440, wa = W(grew), wr = W(reaped), we = W(eaten), ws = W(sown);
  const band = (d: string, w: number, col: string, extra = ''): string => (w > 0 ? `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" ${extra}/>` : '');
  const text = (x: number, y: number, t: string, cls = '', anchor = 'start'): string => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}" dominant-baseline="central">${t}</text>`;
  const parts: string[] = [];
  const valves: string[] = [];
  const at = (key: string, x: number, y: number): void => { valves.push(`<span class="vpin" style="left:${(x / 360) * 100}%;top:${(y / H) * 100}%">${valveBtn(key, open)}</span>`); };

  // The sun, the soil and the seed: what grew in the field.
  parts.push(band(`M${cx} 0 V40`, wa, '#97C459'));
  parts.push(text(cx + wa / 2 + 8, 16, `grew ${n(grew)}`, 'yr-t'));
  // The field.
  parts.push(`<rect x="${cx - 62}" y="40" width="124" height="44" rx="3" class="yr-node field"/>`);
  const before = Math.max(0, last.standing - grew - sown + reaped + lostField);
  parts.push(text(cx, 55, 'Standing corn', 'yr-n', 'middle'), text(cx, 71, `${n(before)} → ${n(last.standing)}`, 'yr-q', 'middle'));
  // Lost in the field: whatever still stood when the cold came.
  parts.push(band(`M${cx + 62} 62 H246`, W(lostField), 'var(--red)'));
  parts.push(text(252, 56, 'lost to frost', 'yr-t bad'), text(252, 71, n(lostField), 'yr-q bad'), text(252, 87, 'not reaped in time', 'yr-s'));
  // Reaped: down to the sharing.
  parts.push(band(`M${cx} 84 V150`, wr, '#639922'));
  parts.push(text(cx - wr / 2 - 8, 117, 'reaped', 'yr-t', 'end'), text(cx - wr / 2 - 8, 132, n(reaped), 'yr-q', 'end'));
  // The sharing: the reaped corn as strands, by who ends up with it.
  const strands: [string, number, string, string, string?][] = [
    ['Kept', commonsKeep, '#639922', ''],
    ['Lords', lordsGet, '#6e4a6b', 'boon'],
    ['Church', churchGet, '#b07d2b', 'tithe'],
    ['Crown', crownGet, '#3d5f7a', ''],
  ];
  let x0 = cx - wr / 2;
  strands.forEach(([label, q, col, v], i) => {
    const w = reaped > 0 ? (q / reaped) * wr : 0, mid = x0 + w / 2, y = 160 + i * 26;
    if (w > 0) parts.push(band(`M${mid} 150 V226`, w, col));
    parts.push(`<rect x="196" y="${y - 5}" width="10" height="10" fill="${col}"/>`, text(212, y, label, 'yr-s'), text(326, y, n(q), 'yr-s yr-num', 'end'));
    if (v) at(v, 346, y);
    x0 += w;
  });
  // The stores, with fish and meat coming in from the waters and the herds.
  parts.push(`<rect x="${cx - 62}" y="226" width="124" height="44" rx="3" class="yr-node store"/>`);
  const food = last.food, weekly = weeks.slice(-4).reduce((a, x) => a + (x.f['eaten grain'] ?? 0) + (x.f['eaten other'] ?? 0), 0) / Math.max(1, Math.min(4, weeks.length));
  parts.push(text(cx, 241, 'Food in store', 'yr-n', 'middle'), text(cx, 257, `${n(food)} · ${weekly > 0 ? Math.round(food / weekly) : '–'} weeks`, 'yr-q', 'middle'));
  parts.push(band(`M352 300 C300 300 ${cx + 100} 248 ${cx + 62} 248`, W(caught), 'var(--blue)'));
  parts.push(text(352, 316, `fish and meat in ${n(caught)}`, 'yr-s', 'end'));
  // Out of the stores: eaten, spoiled, brewed; and seed back to the field.
  parts.push(band(`M${cx} 270 V420`, we, '#888780'));
  parts.push(text(cx - we / 2 - 8, 380, 'eaten', 'yr-t', 'end'), text(cx - we / 2 - 8, 395, n(eaten), 'yr-q', 'end'));
  parts.push(text(cx, 434, `feeds ${n(last.souls)} souls, who work again`, 'yr-s', 'middle'));
  parts.push(band(`M${cx + 30} 270 C${cx + 30} 330 230 345 246 345`, W(spoiled), 'var(--red)'));
  parts.push(text(252, 340, 'spoiled and lost', 'yr-s bad'), text(252, 355, n(spoiled), 'yr-q bad'));
  parts.push(band(`M${cx + 40} 270 C${cx + 40} 370 230 382 246 382`, W(brewed), '#888780'));
  parts.push(text(252, 382, `brewed ${n(brewed)}`, 'yr-s'));
  // Seed: back up the left side to the field.
  parts.push(band(`M${cx - 40} 270 C${cx - 40} 300 14 300 14 260 V90 C14 62 30 62 ${cx - 62} 62`, ws, 'var(--amber)'));
  parts.push(text(14 + ws / 2 + 6, 176, 'seed', 'yr-t'), text(14 + ws / 2 + 6, 191, n(sown), 'yr-q'));
  at('rest', 14 + ws / 2 + 18, 214);
  return `<div class="yr-cycle"><svg viewBox="0 0 360 ${H}" role="img" aria-label="The cycle of grain and food over the period">${parts.join('')}</svg>${valves.join('')}</div>`;
}

/** What changed hands between houses: debts, trade, gifts and seizures, and what the Chancery moved. */
function hands(weeks: FlowWeek[], open: string): string {
  const T = total(weeks).f, g = (k: string): number => T[k] ?? 0;
  const row = (name: string, q: number, v?: string): string => `<li><span class="wk-name">${name}</span><span class="wk-q">${n(q)}</span>${v ? valveBtn(v, open) : '<span class="valve-gap"></span>'}</li>`;
  return `<section class="yr-hands"><div class="yr-h"><span class="label">Grain between houses</span></div><ul class="workkey">
    ${row('Repaid on debts', g('repaid'), 'credit')}${row('Traded', g('traded'), 'rates')}${row('Given', g('given'))}${row('Taken by force', g('taken'))}
    ${row('Moved to hungry houses by the Chancery', g('court to commons'), 'relief')}</ul></section>`;
}

export function yearView(s: State, F: Flows, p: Period, open: string): string {
  const { weeks, label } = periodWeeks(F, s.t, p);
  const head = `<section class="yr-top">${clock(s)}<div class="yr-intro"><div class="yr-when">${SEASONS[seasonIndex(s.t)]} · week ${((s.t % 52) + 52) % 52 + 1}</div>
    <p class="small soft">Corn grows in the green weeks; frost usually comes in the blue. Figures are for ${label}${weeks.length ? `, ${weeks.length} week${weeks.length === 1 ? '' : 's'}` : ''}.</p></div></section>`;
  if (!weeks.length) return `<div class="year">${head}<p class="soft small yr-empty">The ledger opens when the first week has passed.</p></div>`;
  return `<div class="year">${head}${race(s, F)}${labour(weeks, open)}${cycle(weeks, open)}${hands(weeks, open)}</div>`;
}
