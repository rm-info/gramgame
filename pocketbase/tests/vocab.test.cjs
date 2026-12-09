const v = require('./load.cjs')('vocab.js');
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } };
const { LEX, norm } = v;

// ── Intégrité du lexique
const owner = new Map();
for (const f of LEX.families) {
	ok([1, 2, 3].includes(f.tier), `palier ${f.head}`);
	ok(f.all.length >= 3, `famille trop petite : ${f.head}`);
	for (const w of f.all) {
		ok(!owner.has(norm(w)) || owner.get(norm(w)) === f.head, `« ${w} » dans deux familles (${owner.get(norm(w))}, ${f.head})`);
		owner.set(norm(w), f.head);
		ok(/^[a-zàâäçéèêëîïôöùûüœ-]+$/.test(w), `mot bizarre « ${w} »`);
	}
	for (const t of f.traps) {
		ok(!f.all.some((w) => norm(w) === norm(t.w)), `piège dans sa propre famille : ${t.w}`);
		ok(t.why.length > 3, `piège sans explication : ${t.w}`);
	}
}
for (const list of [LEX.contraires, LEX.suffixes]) {
	const seen = new Set();
	for (const it of list) {
		ok(!seen.has(it.target + it.base), `en double : ${it.base} (${it.target})`);
		seen.add(it.target + it.base);
		ok(it.answers.length >= 1 && it.wrong.length === 2, `réponses/faux : ${it.base}`);
		for (const w of it.wrong) ok(!it.answers.some((a) => norm(a) === norm(w)), `faux = bonne réponse : ${it.base} ${w}`);
		ok(new Set(it.wrong.map(norm)).size === 2, `faux identiques : ${it.base}`);
		for (const w of it.answers.concat(it.wrong)) ok(/^[a-zàâäçéèêëîïôöùûüœ-]+$/.test(w), `mot bizarre « ${w} »`);
	}
}
for (const s of LEX.prefixSets) {
	ok(s.words.length >= 3 && s.intrus.length >= 2, `série ${s.prefix}`);
	for (const w of s.words) ok(w.base && w.w.endsWith(w.base.slice(-3)), `préfixe ${w.w}:${w.base}`);
}
// Découpages : morceaux = mot, au plus un préfixe et un suffixe, radical présent
for (const d of LEX.decoupes) {
	ok([1, 2, 3].includes(d.tier), `palier découpe ${d.word}`);
	for (const a of d.alts) {
		const types = a.map((x) => x.t).join('');
		ok(/^p?rs?$/.test(types) && types !== 'r', `découpe ${d.word} : ${types}`);
		ok(a.every((x) => x.s.length >= 1), `morceau vide ${d.word}`);
	}
	ok(/^[a-zàâäçéèêëîïôöùûüœ]+$/.test(d.word), `mot bizarre ${d.word}`);
}
ok(new Set(LEX.decoupes.map((d) => d.word)).size === LEX.decoupes.length, 'découpes en double');
ok(LEX.decoupes.filter((d) => d.tier === 1).length >= 20, 'assez de découpes au palier 1');
// Bases : préfixe + base = mot (sauf élisions déclarées), faux préfixes distincts des vrais
for (const b of LEX.bases) {
	ok(b.valid.length >= 2 && b.wrong.length >= 2 && b.valid.length + b.wrong.length >= 6, `base ${b.base}`);
	for (const x of b.valid) ok(x.word === x.prefix + b.base, `base ${b.base} : ${x.prefix} ${x.word}`);
	const vp = new Set(b.valid.map((x) => x.prefix));
	for (const p of b.wrong) ok(!vp.has(p), `faux préfixe aussi vrai : ${b.base} ${p}`);
}
ok(LEX.bases.filter((b) => b.tier === 1).length >= 8, 'assez de bases au palier 1');
ok(LEX.families.length >= 100, `assez de familles : ${LEX.families.length}`);
const nb = (t) => LEX.families.filter((f) => f.tier <= t && f.all.length >= 4 && f.traps.length).length;
ok(nb(1) >= 15, `intrus palier 1 : ${nb(1)}`);

