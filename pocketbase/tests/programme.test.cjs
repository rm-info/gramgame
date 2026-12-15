// Table de correspondance avec le programme : chaque notion citée existe bien
// dans une migration, et la fonction programme() filtre correctement.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const p = require('./load.cjs')('programme.js');

const dir = path.join(__dirname, '..', 'pb_migrations');
const src = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
for (const id of p.referencedRules()) {
	assert.ok(new RegExp(`['"]${id.replace(/[-]/g, '\\-')}['"]`).test(src), `notion inconnue dans les migrations : ${id}`);
}

const ids = new Set();
for (const d of p.DOMAINS)
	for (const c of d.chapters)
		for (const x of c.objectives) {
			assert.ok(!ids.has(x.id), 'objectif en double : ' + x.id);
			ids.add(x.id);
			assert.ok(['full', 'partial', 'none', 'na'].includes(x.coverage), x.id);
			assert.ok(x.levels.length && x.levels.every((l) => p.LEVELS.includes(l)), x.id);
			if (x.coverage === 'full' || x.coverage === 'partial') assert.ok(x.rules.length, 'objectif couvert sans notion : ' + x.id);
			if (x.coverage === 'none') assert.ok(!x.rules.length, 'objectif « pas encore » avec notions : ' + x.id);
		}

const rules = p.referencedRules().map((id) => ({ id, display_name: id, category: 'x' })).concat([{ id: 'hors', display_name: 'Hors', category: 'x' }]);
const cm2 = p.programme(rules, 'CM2');
for (const d of cm2.domains) for (const c of d.chapters) for (const x of c.objectives) assert.ok(x.levels.includes('CM2'));
const n = Object.values(cm2.counts).reduce((a, b) => a + b, 0);
assert.ok(n > 10);
assert.deepStrictEqual(cm2.outside.map((r) => r.id), ['hors']);
const all = p.programme(rules, null);
assert.ok(Object.values(all.counts).reduce((a, b) => a + b, 0) >= n);
// Une notion absente de la base n'est pas renvoyée.
const partial = p.programme([{ id: 'a-a', display_name: 'a / à', category: 'homophones' }], 'CM2');
for (const d of partial.domains) for (const c of d.chapters) for (const x of c.objectives) for (const r of x.rules) assert.strictEqual(r.id, 'a-a');
console.log('programme.test OK (' + ids.size + ' objectifs, CM2 : ' + JSON.stringify(cm2.counts) + ')');
