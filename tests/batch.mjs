import { Game } from '../src/sim/game.js';
import { TEAMS } from '../src/sim/data.js';

const n = +process.argv[2] || 4;
let pts = 0;
for (let i = 0; i < n; i++) {
  const g = new Game({
    teams: [TEAMS[i % 4], TEAMS[(i + 1) % 4]],
    seed: 20 + i,
    human: -1,
    quarterSec: 25,
  });
  let steps = 0;
  while (g.state !== 'end' && steps++ < 60 * 60 * 8) g.step();
  pts += g.score[0] + g.score[1];
  console.log(g.state, g.score.join('-'), 'fga', g.stats[0].fga + g.stats[1].fga);
}
console.log('mean points', (pts / n).toFixed(1));