// Explications
ok(/devient il-/.test(v.contraireExplanation('lisible', 'illisible')), 'il-');
ok(/devient im-/.test(v.contraireExplanation('possible', 'impossible')), 'im-');
ok(/devient dés-/.test(v.contraireExplanation('ordre', 'désordre')), 'dés-');
ok(/-amment/.test(v.suffixeExplanation({ target: 'adverbe', base: 'bruyant', answers: ['bruyamment'] })), '-amment');
ok(/voyelle/.test(v.suffixeExplanation({ target: 'adverbe', base: 'joli', answers: ['joliment'] })), 'joliment');
ok(/féminin/.test(v.suffixeExplanation({ target: 'adverbe', base: 'lent', answers: ['lentement'] })), 'lentement');
ok(/\u2011eux/.test(v.suffixeExplanation({ target: 'adjectif', base: 'courage', answers: ['courageux'] })), '-eux');

// ── Génération (tous niveaux, tous types)
const gens = ['vocab_intrus', 'vocab_prefixe', 'vocab_groupes', 'vocab_tableau', 'vocab_contraire', 'vocab_suffixe', 'vocab_decoupe', 'vocab_prefixes'];
for (const grade of ['CE2', 'CM1', 'CM2', '6e']) {
	for (const gen of gens) {
		for (const n of [3, 8, 12, 16, 20]) {
			const out = v.generate({ config: { generator: gen } }, { grade_level: grade, num_blanks: n });
			const bl = out.blanks;
			ok(bl.length > 0, `${gen} ${grade} ${n} vide`);
			ok(bl.every((b, i) => b.position === i + 1), `${gen} positions`);
			if (gen === 'vocab_intrus' || gen === 'vocab_prefixe') {
				ok(bl.length === v.clampCount(gen, n) || (grade === 'CE2' && bl.length >= 12), `${gen} ${grade} nombre ${bl.length}`);
				for (const b of bl) {
					ok(b.words.length >= 4 && b.words.includes(b.correct) && new Set(b.words).size === b.words.length, `${gen} mots ${b.words}`);
				}
			}
			if (gen === 'vocab_groupes') {
				const k = out.extra.groups;
				ok(bl.length === v.clampCount(gen, n), `groupes nombre ${bl.length}`);
				const fams = new Set(bl.map((b) => b.family));
				ok(fams.size === k && k >= 2 && k <= 4, `groupes k=${k} fams=${fams.size}`);
				ok(new Set(bl.map((b) => b.word)).size === bl.length, 'groupes mots uniques');
				for (const f of fams) ok(bl.filter((b) => b.family === f).length >= 3, 'au moins 3 mots par famille');
			}
			if (gen === 'vocab_tableau') {
				const cols = out.extra.columns;
				ok(bl.length === v.clampCount(gen, n) * (cols.length - 1), `tableau cases ${grade} ${bl.length}`);
				ok(grade === 'CM2' || grade === '6e' ? cols.length === 4 : cols.length === 3, `colonnes ${grade} ${cols}`);
				for (const b of bl) ok(b.accepted.includes(b.correct) && b.nature !== b.base_nature, 'case tableau');
			}
			if (gen === 'vocab_contraire' || gen === 'vocab_suffixe') {
				ok(bl.length === v.clampCount(gen, n) || (grade === 'CE2' && bl.length >= 15), `${gen} ${grade} nombre ${bl.length}`);
				ok(new Set(bl.map((b) => b.base + b.target)).size === bl.length, `${gen} ${grade} pas de doublon`);
				for (const b of bl) ok(b.options.length === 3 && b.options[0] === b.correct && b.explanation, `${gen} options`);
			}
			if (gen === 'vocab_decoupe') {
				ok(bl.length === v.clampCount(gen, n) || (grade === 'CE2' && bl.length >= 20), `découpe ${grade} nombre ${bl.length}`);
				ok(new Set(bl.map((b) => b.word)).size === bl.length, 'découpe sans doublon');
				for (const b of bl) ok(b.accepted.includes(b.correct) && b.structure && b.category && b.explanation, `découpe ${b.word}`);
			}
			if (gen === 'vocab_prefixes') {
				const rows = new Set(bl.map((b) => b.row));
				ok(rows.size === v.clampCount(gen, n), `préfixes ${grade} lignes ${rows.size}`);
				for (const r of rows) {
					const line = bl.filter((b) => b.row === r);
					const oui = line.filter((b) => b.correct === 'oui').length;
					ok(line.length === 6 && oui >= 2 && oui <= 4 + (6 - 4), `préfixes ligne ${line[0].base} : ${line.length} / ${oui}`);
					ok(new Set(line.map((b) => b.prefix)).size === 6, `préfixes uniques ${line[0].base}`);
				}
			}
		}
	}
}
// Palier : pas de mot du palier 3 au CE2
const ce2 = v.generate({ config: { generator: 'vocab_contraire' } }, { grade_level: 'CE2', num_blanks: 20 });
ok(ce2.blanks.every((b) => LEX.contraires.find((c) => c.base === b.base).tier === 1), 'CE2 : palier 1 seulement');
// Déjà vus tirés en dernier
const recent = new Set(LEX.contraires.filter((c) => c.tier === 1).slice(0, 5).map((c) => c.base));
const r2 = v.generate({ config: { generator: 'vocab_contraire' } }, { grade_level: 'CE2', num_blanks: 5 }, { recent });
ok(r2.blanks.every((b) => !recent.has(b.base)), 'mots récents évités');

