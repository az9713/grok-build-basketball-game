export const TEAMS = [
  {
    name: 'Harbour Lights',
    code: 'HBL',
    primary: '#d9480f',
    secondary: '#111827',
    q: 82,
  },
  {
    name: 'Northline',
    code: 'NTH',
    primary: '#1d4ed8',
    secondary: '#e5e7eb',
    q: 80,
  },
  {
    name: 'Redcedar',
    code: 'RDC',
    primary: '#047857',
    secondary: '#f8fafc',
    q: 78,
  },
  {
    name: 'Ironworks',
    code: 'IRN',
    primary: '#7c3aed',
    secondary: '#fde68a',
    q: 81,
  },
];

const NAMES = [
  'Cole', 'Varga', 'Ishida', 'Okonjo', 'Moreau', 'Perez', 'Singh', 'Novak',
  'Adeyemi', 'Brooks', 'Cho', 'Dubois', 'Ellis', 'Farouk', 'Grant', 'Hassan',
];

const ROLES = ['PG', 'SG', 'SF', 'PF', 'C'];

export function roster(team, rnd, count = 5) {
  return Array.from({ length: count }, (_, i) => {
    const role = ROLES[i % ROLES.length];
    const tall = role === 'C' || role === 'PF';
    const r = (base) => Math.max(48, Math.min(96, Math.round(team.q + base + (rnd() - 0.5) * 12)));
    return {
      name: NAMES[Math.floor(rnd() * NAMES.length)],
      num: [1, 3, 7, 11, 24, 0, 5][i] ?? i + 10,
      role,
      height: tall ? 2.06 + rnd() * 0.08 : 1.88 + rnd() * 0.1,
      speed: r(role === 'PG' || role === 'SG' ? 6 : -2),
      handle: r(role === 'PG' ? 8 : role === 'C' ? -8 : 0),
      pass: r(role === 'PG' ? 8 : -2),
      shot: r(role === 'SG' || role === 'SF' ? 6 : role === 'C' ? -6 : 0),
      three: r(role === 'C' ? -14 : role === 'SG' ? 6 : 0),
      rebound: r(tall ? 8 : -6),
      steal: r(role === 'PG' || role === 'SG' ? 4 : -4),
      block: r(tall ? 8 : -8),
      look: {
        skin: rnd(),
        hair: Math.floor(rnd() * 4),
      },
    };
  });
}
