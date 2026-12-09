// Type d'exercice « vocab » : familles de mots, préfixes, suffixes.
//
// Tout vient du lexique écrit à la main (lib/vocab_data.js) : pas d'IA pour
// créer les exercices. L'IA ne sert qu'à juger un mot du tableau absent du
// lexique (réponse « à vérifier » si elle n'est pas disponible).
//
// config.generator :
//   vocab_intrus     — trouver l'intrus (mot qui ressemble, autre famille)
//   vocab_prefixe    — trouver le mot sans préfixe
//   vocab_groupes    — ranger des mots en 2 à 4 familles (familles sans nom)
//   vocab_tableau    — compléter nom / verbe / adjectif (/ adverbe)
//   vocab_contraire  — former le contraire avec un préfixe (QCM ou écrit)
//   vocab_suffixe    — former un adverbe en -ment ou un adjectif (QCM ou écrit)
//   vocab_decoupe    — couper un mot entre préfixe, radical et suffixe
//   vocab_prefixes   — cocher les préfixes qui forment un vrai mot avec une base
//
// Une question (« blank ») selon kind :
//   intrus  : { words[], correct, family, explanation }
//   tri     : { word, family, correct = family }        (extra.groups = nb de familles)
//   tableau : { row, base, base_nature, nature, correct, accepted[], family }
//   derive  : { target, base, correct, accepted[], options[], explanation, category }
//   decoupe : { word, correct = « in|connu », accepted[], structure, explanation, category }
//             réponse de l'élève : les morceaux séparés par « | »
//   choix   : { row, base, prefix, word, correct = oui | non, explanation }

const D = require(`${__hooks}/lib/vocab_data.js`);