// ── Correction
const ex = (blanks) => ({ rule: 'r', grade_level: 'CM2', blanks });
// intrus
let res = v.gradeVocab(ex([{ position: 1, kind: 'intrus', words: ['jardin', 'jarre', 'jardiner', 'jardinage', 'jardinier'], correct: 'jarre', family: 'jardin', explanation: 'x' }]), { 1: 'Jarre' }, false, null);
ok(res.score === 1, 'intrus juste (casse)');
// tri : couleurs quelconques, familles sans nom
const tri = [
	{ position: 1, kind: 'tri', word: 'lent', family: 'lent' },
	{ position: 2, kind: 'tri', word: 'lenteur', family: 'lent' },
	{ position: 3, kind: 'tri', word: 'ralentir', family: 'lent' },
	{ position: 4, kind: 'tri', word: 'vert', family: 'vert' },
	{ position: 5, kind: 'tri', word: 'verdure', family: 'vert' },
	{ position: 6, kind: 'tri', word: 'verdir', family: 'vert' }
];
res = v.gradeVocab(ex(tri), { 1: 'B', 2: 'B', 3: 'B', 4: 'A', 5: 'A', 6: 'A' }, false, null);
ok(res.score === 6, 'tri tout juste, couleurs inversées : ' + res.score);
res = v.gradeVocab(ex(tri), { 1: 'A', 2: 'A', 3: 'B', 4: 'B', 5: 'B', 6: 'B' }, false, null);
ok(res.score === 5, 'tri une erreur : ' + res.score);
res = v.gradeVocab(ex(tri), { 1: 'A', 2: 'A', 3: 'A', 4: 'A', 5: 'A', 6: 'A' }, false, null);
ok(res.score === 3, 'tri tout dans la même couleur : ' + res.score);
res = v.gradeVocab(ex(tri), { 1: 'A', 2: 'A', 3: 'A' }, false, null);
ok(res.score === 3 && res.per_blank[3].given === null, 'tri mots non rangés = faux');
// tableau
const tab = [
	{ position: 1, kind: 'tableau', row: 1, base: 'liberté', base_nature: 'nom', nature: 'verbe', correct: 'libérer', accepted: ['libérer'], category: 'verbe' },
	{ position: 2, kind: 'tableau', row: 1, base: 'liberté', base_nature: 'nom', nature: 'adjectif', correct: 'libre', accepted: ['libre'], category: 'adjectif' },
	{ position: 3, kind: 'tableau', row: 2, base: 'calmer', base_nature: 'verbe', nature: 'nom', correct: 'calme', accepted: ['calme'], category: 'nom' },
	{ position: 4, kind: 'tableau', row: 2, base: 'calmer', base_nature: 'verbe', nature: 'adjectif', correct: 'calme', accepted: ['calme'], category: 'adjectif' }
];
res = v.gradeVocab(ex(tab), { 1: 'liberer', 2: 'libre', 3: 'calmer', 4: 'calmant' }, true, null);
ok(res.per_blank[0].ok === false && /orthographe/.test(res.per_blank[0].feedback), 'accent oublié');
ok(res.per_blank[1].ok === true, 'tableau juste');
ok(/recopié/.test(res.per_blank[2].feedback), 'mot recopié');
ok(res.per_blank[3].uncertain === true && res.per_blank[3].ok === false, 'hors lexique sans IA = à vérifier');
ok(res.per_group_breakdown.verbe && res.per_group_breakdown.adjectif.total === 2, 'détail par nature');
// derive
const der = [{ position: 1, kind: 'derive', target: 'contraire', base: 'habile', correct: 'malhabile', accepted: ['malhabile', 'inhabile'], options: ['malhabile', 'déshabile', 'dishabile'], explanation: 'x', category: 'contraire' }];
ok(v.gradeVocab(ex(der), { 1: 'inhabile' }, true, null).score === 1, 'autre réponse acceptée');
res = v.gradeVocab(ex([{ position: 1, kind: 'derive', target: 'adverbe', base: 'fier', correct: 'fièrement', accepted: ['fièrement'], options: [], explanation: '' }]), { 1: 'fierement' }, true, null);
ok(res.score === 0 && /accents/.test(res.per_blank[0].feedback), 'accent en écriture');

