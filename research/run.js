#!/usr/bin/env node
// Reproduce the browser experiment without a browser or package manager.
'use strict';
const L = require('../js/learn');
const path = require('node:path');
const fs = require('node:fs');
const args = process.argv.slice(2),
  dest = args.find((s) => !s.startsWith('-'));
const seeds = args.includes('--all') ? [2026, 7, 42, 15, 31, 17, 90] : [2026];
const rules = args.includes('--all') ? ['cross', 'moore', 'torus'] : ['torus'];
const results = [];
for (const rule of rules) {
  for (const seed of seeds)
    for (const wrap of [false, true])
      for (const extra of [false, true]) {
        const opts = { wrap, extra };
        const t = L.trainer(L.observe(rule, opts), seed);
        for (let i = 0; i < 200; i++) t.step();
        results.push(L.report(t, rule, seed, [], opts));
      }
}
for (const rule of rules)
  for (const wrap of [false, true])
    for (const extra of [false, true]) {
      const relevant = results.filter(
        (t) => t.rule === rule && t.options.wrap === wrap && t.options.extra === extra,
      );
      const totals = relevant.map((r) => r.tests[2]);
      console.log(
        rule,
        wrap ? 'wrapped' : 'flat',
        extra ? '+demo' : 'base',
        '9x9 correct:',
        totals.map((x) => x.correct).join(','),
        'of 81',
        'plans:',
        totals.map((x) => x.rollout.hits).join(','),
        'of 64',
      );
    }
if (dest) {
  fs.writeFileSync(path.resolve(dest), JSON.stringify(results, null, 2) + '\n');
  console.log('Wrote', results.length, 'models to', dest);
}