const NATURES = { n: 'nom', v: 'verbe', a: 'adjectif', d: 'adverbe' };
const TARGET_LABELS = { contraire: 'contraire', adverbe: 'adverbe en -ment', adjectif: 'adjectif' };

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
/** Comparaison : casse, apostrophes et espaces (pas les accents). */
const norm = (s) =>
	clean(s)
		.replace(/[’ʼ‘`´]/g, "'")
		.toLowerCase();
/** Comparaison sans les accents (pour signaler une faute d'accent). */
const bare = (s) =>
	norm(s)
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/œ/g, 'oe')
		.replace(/æ/g, 'ae');

// ────────────────────────────────────────────────────────────────────────────
// Lecture du lexique
// ────────────────────────────────────────────────────────────────────────────

function parseFamilies(lines) {
	return lines.map((line) => {
		const parts = line.split('|').map((p) => p.trim());
		const tier = Number(parts[0]);
		const byNature = { n: [], v: [], a: [], d: [] };
		const traps = [];
		const all = [];
		let head = '';
		for (const seg of parts.slice(1)) {
			const m = /^([nvadt]):\s*(.*)$/.exec(seg);
			if (!m) throw new Error(`Lexique : segment illisible « ${seg} » dans « ${line} »`);
			if (m[1] === 't') {
				for (const t of m[2].split(';')) {
					const [w, why] = t.split('=');
					if (clean(w)) traps.push({ w: clean(w), why: clean(why) });
				}
				continue;
			}
			for (const w of m[2].split(/\s+/).filter(Boolean)) {
				if (!head) head = w;
				byNature[m[1]].push(w);
				if (!all.includes(w)) all.push(w);
			}
		}
		return { head, tier, byNature, all, traps };
	});
}

function parseContraires(lines) {
	return lines.map((line) => {
		const [tierS, rest] = line.split('|').map((p) => p.trim());
		const m = /^(.+?)>(.+?)\|(.+)$/.exec(line.slice(line.indexOf('|') + 1).trim());
		if (!m) throw new Error(`Lexique : contraire illisible « ${line} »`);
		return {
			tier: Number(tierS),
			target: 'contraire',
			base: clean(m[1]),
			answers: m[2].split('/').map(clean),
			wrong: m[3].split(',').map(clean),
			note: ''
		};
	});
}

function parseSuffixes(lines) {
	return lines.map((line) => {
		const parts = line.split('|').map((p) => p.trim());
		const tier = Number(parts[0]);
		const kind = parts[1];
		const [base, answers] = parts[2].split('>');
		const note = parts[4] && parts[4].startsWith('#') ? parts[4].slice(1).trim() : '';
		return {
			tier,
			target: kind === 'adv' ? 'adverbe' : 'adjectif',
			fromNoun: base.startsWith('~'),
			base: clean(base.replace(/^~/, '')),
			answers: answers.split('/').map(clean),
			wrong: parts[3].split(',').map(clean),
			note
		};
	});
}

function parsePrefixSets(lines) {
	return lines.map((line) => {
		const parts = line.split('|').map((p) => p.trim());
		return {
			tier: Number(parts[0]),
			prefix: parts[1],
			words: parts[2].split(/\s+/).map((x) => {
				const [w, b] = x.split(':');
				return { w, base: b };
			}),
			intrus: parts[3].split(';').map((t) => {
				const [w, why] = t.split('=');
				return { w: clean(w), why: clean(why) };
			})
		};
	});
}

const PART_NAMES = { p: 'préfixe', r: 'radical', s: 'suffixe' };

/** « dé- mont -able / … » → { word, alts: [[{t, s}]] }. */
function parseDecoupes(lines) {
	return lines.map((line) => {
		const i = line.indexOf('|');
		const tier = Number(line.slice(0, i));
		const alts = line
			.slice(i + 1)
			.split('/')
			.map((alt) =>
				alt
					.trim()
					.split(/\s+/)
					.map((tok) => {
						if (tok.endsWith('-')) return { t: 'p', s: tok.slice(0, -1) };
						if (tok.startsWith('-')) return { t: 's', s: tok.slice(1) };
						return { t: 'r', s: tok };
					})
			);
		const word = alts[0].map((x) => x.s).join('');
		for (const a of alts) {
			if (a.map((x) => x.s).join('') !== word) throw new Error(`Lexique : découpages différents dans « ${line} »`);
			if (a.filter((x) => x.t === 'r').length !== 1) throw new Error(`Lexique : il faut un radical dans « ${line} »`);
		}
		return { tier, word, alts };
	});
}

function parseBases(lines) {
	return lines.map((line) => {
		const parts = line.split('|').map((p) => p.trim());
		return {
			tier: Number(parts[0]),
			base: parts[1],
			valid: parts[2].split(/\s+/).map((x) => {
				const [p, w] = x.split(':');
				return { prefix: p, word: w };
			}),
			wrong: parts[3].split(/\s+/).filter(Boolean)
		};
	});
}

const LEX = {
	families: parseFamilies(D.FAMILIES),
	contraires: parseContraires(D.CONTRAIRES),
	suffixes: parseSuffixes(D.SUFFIXES),
	prefixSets: parsePrefixSets(D.PREFIX_SETS),
	decoupes: parseDecoupes(D.DECOUPES || []),
	bases: parseBases(D.BASES || [])
};

// Familles « voisines » : le piège de l'une est un mot de l'autre (jour / jeu,
// cheval / cheveu, fermer / former…). Les exercices de tri les mélangent.
(function linkNeighbors() {
	const owner = new Map();
	for (const f of LEX.families) for (const w of f.all) owner.set(norm(w), f);
	for (const f of LEX.families) {
		f.neighbors = [];
		for (const t of f.traps) {
			const o = owner.get(norm(t.w));
			if (o && o !== f && !f.neighbors.includes(o)) f.neighbors.push(o);
		}
	}
})();

// ────────────────────────────────────────────────────────────────────────────
// Tirage au sort
// ────────────────────────────────────────────────────────────────────────────

/** Palier du vocabulaire : 1 jusqu'au CE2, 2 au CM1, 3 à partir du CM2. */
function vocabTier(grade) {
	if (['CP', 'CE1', 'CE2'].includes(grade)) return 1;
	if (grade === 'CM1') return 2;
	return 3;
}

function shuffle(arr, rng) {
	const r = rng || Math.random;
	const a = arr.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1));
		const t = a[i];
		a[i] = a[j];
		a[j] = t;
	}
	return a;
}

/**
 * Ordre de tirage : d'abord ce que l'élève n'a pas vu récemment, et au moins
 * la moitié au palier de son niveau (le reste peut venir des paliers d'avant).
 *   key(item) : identifiant pour « déjà vu » (recent : Set)
 */
function drawOrder(pool, tier, recent, key, rng) {
	const fresh = (list) => {
		const s = shuffle(list, rng);
		if (!recent || !recent.size) return s;
		return s.filter((x) => !recent.has(key(x))).concat(s.filter((x) => recent.has(key(x))));
	};
	const cur = fresh(pool.filter((x) => x.tier === tier));
	const low = fresh(pool.filter((x) => x.tier < tier));
	// Alterne palier courant / paliers d'avant, en commençant par le courant.
	const out = [];
	while (cur.length || low.length) {
		if (cur.length) out.push(cur.shift());
		if (low.length) out.push(low.shift());
	}
	return out;
}

/** Prend n éléments de l'ordre de tirage (moins si la liste est trop courte : pas de doublon). */
function take(order, n) {
	return order.slice(0, n);
}

// ────────────────────────────────────────────────────────────────────────────
// Explications
// ────────────────────────────────────────────────────────────────────────────

function contraireExplanation(base, ans) {
	const n = ans.toLowerCase();
	const p = n.endsWith(base.toLowerCase()) ? n.slice(0, n.length - base.length) : '';
	const arrow = `${base} → ${ans}`;
	switch (p) {
		case 'in':
			return `On ajoute le préfixe in- : ${arrow}.`;
		case 'im':
			return `Devant m, b ou p, le préfixe in- devient im- : ${arrow}.`;
		case 'il':
			return `Devant un l, le préfixe in- devient il- : ${arrow}.`;
		case 'ir':
			return `Devant un r, le préfixe in- devient ir- : ${arrow}.`;
		case 'dé':
			return `On ajoute le préfixe dé- : ${arrow}.`;
		case 'dés':
			return `Devant une voyelle ou un h, le préfixe dé- devient dés- : ${arrow}.`;
		case 'dis':
			return `On ajoute le préfixe dis- : ${arrow}.`;
		case 'mal':
			return `On ajoute le préfixe mal- : ${arrow}.`;
		case 'mé':
		case 'més':
			return `On ajoute le préfixe mé- (més- devant une voyelle) : ${arrow}.`;
		default:
			return `Le contraire de « ${base} » est « ${ans} ».`;
	}
}

const ADJ_SUFFIXES = ['estre', 'âtre', 'able', 'ible', 'ique', 'eux', 'al', 'el', 'if', 'in'];

function suffixeExplanation(it) {
	if (it.note) return it.note;
	const ans = it.answers[0];
	const arrow = `${it.base} → ${ans}`;
	if (it.target === 'adjectif') {
		const suf = ADJ_SUFFIXES.find((s) => ans.endsWith(s));
		return suf ? `On forme l'adjectif avec le suffixe \u2011${suf} : ${arrow}.` : `L'adjectif est « ${ans} ».`;
	}
	if (ans.endsWith('amment')) return `Un adjectif en -ant donne un adverbe en -amment : ${arrow}.`;
	if (ans.endsWith('emment')) return `Un adjectif en -ent donne un adverbe en -emment : ${arrow}.`;
	if (ans === `${it.base}ment` && /[aeiouéy]$/.test(it.base)) {
		return `Après une voyelle, on ajoute directement -ment, sans e : ${arrow}.`;
	}
	return `On part de l'adjectif au féminin et on ajoute -ment : ${arrow}.`;
}

// ────────────────────────────────────────────────────────────────────────────
// Générateurs
// ────────────────────────────────────────────────────────────────────────────

const CONSIGNES = {
	vocab_intrus: "Dans chaque liste, trouve l'intrus : le mot qui n'est pas de la même famille que les autres.",
	vocab_prefixe: "Dans chaque liste, trouve l'intrus : le mot qui n'a pas de préfixe.",
	vocab_tableau: 'Complète le tableau avec des mots de la même famille que le mot donné.',
	vocab_contraire: 'Forme le contraire de chaque mot avec un préfixe.',
	vocab_suffixe: 'Forme le mot demandé en ajoutant un suffixe.',
	vocab_decoupe: 'Découpe chaque mot : sépare le préfixe et le suffixe du radical. Touche entre deux lettres pour couper.',
	vocab_prefixes: 'Pour chaque mot, coche les préfixes qui forment un vrai mot, et rien que ceux-là.'
};

/** Bornes du nombre de questions demandé, selon l'exercice. */
const COUNT_RANGE = {
	vocab_intrus: [3, 15],
	vocab_prefixe: [3, 15],
	vocab_groupes: [8, 16],
	vocab_tableau: [3, 10],
	vocab_contraire: [3, 20],
	vocab_suffixe: [3, 20],
	vocab_decoupe: [4, 20],
	vocab_prefixes: [2, 8]
};

function clampCount(generator, n) {
	const r = COUNT_RANGE[generator] || [3, 20];
	return Math.max(r[0], Math.min(r[1], Math.round(Number(n) || r[0])));
}

function genIntrus(n, tier, recent, rng) {
	const pool = LEX.families.filter((f) => f.tier <= tier && f.all.length >= 4 && f.traps.length);
	const fams = take(drawOrder(pool, tier, recent, (f) => f.head, rng), n);
	return fams.map((f, i) => {
		const trap = shuffle(f.traps, rng)[0];
		const words = shuffle(shuffle(f.all, rng).slice(0, 4).concat([trap.w]), rng);
		return {
			position: i + 1,
			kind: 'intrus',
			words,
			correct: trap.w,
			family: f.head,
			explanation: `« ${trap.w} »${trap.why ? ` (${trap.why})` : ''} ressemble aux autres mots, mais n'est pas de la famille de « ${f.head} ».`
		};
	});
}

function genPrefixe(n, tier, recent, rng) {
	const sets = LEX.prefixSets.filter((s) => s.tier <= tier);
	// Une question par mot sans préfixe (« intrus ») : on ne le repose pas tant qu'il en reste.
	const cands = [];
	for (const s of sets) for (const x of s.intrus) cands.push({ set: s, intrus: x, tier: s.tier });
	// Puis on alterne les préfixes (re-, in-, dé-…) d'une question à l'autre.
	const bySet = new Map();
	for (const c of drawOrder(cands, tier, recent, (c) => c.intrus.w, rng)) {
		if (!bySet.has(c.set)) bySet.set(c.set, []);
		bySet.get(c.set).push(c);
	}
	const lanes = [...bySet.values()];
	const rr = [];
	while (lanes.some((l) => l.length)) for (const l of lanes) if (l.length) rr.push(l.shift());
	const picks = take(rr, n);
	return picks.map((c, i) => {
		const withP = shuffle(c.set.words, rng).slice(0, 3);
		const words = shuffle(withP.map((w) => w.w).concat([c.intrus.w]), rng);
		const others = withP.map((w) => `${w.w} (${w.base})`).join(', ');
		return {
			position: i + 1,
			kind: 'intrus',
			words,
			correct: c.intrus.w,
			family: c.set.prefix,
			explanation: `« ${c.intrus.w} »${c.intrus.why ? ` (${c.intrus.why})` : ''} n'a pas de préfixe : si on enlève le début, il ne reste pas un mot de la même famille. Les autres sont formés avec ${c.set.prefix} : ${others}.`
		};
	});
}

function genGroupes(n, tier, recent, rng) {
	n = clampCount('vocab_groupes', n);
	const k = n <= 9 ? 2 : n <= 13 ? 3 : 4;
	const sizes = [];
	for (let i = 0; i < k; i++) sizes.push(Math.floor(n / k) + (i < n % k ? 1 : 0));
	const minSize = Math.max(...sizes);
	const pool = LEX.families.filter((f) => f.tier <= tier && f.all.length >= minSize);
	const order = drawOrder(pool, tier, recent, (f) => f.head, rng);
	const chosen = [];
	const r = rng || Math.random;
	// Une fois sur deux, deux familles qui se ressemblent (fermer / former…).
	if (r() < 0.5) {
		const withN = order.find((f) => f.neighbors.some((o) => pool.includes(o)));
		if (withN) {
			chosen.push(withN);
			chosen.push(shuffle(withN.neighbors.filter((o) => pool.includes(o)), rng)[0]);
		}
	}
	for (const f of order) {
		if (chosen.length >= k) break;
		if (!chosen.includes(f)) chosen.push(f);
	}
	const words = [];
	chosen.slice(0, k).forEach((f, i) => {
		// La tête de la famille est toujours là, pour que la famille soit reconnaissable.
		const others = shuffle(f.all.filter((w) => w !== f.head), rng).slice(0, sizes[i] - 1);
		for (const w of [f.head].concat(others)) words.push({ word: w, family: f.head });
	});
	const blanks = shuffle(words, rng).map((x, i) => ({
		position: i + 1,
		kind: 'tri',
		word: x.word,
		family: x.family,
		correct: x.family
	}));
	return { blanks, extra: { groups: k }, text: `Range les mots par familles : il y a ${k} familles. Choisis une couleur, puis touche les mots de cette famille.` };
}

function genTableau(n, tier, recent, rng) {
	n = clampCount('vocab_tableau', n);
	const four = LEX.families.filter((f) => f.tier <= tier && f.byNature.n.length && f.byNature.v.length && f.byNature.a.length && f.byNature.d.length);
	const cols = tier >= 3 && four.length >= n ? ['n', 'v', 'a', 'd'] : ['n', 'v', 'a'];
	const pool = LEX.families.filter((f) => f.tier <= tier && cols.every((c) => f.byNature[c].length));
	const fams = take(drawOrder(pool, tier, recent, (f) => f.head, rng), n);
	const blanks = [];
	fams.forEach((f, r) => {
		// Mot donné : une nature dont le mot n'est pas déjà une réponse d'une autre colonne (calme…).
		const choices = shuffle(cols, rng);
		const given =
			choices.find((c) => !cols.some((o) => o !== c && f.byNature[o].some((w) => norm(w) === norm(f.byNature[c][0])))) ||
			choices[0];
		const base = f.byNature[given][0];
		for (const c of cols) {
			if (c === given) continue;
			blanks.push({
				position: blanks.length + 1,
				kind: 'tableau',
				row: r + 1,
				base,
				base_nature: NATURES[given],
				nature: NATURES[c],
				correct: f.byNature[c][0],
				accepted: f.byNature[c].slice(),
				family: f.head,
				category: NATURES[c]
			});
		}
	});
	return { blanks, extra: { columns: cols.map((c) => NATURES[c]) } };
}

function genDerive(list, n, tier, recent, rng) {
	const pool = list.filter((x) => x.tier <= tier);
	const items = take(drawOrder(pool, tier, recent, (x) => x.base, rng), n);
	return items.map((it, i) => ({
		position: i + 1,
		kind: 'derive',
		target: it.target,
		base: it.base,
		from_noun: it.fromNoun || undefined,
		correct: it.answers[0],
		accepted: it.answers.slice(),
		options: [it.answers[0]].concat(it.wrong.slice(0, 2)),
		explanation: it.target === 'contraire' ? contraireExplanation(it.base, it.answers[0]) : suffixeExplanation(it),
		category: TARGET_LABELS[it.target]
	}));
}

/** « in|vis|ible » à partir des morceaux. */
const joinParts = (alt) => alt.map((x) => x.s).join('|');
const structureOf = (alt) => alt.map((x) => PART_NAMES[x.t]).join(' + ');

function decoupeExplanation(it) {
	const a = it.alts[0];
	const bits = a.map((x) =>
		x.t === 'p' ? `${x.s}\u2011 est un préfixe` : x.t === 's' ? `\u2011${x.s} est un suffixe` : `« ${x.s} » est le radical`
	);
	let out = `${it.word} = ${a.map((x) => x.s).join(' + ')} : ${bits.join(', ')}.`;
	if (it.alts.length > 1) out += ` On accepte aussi : ${it.alts.slice(1).map((x) => x.map((y) => y.s).join(' | ')).join(' ; ')}.`;
	return out;
}

function genDecoupe(n, tier, recent, rng) {
	const pool = LEX.decoupes.filter((x) => x.tier <= tier);
	const items = take(drawOrder(pool, tier, recent, (x) => x.word, rng), n);
	return items.map((it, i) => {
		const a = it.alts[0];
		const hasP = a.some((x) => x.t === 'p');
		const hasS = a.some((x) => x.t === 's');
		return {
			position: i + 1,
			kind: 'decoupe',
			word: it.word,
			correct: joinParts(a),
			accepted: it.alts.map(joinParts),
			structure: structureOf(a),
			explanation: decoupeExplanation(it),
			category: hasP && hasS ? 'préfixe et suffixe' : hasP ? 'préfixe' : 'suffixe'
		};
	});
}

/** 6 préfixes par mot de base : 2 à 4 qui forment un vrai mot, les autres non. */
function genPrefixes(n, tier, recent, rng) {
	const r = rng || Math.random;
	const pool = LEX.bases.filter((x) => x.tier <= tier);
	const bases = take(drawOrder(pool, tier, recent, (x) => x.base, rng), n);
	const blanks = [];
	bases.forEach((b, row) => {
		const v = Math.max(6 - b.wrong.length, Math.min(b.valid.length, 2 + Math.floor(r() * 3)));
		const good = shuffle(b.valid, rng).slice(0, v);
		const bad = shuffle(b.wrong, rng).slice(0, 6 - good.length);
		const opts = shuffle(
			good.map((g) => ({ prefix: g.prefix, word: g.word, ok: true })).concat(bad.map((p) => ({ prefix: p, word: p + b.base, ok: false }))),
			rng
		);
		for (const o of opts) {
			blanks.push({
				position: blanks.length + 1,
				kind: 'choix',
				row: row + 1,
				base: b.base,
				prefix: o.prefix,
				word: o.word,
				correct: o.ok ? 'oui' : 'non',
				explanation: o.ok ? `${o.prefix}\u2011 + ${b.base} = ${o.word}.` : `« ${o.word} » n'existe pas.`
			});
		}
	});
	return blanks;
}

/** Réponse de découpage normalisée : « in|connu » (morceaux non vides, lettres du mot). */
function normCuts(given, word) {
	const parts = String(given == null ? '' : given)
		.split('|')
		.map((x) => x.trim())
		.filter(Boolean);
	if (parts.length < 2 || parts.join('') !== word) return '';
	return parts.join('|');
}

/**
 * Génère un exercice.
 *   req : { grade_level, num_blanks }
 *   ctx : { recent: Set de mots déjà vus (têtes de familles, mots de base) }
 * Renvoie { text, blanks, extra }.
 */
function generate(rule, req, ctx, rng) {
	const gen = rule.config && rule.config.generator;
	const tier = vocabTier(req.grade_level);
	const n = clampCount(gen, req.num_blanks);
	const recent = ctx && ctx.recent;
	if (gen === 'vocab_intrus') return { text: CONSIGNES[gen], blanks: genIntrus(n, tier, recent, rng), extra: null };
	if (gen === 'vocab_prefixe') return { text: CONSIGNES[gen], blanks: genPrefixe(n, tier, recent, rng), extra: null };
	if (gen === 'vocab_groupes') return genGroupes(n, tier, recent, rng);
	if (gen === 'vocab_tableau') {
		const t = genTableau(n, tier, recent, rng);
		return { text: CONSIGNES[gen], blanks: t.blanks, extra: t.extra };
	}
	if (gen === 'vocab_contraire') return { text: CONSIGNES[gen], blanks: genDerive(LEX.contraires, n, tier, recent, rng), extra: null };
	if (gen === 'vocab_suffixe') return { text: CONSIGNES[gen], blanks: genDerive(LEX.suffixes, n, tier, recent, rng), extra: null };
	if (gen === 'vocab_decoupe') return { text: CONSIGNES[gen], blanks: genDecoupe(n, tier, recent, rng), extra: null };
	if (gen === 'vocab_prefixes') return { text: CONSIGNES[gen], blanks: genPrefixes(n, tier, recent, rng), extra: null };
	throw new Error(`Générateur de vocabulaire inconnu : ${gen}`);
}

/** Mots « vus » d'un exercice déjà fait (pour varier les tirages suivants). */
function seenKeys(blanks) {
	const out = [];
	for (const b of Array.isArray(blanks) ? blanks : []) {
		if (!b) continue;
		if (b.kind === 'intrus' && b.family && /-$/.test(b.family)) out.push(b.correct);
		else if (b.kind === 'decoupe') out.push(b.word);
		else if (b.family) out.push(b.family);
		else if (b.base) out.push(b.base);
	}
	return out;
}

// ────────────────────────────────────────────────────────────────────────────
// Correction
// ────────────────────────────────────────────────────────────────────────────

/** Meilleure correspondance couleur de l'élève → famille (familles sans nom). */
function bestMapping(blanks, responses) {
	const labels = [];
	const fams = [];
	const count = {};
	for (const b of blanks) {
		const l = clean(responses[String(b.position)]);
		if (!fams.includes(b.family)) fams.push(b.family);
		if (!l) continue;
		if (!labels.includes(l)) labels.push(l);
		count[`${l}|${b.family}`] = (count[`${l}|${b.family}`] || 0) + 1;
	}
	let best = { score: -1, map: {} };
	const used = new Set();
	const map = {};
	(function rec(i, score) {
		if (i === labels.length) {
			if (score > best.score) best = { score, map: Object.assign({}, map) };
			return;
		}
		// Une couleur peut ne correspondre à aucune famille (plus de couleurs que de familles).
		rec(i + 1, score);
		for (const f of fams) {
			if (used.has(f)) continue;
			used.add(f);
			map[labels[i]] = f;
			rec(i + 1, score + (count[`${labels[i]}|${f}`] || 0));
			delete map[labels[i]];
			used.delete(f);
		}
	})(0, 0);
	return best.map;
}

const matches = (given, list) => list.some((w) => norm(w) === norm(given));
const accentOnly = (given, list) => list.find((w) => bare(w) === bare(given) && norm(w) !== norm(given));

/** Jugement de l'IA pour les mots du tableau absents du lexique ; { position: { ok, feedback } }. */
function llmJudge(cfg, pending, gradeLevel) {
	const g = require(`${__hooks}/lib/gram.js`);
	const list = pending
		.map(
			(p) =>
				`#${p.position}
- mot donné : ${p.base} (${p.base_nature})
- mot demandé : un ${p.nature} de la même famille
- exemples de bonnes réponses : ${p.accepted.join(', ')}
- réponse de l'élève : ${p.given}`
		)
		.join('\n\n');
	const userPrompt = `Tu corriges un exercice de vocabulaire (familles de mots) fait par un élève de niveau ${gradeLevel}.

${list}

Une réponse est CORRECTE si :
- c'est un vrai mot français, bien orthographié (accents compris) ;
- c'est un mot de la nature demandée (nom, verbe à l'infinitif, adjectif, adverbe) ;
- il est de la même famille que le mot donné : même radical et sens lié (pas seulement une ressemblance).

Pour chaque réponse, écris un retour très court (1 phrase), bienveillant, qui tutoie l'élève. Texte brut, sans Markdown.

Réponds UNIQUEMENT en appelant le tool submit_grades.`;
	const tools = [
		{
			type: 'function',
			function: {
				name: 'submit_grades',
				description: 'Soumet la correction de chaque réponse.',
				parameters: {
					type: 'object',
					required: ['grades'],
					properties: {
						grades: {
							type: 'array',
							items: {
								type: 'object',
								required: ['position', 'ok', 'feedback'],
								properties: {
									position: { type: 'integer' },
									ok: { type: 'boolean' },
									feedback: { type: 'string' }
								}
							}
						}
					}
				}
			}
		}
	];
	const json = g.chatCompletion(
		cfg,
		{
			messages: [
				{ role: 'system', content: 'Tu es un professeur des écoles juste et précis : tu ne valides que les mots réellement corrects.' },
				{ role: 'user', content: userPrompt }
			],
			tools,
			tool_choice: { type: 'function', function: { name: 'submit_grades' } },
			temperature: 0,
			max_tokens: 1500
		},
		cfg.timeoutGenerate
	);
	const out = g.parseToolCall(json);
	const res = {};
	for (const gr of (out && out.grades) || []) {
		if (gr && Number.isInteger(gr.position) && typeof gr.ok === 'boolean') {
			res[gr.position] = { ok: gr.ok, feedback: clean(gr.feedback).replace(/\*\*|__/g, '').slice(0, 300) };
		}
	}
	return res;
}

/**
 * Note un exercice de vocabulaire.
 *   writing : mode difficile (contraire, suffixe : mot écrit au lieu du QCM)
 *   cfg     : config LLM (null : pas de jugement par l'IA)
 */
function gradeVocab(exercise, responses, writing, cfg, logger) {
	const blanks = (Array.isArray(exercise.blanks) ? exercise.blanks : []).slice().sort((a, b) => a.position - b.position);
	const per_blank = [];
	const per_cat = {};
	const pending = [];
	const tri = blanks.filter((b) => b.kind === 'tri');
	const map = tri.length ? bestMapping(tri, responses) : {};

	for (const b of blanks) {
		const key = String(b.position);
		const given = clean(responses[key]);
		const entry = { position: b.position, kind: b.kind, given: given || null, correct: b.correct, ok: false };

		if (b.kind === 'intrus') {
			entry.ok = !!given && norm(given) === norm(b.correct);
			entry.context = b.words.join(' – ');
			entry.explanation = b.explanation || '';
		} else if (b.kind === 'tri') {
			entry.ok = !!given && map[given] === b.family;
			entry.context = b.word;
			entry.explanation = `« ${b.word} » est de la famille de « ${b.family} ».`;
		} else if (b.kind === 'tableau') {
			entry.context = `${b.base} → ${b.nature}`;
			const acc = Array.isArray(b.accepted) && b.accepted.length ? b.accepted : [b.correct];
			entry.explanation = `Réponses possibles : ${acc.join(', ')}.`;
			if (!given) {
				// pas de réponse : faux
			} else if (matches(given, acc)) {
				entry.ok = true;
				entry.judged_by = 'rules';
			} else if (accentOnly(given, acc)) {
				entry.feedback = `Attention à l'orthographe : on écrit « ${accentOnly(given, acc)} ».`;
				entry.judged_by = 'rules';
			} else if (norm(given) === norm(b.base)) {
				entry.feedback = 'Tu as recopié le mot donné : il faut un autre mot de la même famille.';
				entry.judged_by = 'rules';
			} else {
				pending.push({ entry, position: b.position, given, base: b.base, base_nature: b.base_nature, nature: b.nature, accepted: acc });
			}
		} else if (b.kind === 'decoupe') {
			const cut = normCuts(given, b.word);
			entry.given = cut || null;
			entry.context = b.word;
			entry.explanation = b.explanation || '';
			const acc = Array.isArray(b.accepted) && b.accepted.length ? b.accepted : [b.correct];
			entry.ok = !!cut && acc.includes(cut);
		} else if (b.kind === 'choix') {
			entry.given = given === 'oui' || given === 'non' ? given : null;
			entry.context = `${b.prefix}- + ${b.base}`;
			entry.explanation = b.explanation || '';
			entry.ok = entry.given === b.correct;
		} else {
			// derive : contraire / suffixe
			const acc = Array.isArray(b.accepted) && b.accepted.length ? b.accepted : [b.correct];
			entry.context = `${b.base} → ${TARGET_LABELS[b.target] || b.target}`;
			entry.explanation = b.explanation || '';
			entry.ok = !!given && matches(given, acc);
			if (writing && given && !entry.ok) {
				const near = accentOnly(given, acc);
				if (near) entry.feedback = `Attention aux accents : on écrit « ${near} ».`;
			}
		}
		per_blank.push(entry);
		const cat = b.category;
		if (cat) {
			per_cat[cat] = per_cat[cat] || { _entries: [] };
			per_cat[cat]._entries.push(entry);
		}
	}

	if (pending.length) {
		let judged = {};
		let failure = '';
		if (cfg && cfg.apiKey) {
			try {
				judged = llmJudge(cfg, pending, exercise.grade_level || '');
			} catch (err) {
				failure = String((err && err.message) || err);
			}
		} else {
			failure = 'LLM non configuré';
		}
		if (failure && logger) logger.warn('Correction IA du tableau échouée', 'error', failure);
		for (const p of pending) {
			const j = judged[p.position];
			if (j) {
				p.entry.ok = j.ok;
				p.entry.feedback = j.feedback;
				p.entry.judged_by = 'ia';
			} else {
				p.entry.ok = false;
				p.entry.uncertain = true;
				p.entry.judged_by = 'none';
				p.entry.feedback = "La correction automatique n'a pas pu vérifier ce mot : compare-le avec les réponses possibles.";
			}
		}
	}

	let score = 0;
	for (const e of per_blank) if (e.ok) score++;
	// Détail dans l'ordre du tableau (nom, verbe, adjectif, adverbe), puis le reste.
	const ORDER = ['nom', 'verbe', 'adjectif', 'adverbe', 'contraire', 'adverbe en -ment', 'préfixe', 'suffixe', 'préfixe et suffixe'];
	const cats = Object.keys(per_cat).sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
	const breakdown = {};
	for (const cat of cats) {
		const es = per_cat[cat]._entries;
		breakdown[cat] = { ok: es.filter((e) => e.ok).length, total: es.length };
	}
	const total = per_blank.length;
	const ratio = total ? score / total : 0;
	return {
		score,
		score_total: total,
		per_blank,
		per_rule_breakdown: { [exercise.rule]: { ok: score, total } },
		per_group_breakdown: cats.length > 1 ? breakdown : {},
		suggested_next_rule_id: ratio < 0.8 ? exercise.rule : null
	};
}

/**
 * Sujet sans réponses (évaluations). rng : mélange propre à l'élève.
 *   writing : mode difficile (contraire / suffixe écrits ; découpage sans indice)
 */
function publicItems(blanks, writing, rng) {
	return blanks.map((b) => {
		if (b.kind === 'intrus') return { position: b.position, kind: b.kind, words: shuffle(b.words || [], rng) };
		if (b.kind === 'tri') return { position: b.position, kind: b.kind, word: b.word };
		if (b.kind === 'tableau') {
			return { position: b.position, kind: b.kind, row: b.row, base: b.base, base_nature: b.base_nature, nature: b.nature };
		}
		if (b.kind === 'decoupe') {
			// Mode difficile : on ne dit pas s'il y a un préfixe, un suffixe ou les deux.
			const it = { position: b.position, kind: b.kind, word: b.word };
			if (!writing) it.structure = b.structure;
			return it;
		}
		if (b.kind === 'choix') return { position: b.position, kind: b.kind, row: b.row, base: b.base, prefix: b.prefix };
		const it = { position: b.position, kind: 'derive', target: b.target, base: b.base };
		if (b.from_noun) it.from_noun = true;
		if (!writing) it.options = shuffle(b.options || [], rng);
		return it;
	});
}

module.exports = {
	LEX,
	NATURES,
	TARGET_LABELS,
	COUNT_RANGE,
	vocabTier,
	norm,
	bare,
	clampCount,
	generate,
	seenKeys,
	bestMapping,
	gradeVocab,
	publicItems,
	contraireExplanation,
	suffixeExplanation,
	normCuts
};