// découpe
const dec = [{ position: 1, kind: 'decoupe', word: 'invisible', correct: 'in|vis|ible', accepted: ['in|vis|ible', 'in|visible'], structure: 'x', explanation: 'x', category: 'préfixe et suffixe' }];
ok(v.gradeVocab(ex(dec), { 1: 'in|visible' }, false, null).score === 1, 'découpe : autre découpage accepté');
ok(v.gradeVocab(ex(dec), { 1: ' in | vis | ible ' }, false, null).score === 1, 'découpe : espaces');
res = v.gradeVocab(ex(dec), { 1: 'inv|isible' }, false, null);
ok(res.score === 0 && res.per_blank[0].given === 'inv|isible', 'découpe fausse');
res = v.gradeVocab(ex(dec), { 1: 'invisible' }, false, null);
ok(res.score === 0 && res.per_blank[0].given === null, 'découpe sans coupure = pas répondu');
ok(v.gradeVocab(ex(dec), { 1: 'in|vis|ibles' }, false, null).per_blank[0].given === null, 'découpe : lettres modifiées rejetées');
// choix de préfixes
const ch = [
	{ position: 1, kind: 'choix', row: 1, base: 'porter', prefix: 're', word: 'reporter', correct: 'oui' },
	{ position: 2, kind: 'choix', row: 1, base: 'porter', prefix: 'mal', word: 'malporter', correct: 'non' }
];
res = v.gradeVocab(ex(ch), { 1: 'oui', 2: 'oui' }, false, null);
ok(res.score === 1 && res.per_blank[1].ok === false, 'choix : faux préfixe coché');
ok(v.gradeVocab(ex(ch), { 1: 'oui', 2: 'non' }, false, null).score === 2, 'choix tout juste');
ok(v.gradeVocab(ex(ch), {}, false, null).score === 0, 'choix non répondu = faux');

// ── Sujet public : aucune réponse
const pub = JSON.stringify(v.publicItems(v.generate({ config: { generator: 'vocab_contraire' } }, { grade_level: 'CM2', num_blanks: 5 }).blanks, true));
ok(!/correct|accepted|options|explanation/.test(pub), 'sujet écrit sans réponses');
const tabPub = JSON.stringify(v.publicItems(v.generate({ config: { generator: 'vocab_tableau' } }, { grade_level: 'CM2', num_blanks: 5 }).blanks, false));
ok(!/correct|accepted|family/.test(tabPub), 'tableau public sans réponses');
const triPub = JSON.stringify(v.publicItems(v.generate({ config: { generator: 'vocab_groupes' } }, { grade_level: 'CM2', num_blanks: 10 }).blanks, false));
ok(!/family|correct/.test(triPub), 'tri public sans familles');

const decGen = v.generate({ config: { generator: 'vocab_decoupe' } }, { grade_level: 'CM2', num_blanks: 6 }).blanks;
ok(!/correct|accepted|explanation|category|structure/.test(JSON.stringify(v.publicItems(decGen, true))), 'découpe difficile : ni réponse ni indice');
const decPub = v.publicItems(decGen, false);
ok(decPub.every((x) => x.structure) && !/correct|accepted|\|/.test(JSON.stringify(decPub)), 'découpe normale : indice seulement');
const chPub = JSON.stringify(v.publicItems(v.generate({ config: { generator: 'vocab_prefixes' } }, { grade_level: 'CM2', num_blanks: 3 }).blanks, false));
ok(!/correct|word|explanation|oui|non"/.test(chPub), 'préfixes publics sans réponses');

console.log(fail ? `${fail} échec(s)` : 'vocab : OK');
process.exit(fail ? 1 : 0);
