// The year: the realm's cycle of reproduction drawn as flows. People work; the field grows and is reaped or lost to
// the frost; the harvest is shared out among those who hold it; stores feed the people and seed the field again.
// Every band is sized by what moved in the period chosen, and every part of the drawing opens a note on what it is,
// what moves it, and the laws and offices that act on it.

import { almanac, total, FOOD, CORN, type Flows, type FlowWeek } from '../readers/flows.ts';
import { KINDS, P, STOCKS } from '../sim/tables.ts';
import { placeName } from '../readers/names.ts';
import type { State } from '../sim/types.ts';

export type Period = 'year' | 'season' | 'last';
export const PERIODS: [Period, string][] = [['year', 'Past year'], ['season', 'This season'], ['last', 'Last season']];
const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn'];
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
const pct = (a: number, b: number): string => (b > 0 ? `${Math.round((100 * a) / b)}%` : '–');

/** The controls a note may carry, rendered by the screen that owns them. */
export interface Controls {
  law(key: string): string;
  boon(): string;
  weight(): string;
  rates(): string;
  office(slot: 'eyre' | 'stay' | 'purveyance', what: string): string;
  powers(kind: 'lord' | 'priest' | 'body'): string;
}

/** The season clock: the year as a ring of weeks, coloured from the almanac, with a hand at this week. */
function clock(s: State, size = 76): string {
  const { grows, frost } = almanac(s), w = ((s.t % 52) + 52) % 52, r = size / 2 - 4, c = size / 2;
  const ticks = grows.map((g, i) => {
    const a = (i / 52) * Math.PI * 2 - Math.PI / 2, a2 = ((i + 0.8) / 52) * Math.PI * 2 - Math.PI / 2;
    const col = frost[i] ? 'var(--blue)' : g ? 'var(--green)' : 'var(--rule)';
    return `<path d="M${c + r * Math.cos(a)} ${c + r * Math.sin(a)} A${r} ${r} 0 0 1 ${c + r * Math.cos(a2)} ${c + r * Math.sin(a2)}" stroke="${col}" stroke-width="6" fill="none"/>`;
  }).join('');
  const ah = (w / 52) * Math.PI * 2 - Math.PI / 2;
  return `<button class="clockbtn" data-pop="clock" aria-label="The year's clock: week ${w + 1}"><svg class="clock" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${ticks}
    <line x1="${c}" y1="${c}" x2="${c + (r - 8) * Math.cos(ah)}" y2="${c + (r - 8) * Math.sin(ah)}" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/><circle cx="${c}" cy="${c}" r="2.5" fill="var(--ink)"/></svg></button>`;
}

/** Weeks until the frosts usually come, and whether corn is still growing this week. */
function season(s: State): { toFrost: number; growing: boolean; inFrost: boolean } {
  const { frost, grows } = almanac(s), w = ((s.t % 52) + 52) % 52;
  let toFrost = 0;
  while (toFrost < 52 && !frost[(w + toFrost) % 52]) toFrost++;
  return { toFrost, growing: grows[w]!, inFrost: frost[w]! };
}
const reapPace = (F: Flows): number => { const recent = F.weeks.slice(-4); return recent.reduce((a, x) => a + (x.f['reaped'] ?? 0), 0) / Math.max(1, recent.length); };

/** The race between the reapers and the frost, in plain words, when there is corn standing. */
function race(s: State, F: Flows): string {
  const last = F.weeks.at(-1);
  if (!last || last.standing < 50) return '';
  const { toFrost, growing } = season(s), pace = reapPace(F);
  let text: string, bad = false;
  if (toFrost === 0) { text = `The frosts have come. Of the ${n(last.standing)} of corn still standing, the cold takes a share every week until it is reaped.`; bad = true; }
  else if (toFrost > 8 && growing) text = `${n(last.standing)} of corn stands in the fields, still growing. The frosts usually come in about ${toFrost} weeks; whatever is not reaped by then is lost to the cold.`;
  else if (toFrost > 20) return '';
  else {
    const inBy = Math.min(last.standing, pace * toFrost), lost = last.standing - inBy;
    bad = lost > last.standing * 0.25;
    text = `${n(last.standing)} of corn stands in the fields. The frosts usually come in about ${toFrost} week${toFrost === 1 ? '' : 's'}. ${pace < 1 ? 'Nobody is reaping yet.' : `At the last month’s pace of reaping (${n(pace)} a week), about ${n(inBy)} will be in by then${lost > 1 ? ` and ${n(lost)} left to the cold` : ''}.`}`;
  }
  return `<button class="race${bad ? ' bad' : ''}" data-pop="race">${text}</button>`;
}

