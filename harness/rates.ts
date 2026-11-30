// Compare each assize slider with customary rates in identical inherited realms.
// node harness/rates.ts [comma-separated seeds] [weeks]
import { inherit } from '../sim/found.ts';
import { advance } from '../sim/step.ts';
import { audience, hear, openCourt } from '../sim/court/court.ts';
import { KINDS, NEEDS } from '../sim/tables.ts';

const seeds = (process.argv[2] ?? '1,2,3').split(',').map(Number);
const weeks = Number(process.argv[3] ?? 52);
const goods = ['grain','meat','haul','cured','brine','ale','timber','fleece','cloth','ore','blade','coulter'];
const food = NEEDS.findIndex(n => n.id === 'food');
console.log('seed,good,rate,weeks,trades,food_deaths,end_population');
for (const seed of seeds) {
  const start = inherit(seed,6,10,200);
  openCourt(start,'cockpit');
  audience(start);
  start.log = [];
  for (const good of ['customary', ...goods]) {
    for (const rate of good === 'customary' ? [1] : [0.5,2]) {
      const s = structuredClone(start);
      if (good !== 'customary') s.court!.policy.dials.rates = KINDS.map(k => k.id === good ? rate : 1);
      let trades = 0, deaths = 0;
      for (let w = 0; w < weeks; w++) {
        hear(s,[]);
        advance(s,true);
        for (const event of s.log) {
          if (event.k === 'trade') trades++;
          if (event.k === 'die' && event.need === food) deaths++;
        }
        s.log = [];
        audience(s);
      }
      console.log([seed,good,rate,weeks,trades,deaths,s.people.filter(p => p.alive).length].join(','));
    }
  }
}