const VALVE = `<svg class="vicon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 10h10M10 3v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
/** The kinds of work, as the week is divided on the screen. */
const WORKS: { key: string; name: string; ids: string[]; col: string; valve: boolean; great?: boolean }[] = [
  { key: 'field', name: 'Own fields', ids: ['sowing', 'reaping'], col: 'var(--green)', valve: true },
  { key: 'great', name: 'Lords’ and church work', ids: [], col: '#6e4a6b', valve: true, great: true },
  { key: 'waters', name: 'Netting', ids: ['netting'], col: 'var(--blue)', valve: true },
  { key: 'woods', name: 'Felling', ids: ['felling'], col: '#7d8f5a', valve: true },
  { key: 'herds', name: 'Herds', ids: ['culling'], col: '#b5643c', valve: true },
  { key: 'crafts', name: 'Crafts and building', ids: ['digging', 'panning', 'forging', 'wrighting', 'weaving', 'salting', 'smoking', 'brewing', 'raising'], col: 'var(--amber)', valve: true },
  { key: 'rest', name: 'Rest', ids: ['resting'], col: 'var(--rule)', valve: false },
];
const workDays = (T: ReturnType<typeof total>, w: (typeof WORKS)[number]): number => (w.great ? Object.values(T.greatDays).reduce((a, x) => a + x, 0) : w.ids.reduce((a, id) => a + (T.days[id] ?? 0), 0));

function labour(weeks: FlowWeek[]): string {
  const T = total(weeks), all = WORKS.reduce((a, w) => a + workDays(T, w), 0);
  if (all < 1) return '';
  const note = (w: (typeof WORKS)[number]): string => w.key === 'field' ? `sowing ${n(T.days['sowing'] ?? 0)} · reaping ${n(T.days['reaping'] ?? 0)}` : w.great ? `${n(T.boon)} of it boon-work called from tenants` : '';
  return `<section class="yr-work"><button class="yr-h" data-pop="work"><span class="label">Work</span><span>${n(all)} days</span></button>
    <div class="workbar">${WORKS.filter(w => workDays(T, w) > 0).map(w => `<button style="flex:${workDays(T, w)};background:${w.col}" data-pop="work:${w.key}" aria-label="${w.name}"></button>`).join('')}</div>
    <ul class="workkey">${WORKS.map(w => { const q = workDays(T, w); return `<li><button data-pop="work:${w.key}"><i style="background:${w.col}"></i><span class="wk-name">${w.name}${note(w) && q > 0 ? `<small>${note(w)}</small>` : ''}</span><span class="wk-q">${n(q)}<small>${pct(q, all)}</small></span><span class="wk-v">${w.valve ? VALVE : ''}</span></button></li>`; }).join('')}</ul></section>`;
}

/** The sums the drawing and the notes share. */
function sums(weeks: FlowWeek[]): Record<string, number> {
  const T = total(weeks).f, g = (k: string): number => T[k] ?? 0, last = weeks.at(-1)!;
  const grew = g('grew'), lost = g('frost') + g('blight') + g('field flood'), reaped = g('reaped'), sown = g('sown');
  const lords = g('reaped by lords') + g('rent'), church = g('reaped by priests') + g('tithe'), crown = g('reaped by bailiffs') + g('crown');
  return {
    grew, lost, reaped, sown, before: Math.max(0, last.standing - grew - sown + reaped + lost), standing: last.standing,
    eaten: g('eaten grain') + g('eaten other'), spoiled: g('spoiled grain') + g('spoiled other') + g('vermin') + g('store flood'),
    brewed: g('brewed'), caught: g('fish') + g('meat'), lords, church, crown, kept: Math.max(0, reaped - lords - church - crown),
  };
}

/** The cycle of grain and food, drawn as bands. Every band, node and label opens its note. */
function cycle(weeks: FlowWeek[]): string {
  const S = sums(weeks), last = weeks.at(-1)!;
  const big = Math.max(S.grew!, S.lost!, S.reaped!, S.eaten!, S.caught!, S.sown!, 1), k = 30 / big;
  const W = (q: number): number => (q <= 0 ? 0 : Math.max(1.5, q * k));
  const cx = 118, H = 440, wa = W(S.grew!), wr = W(S.reaped!), we = W(S.eaten!), ws = W(S.sown!);
  const band = (d: string, w: number, col: string, pop: string): string => `<g class="tap" data-pop="${pop}"><path d="${d}" stroke="transparent" stroke-width="${Math.max(w, 24)}" fill="none"/>${w > 0 ? `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none"/>` : ''}</g>`;
  const text = (x: number, y: number, t: string, cls: string, pop: string, anchor = 'start'): string => `<text x="${x}" y="${y}" class="${cls} tap" data-pop="${pop}" text-anchor="${anchor}" dominant-baseline="central">${t}</text>`;
  const valve = (x: number, y: number, pop: string): string => `<g class="tap vg" data-pop="${pop}" transform="translate(${x - 9} ${y - 9})"><rect width="18" height="18" fill="transparent"/><circle cx="9" cy="9" r="6.5" fill="none" stroke="var(--blue)" stroke-width="1.4"/><path d="M4.5 9h9M9 2.5v3.5" stroke="var(--blue)" stroke-width="1.4" stroke-linecap="round"/></g>`;
  const p: string[] = [];
  p.push(band(`M${cx} 0 V40`, wa, '#97C459', 'grew'), text(cx + wa / 2 + 8, 16, `grew ${n(S.grew!)}`, 'yr-t', 'grew'));
  p.push(`<g class="tap" data-pop="field"><rect x="${cx - 62}" y="40" width="124" height="44" rx="3" class="yr-node field"/>${text(cx, 55, 'Standing corn', 'yr-n', 'field', 'middle')}${text(cx, 71, `${n(S.before!)} → ${n(S.standing!)}`, 'yr-q', 'field', 'middle')}</g>`);
  p.push(band(`M${cx + 62} 62 H246`, W(S.lost!), 'var(--red)', 'frost'), text(252, 56, 'lost to frost', 'yr-t bad', 'frost'), text(252, 71, n(S.lost!), 'yr-q bad', 'frost'), text(252, 87, 'not reaped in time', 'yr-s', 'frost'));
  p.push(band(`M${cx} 84 V150`, wr, '#639922', 'reaped'), text(cx - wr / 2 - 8, 117, 'reaped', 'yr-t', 'reaped', 'end'), text(cx - wr / 2 - 8, 132, n(S.reaped!), 'yr-q', 'reaped', 'end'));
  const strands: [string, string, number, string, boolean][] = [['kept', 'Kept', S.kept!, '#639922', false], ['lords', 'Lords', S.lords!, '#6e4a6b', true], ['church', 'Church', S.church!, '#b07d2b', true], ['crown', 'Crown', S.crown!, '#3d5f7a', true]];
  let x0 = cx - wr / 2;
  strands.forEach(([key, label, q, col, v], i) => {
    const w = S.reaped! > 0 ? (q / S.reaped!) * wr : 0, mid = x0 + w / 2, y = 160 + i * 26;
    p.push(band(`M${mid} 150 V226`, w, col, `strand:${key}`));
    p.push(`<g class="tap" data-pop="strand:${key}"><rect x="192" y="${y - 12}" width="164" height="24" fill="transparent"/><rect x="196" y="${y - 5}" width="10" height="10" fill="${col}"/></g>`, text(212, y, label, 'yr-s', `strand:${key}`), text(326, y, n(q), 'yr-s yr-num', `strand:${key}`, 'end'));
    if (v) p.push(valve(346, y, `strand:${key}`));
    x0 += w;
  });
  const weekly = weeks.slice(-4).reduce((a, x) => a + (x.f['eaten grain'] ?? 0) + (x.f['eaten other'] ?? 0), 0) / Math.max(1, Math.min(4, weeks.length));
  p.push(`<g class="tap" data-pop="store"><rect x="${cx - 62}" y="226" width="124" height="44" rx="3" class="yr-node store"/>${text(cx, 241, 'Food in store', 'yr-n', 'store', 'middle')}${text(cx, 257, `${n(last.food)} · ${weekly > 0 ? Math.round(last.food / weekly) : '–'} weeks`, 'yr-q', 'store', 'middle')}</g>`);
  p.push(band(`M352 300 C300 300 ${cx + 100} 248 ${cx + 62} 248`, W(S.caught!), 'var(--blue)', 'catch'), text(352, 316, `fish and meat in ${n(S.caught!)}`, 'yr-s', 'catch', 'end'));
  p.push(band(`M${cx} 270 V420`, we, '#888780', 'eaten'), text(cx - we / 2 - 8, 380, 'eaten', 'yr-t', 'eaten', 'end'), text(cx - we / 2 - 8, 395, n(S.eaten!), 'yr-q', 'eaten', 'end'));
  p.push(text(cx, 434, `feeds ${n(last.souls)} souls, who work again`, 'yr-s', 'souls', 'middle'));
  p.push(band(`M${cx + 30} 270 C${cx + 30} 330 230 345 246 345`, W(S.spoiled!), 'var(--red)', 'spoiled'), text(252, 340, 'spoiled and lost', 'yr-s bad', 'spoiled'), text(252, 355, n(S.spoiled!), 'yr-q bad', 'spoiled'));
  p.push(band(`M${cx + 40} 270 C${cx + 40} 370 230 382 246 382`, W(S.brewed!), '#888780', 'brewed'), text(252, 382, `brewed ${n(S.brewed!)}`, 'yr-s', 'brewed'));
  p.push(band(`M${cx - 40} 270 C${cx - 40} 300 14 300 14 260 V90 C14 62 30 62 ${cx - 62} 62`, ws, 'var(--amber)', 'seed'), text(14 + ws / 2 + 6, 176, 'seed', 'yr-t', 'seed'), text(14 + ws / 2 + 6, 191, n(S.sown!), 'yr-q', 'seed'), valve(14 + ws / 2 + 15, 212, 'seed'));
  return `<div class="yr-cycle"><svg viewBox="0 0 360 ${H}" role="img" aria-label="The cycle of grain and food over the period">${p.join('')}</svg></div>`;
}

const HANDS: [string, string, string, boolean][] = [['repaid', 'Repaid on debts', 'repaid', true], ['traded', 'Traded', 'traded', true], ['given', 'Given', 'given', false], ['taken', 'Taken by force', 'taken', false], ['relief', 'Moved to hungry houses by the Chancery', 'court to commons', true]];
function hands(weeks: FlowWeek[]): string {
  const T = total(weeks).f;
  return `<section class="yr-hands"><button class="yr-h" data-pop="hands"><span class="label">Grain between houses</span></button><ul class="workkey">${HANDS.map(([key, name, flow, v]) => `<li><button data-pop="hand:${key}"><span class="wk-name">${name}</span><span class="wk-q">${n(T[flow] ?? 0)}</span><span class="wk-v">${v ? VALVE : ''}</span></button></li>`).join('')}</ul></section>`;
}

export function yearView(s: State, F: Flows, p: Period): string {
  const { weeks, label } = periodWeeks(F, s.t, p);
  const head = `<section class="yr-top">${clock(s)}<div class="yr-intro"><div class="yr-when">${SEASONS[seasonIndex(s.t)]} · week ${((s.t % 52) + 52) % 52 + 1}</div>
    <p class="small soft">Figures are for ${label}${weeks.length ? `, ${weeks.length} week${weeks.length === 1 ? '' : 's'}` : ''}. Every part of the drawing opens a note on what it is and what acts on it.</p></div></section>`;
  if (!weeks.length) return `<div class="year">${head}<p class="soft small yr-empty">The ledger opens when the first week has passed.</p></div>`;
  return `<div class="year">${head}${race(s, F)}${labour(weeks)}${cycle(weeks)}${hands(weeks)}</div>`;
}

// --- The notes ---

const rows = (r: [string, string | number][]): string => `<dl class="pfig">${r.map(([a, b]) => `<dt>${a}</dt><dd>${typeof b === 'number' ? n(b) : b}</dd>`).join('')}</dl>`;
const para = (t: string): string => `<p>${t}</p>`;
const soft = (t: string): string => `<p class="small soft">${t}</p>`;
const sub = (t: string): string => `<div class="psub">${t}</div>`;

/** Where the most corn stands now, by place. */
function cornPlaces(s: State, k = 3): string {
  const at = s.cells.map((c, i) => [i, c.stock[CORN]!] as const).filter(([, q]) => q > 1).sort((a, b) => b[1] - a[1]).slice(0, k);
  return at.length ? sub('Where most stands now') + rows(at.map(([i, q]) => [placeName(s, i), q])) : '';
}

/** The note for one part of the year: what it is, its figures, what moves it, and what acts on it. */
export function yearPop(id: string, s: State, F: Flows, period: Period, C: Controls): { title: string; body: string } | null {
  const { weeks, label } = periodWeeks(F, s.t, period);
  const T = total(weeks), f = T.f, g = (k: string): number => f[k] ?? 0;
  const S = weeks.length ? sums(weeks) : null, z = (k: string): number => S?.[k] ?? 0;
  const last = weeks.at(-1) ?? F.weeks.at(-1);
  const corn = STOCKS[CORN]!, keep = (kid: string): string => `${Math.round((KINDS.find(x => x.id === kid)?.keep ?? 0) * 1000) / 10}%`;
  const { toFrost, growing, inFrost } = season(s);
  const per = (t: string): string => soft(`Figures for ${label}.`) + t;
  switch (id) {
    case 'clock': {
      const { grows, frost } = almanac(s);
      return { title: 'The year’s clock', body: para('Each tick is a week. In the green weeks it is warm enough for corn to grow; in the blue weeks the frost usually comes and takes a share of whatever corn is still standing. The hand is this week.') + rows([['This week', `${((s.t % 52) + 52) % 52 + 1} of 52`], ['Growing weeks', grows.filter(Boolean).length], ['Frost weeks', frost.filter(Boolean).length], ['Now', inFrost ? 'frost season' : growing ? 'growing' : 'neither'], ['Frosts usually come in', toFrost === 0 ? 'now' : `${toFrost} weeks`]]) + soft('This is the almanac, from the seasonal average. A given year can be warmer or colder, and the frost can come early.') };
    }
    case 'race': return { title: 'The race with the frost', body: para(`Corn left standing when the frosts come loses ${Math.round(corn.frost * 100)}% of itself every cold week. The only remedy is to reap it first, and reaping needs days of work.`) + rows([['Standing now', last?.standing ?? 0], ['Reaped a week, last month', reapPace(F)], ['Frosts usually come in', toFrost === 0 ? 'now' : `${toFrost} weeks`], ['Days of reaping, ' + label, T.days['reaping'] ?? 0]]) + sub('What frees hands for the reaping') + C.boon() + C.law('waters') + C.rates() };
    case 'work': return { title: 'Work', body: per(para(`Every grown person has ${P.days} days a week to give. Each house divides its days by what it lacks most and what pays best: its own fields, the waters, the woods, the herds, crafts, rest, and whatever its lord calls on it for.`) + rows(WORKS.map(w => [w.name, workDays(T, w)]))) };
    case 'souls': {
      const born = g('born'), died = g('died of want') + g('died of blows') + g('died in infancy') + g('died of age');
      return { title: 'The people', body: per(para('The fed live and work again; the hungry wear down and, if want goes on, die. Each person needs a unit of food a week, besides warmth, dress, a roof and rest.') + rows([['Souls now', last?.souls ?? 0], ['Born', born], ['Died of want', g('died of want')], ['Died of blows', g('died of blows')], ['Died in infancy', g('died in infancy')], ['Died of age', g('died of age')], ['Net', `${born - died >= 0 ? '+' : ''}${n(born - died)}`]])) + sub('Laws on households') + C.law('marriage') + C.law('movement') };
    }
    case 'grew': return { title: 'What grew', body: per(para('Corn grows only from seed, and only in weeks warm enough for it. Each such week it grows by up to a fifth, more slowly as it nears what the ground can bear, which is set by the soil and the wet. Growing wears the soil a little; dung restores it.') + rows([['Grew', z('grew')], ['Seed sown', z('sown')], ['Mean soil now', (s.cells.reduce((a, c) => a + c.soil, 0) / s.cells.length).toFixed(2)]])) + C.law('rest') };
    case 'field': return { title: 'Standing corn', body: per(para('Corn in the ground, sown and growing, not yet reaped. Whatever still stands when the frosts come is lost a share at a time.') + rows([['At the start', z('before')], ['Grew', z('grew')], ['Sown', z('sown')], ['Reaped', -z('reaped')], ['Lost in the field', -z('lost')], ['At the end', z('standing')]])) + cornPlaces(s) };
    case 'frost': return { title: 'Lost in the field', body: per(para(`Each week colder than corn can bear, the frost takes ${Math.round(corn.frost * 100)}% of what is still standing. Blight and floods take some too. This is corn that was grown and never reaped.`) + rows([['Frost', g('frost')], ['Blight', g('blight')], ['Flood', g('field flood')], ['Reaped, for comparison', z('reaped')]])) + sub('What puts more hands to the reaping') + C.boon() + C.law('waters') + C.rates() };
    case 'reaped': {
      const days = T.days['reaping'] ?? 0, great = g('reaped by lords') + g('reaped by priests') + g('reaped by bailiffs');
      return { title: 'Reaped', body: per(para('A day of reaping brings in up to twelve, more with a blade and with skill, less on ground far from home. What is reaped goes to the reaper’s store, less what it owes at once to its lord, its parish and the Crown.') + rows([['Reaped in all', z('reaped')], ['By common houses', z('reaped') - great], ['Their days reaping', days], ['Brought in a day', days > 0 ? ((z('reaped') - great) / days).toFixed(1) : '–'], ['By lords’ and church houses', great], ['From another’s ground, unbidden', g('reaped from another’s ground')]])) };
    }
    case 'strand:kept': return { title: 'Kept by the houses that reaped it', body: per(para('What the common houses keep of their own reaping, after rent to their lord, the tithe and the Crown’s due.') + rows([['Kept', z('kept')], ['Share of all reaped', pct(z('kept'), z('reaped'))]])) + sub('Bodies of houses') + C.powers('body') };
    case 'strand:lords': return { title: 'To the lords', body: per(para(`Tenants hold their ground of a lord for ${Math.round(P.manorShare * 100)}% of what they reap, and owe him days of work besides: ${P.boon} a week by custom, more when he presses. Those boon days go to the lord’s own fields, so his own reaping is partly his tenants’ work.`) + rows([['Rent', g('rent')], ['Reaped in their own fields', g('reaped by lords')], ['Boon-work drawn, days', T.boon], ['Share of all reaped', pct(z('lords'), z('reaped'))]])) + C.boon() + C.law('sublet') + sub('The lords') + C.powers('lord') };
    case 'strand:church': return { title: 'To the church', body: per(para('A parish takes a tithe of what is reaped within its reach, and reaps its own glebe.') + rows([['Tithe', g('tithe')], ['Reaped on the glebe', g('reaped by priests')], ['Share of all reaped', pct(z('church'), z('reaped'))]])) + C.law('tithe') + sub('The parishes') + C.powers('priest') };
    case 'strand:crown': return { title: 'To the Crown', body: per(para('The king’s bailiffs take the Crown’s due where the board sets one, and work their own ground. Some houses keep back part of what they owe; the bailiff cannot see what is not shown him.') + rows([['Crown’s due', g('crown')], ['Reaped by the bailiffs', g('reaped by bailiffs')], ['Kept back from the Crown', g('hidden')]])) + C.office('eyre', 'Find out hidden shares and dealing off the assize.') };
    case 'store': {
      const held = s.bodies.filter(b => b.alive);
      const food = KINDS.map((k, i) => [k.id, i] as const).filter(([, i]) => FOOD[i]! > 0).map(([id2, i]) => [id2 === 'haul' ? 'Fish' : id2.charAt(0).toUpperCase() + id2.slice(1), held.reduce((a, b) => a + b.store[i]!, 0)] as [string, number]);
      return { title: 'Food in store', body: para('Everything laid by that can be eaten, in grain’s worth, held by every house in the realm. The weeks figure is how long it would last at the last month’s eating, if nothing more came in.') + rows(food) + sub('Grain, by who holds it') + rows([['Common houses', last?.grain.commons ?? 0], ['Lords', last?.grain.lords ?? 0], ['Church', last?.grain.priests ?? 0], ['Bailiffs and Crown', (last?.grain.bailiffs ?? 0) + (last?.grain.crown ?? 0)]]) + C.law('hoarding') };
    }
    case 'catch': return { title: 'Fish and meat', body: per(para(`A day of netting brings in up to five of fish; culling a beast gives three of meat and a fleece. Both feed as well as grain, but in store fish loses ${keep('haul')} of itself a week and meat ${keep('meat')}, against ${keep('grain')} for grain.`) + rows([['Fish, in grain’s worth', g('fish')], ['Meat', g('meat')], ['Days netting', T.days['netting'] ?? 0], ['Days with the herds', T.days['culling'] ?? 0]])) + C.law('waters') + C.law('herds') };
    case 'eaten': return { title: 'Eaten', body: per(para('Each person needs a unit of food a week. A house eats first whatever would spoil soonest, so fish and meat go before grain.') + rows([['Grain eaten', g('eaten grain')], ['Other food eaten', g('eaten other')], ['Souls fed now', last?.souls ?? 0], ['Died of want', g('died of want')]])) };
    case 'spoiled': return { title: 'Spoiled and lost', body: per(para(`Stores spoil by their keeping: grain ${keep('grain')} a week, fish ${keep('haul')}, meat ${keep('meat')}, cured meat and fish ${keep('cured')}. Vermin eat grain laid by, and floods carry off part of what is stored in a flooded place.`) + rows([['Grain spoiled', g('spoiled grain')], ['Other food spoiled', g('spoiled other')], ['Eaten by vermin', g('vermin')], ['Carried off by floods', g('store flood')]])) };
    case 'brewed': return { title: 'Brewed', body: per(para('Two of grain make three of ale. Ale is drink, not food: grain brewed is grain not eaten or sown.') + rows([['Grain brewed', g('brewed')], ['Days brewing', T.days['brewing'] ?? 0]])) };
    case 'seed': return { title: 'Seed', body: per(para('Grain kept back and sown goes into the ground as corn. A field sown thinly returns much for each seed; how much is sown matters less than whether it is reaped.') + rows([['Sown', z('sown')], ['Reaped', z('reaped')], ['Reaped for each seed', z('sown') > 0 ? (z('reaped') / z('sown')).toFixed(1) : '–'], ['Days sowing', T.days['sowing'] ?? 0]])) + C.law('rest') };
    case 'hands': return { title: 'Grain between houses', body: per(para('Grain that changed hands without leaving the stores: repaid on debts, swapped, given, taken, and moved by the Chancery. None of it is lost to the realm, but who holds it decides who eats.') + rows(HANDS.map(([, name, flow]) => [name, g(flow)]))) };
    case 'hand:repaid': return { title: 'Repaid on debts', body: per(para('Grain paid on loans, on goods taken against later payment, and on debts for wrongs. A house that cannot pay may be fought for it, or lose what it pledged.') + rows([['Repaid', g('repaid')]])) + C.law('credit') + C.office('stay', 'Halt seizures for debt and cool the factions. New credit is chilled.') };
    case 'hand:traded': return { title: 'Traded', body: per(para('A swap happens when two houses value two goods differently. Under the Chancery every good is valued in days of work at the assized rate, and dealings are made at those rates.') + rows([['Grain that changed hands in trade', g('traded')]])) + C.rates() };
    case 'hand:given': return { title: 'Given', body: per(para('Gifts to houses in want, and what fellows of a body put into or draw from its common store.') + rows([['Given', g('given')]])) };
    case 'hand:taken': return { title: 'Taken by force', body: per(para('A house in want with little scruple may take from another’s store. The holder resists if it can, and the taking breeds feuds.') + rows([['Taken', g('taken')]])) };
    case 'hand:relief': return { title: 'Relief in dearth', body: per(para('What the Chancery moves to hungry houses: grain forfeited by well-stocked houses in a dearth under the law on hoarding, deliveries ordered by the Purveyance Office, and what the bailiffs give out on the quarter day.') + rows([['Moved to common houses', g('court to commons')], ['Taken from lords', g('court from lords')], ['Taken from the church', g('court from priests')]])) + C.law('hoarding') + C.weight() + C.office('purveyance', 'Feed starving houses from rich estates. The estates hold it against you.') + C.office('stay', 'Halt seizures for debt and cool the factions. New credit is chilled.') };
  }
  if (id.startsWith('work:')) {
    const w = WORKS.find(x => x.key === id.slice(5));
    if (!w) return null;
    const q = workDays(T, w), all = WORKS.reduce((a, x) => a + workDays(T, x), 0);
    const by: [string, number][] = w.great ? Object.entries(T.greatDays).sort((a, b) => b[1] - a[1]) : w.ids.map(id2 => [id2, T.days[id2] ?? 0]);
    const what: Record<string, string> = {
      field: 'Days common houses spend sowing and reaping their own ground. Reaping in time is what stands between the corn and the frost.',
      great: 'Days worked by the households of lords, priests and bailiffs, including the boon-work their tenants owe and give instead of working their own fields.',
      waters: 'Days spent netting. Fish feed as well as grain, but spoil fast in store, and every day on the water is a day not in the field.',
      woods: 'Days spent felling. Timber warms, builds and makes tools; cleared woods send rain off the slopes faster.',
      herds: 'Days spent culling the herds for meat and fleece.',
      crafts: 'Days spent digging, panning salt, forging, wrighting, weaving, curing, brewing and raising halls.',
      rest: 'Rest is a need like any other: a house that never rests wears down.',
    };
    const ctl = w.key === 'field' ? C.law('rest') + C.rates() : w.key === 'great' ? C.boon() : w.key === 'waters' ? C.law('waters') : w.key === 'woods' ? C.law('woods') : w.key === 'herds' ? C.law('herds') : w.key === 'crafts' ? C.rates() : '';
    return { title: w.name, body: per(para(what[w.key]!) + rows([['Days', q], ['Share of all work', pct(q, all)], ...by.filter(([, v]) => v > 0), ...(w.great ? [['Boon-work from tenants', T.boon] as [string, number]] : [])])) + ctl };
  }
  return null;
}
