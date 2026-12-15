// Générateurs et correction des types d'exercices « qcm » et « free_text ».
// (Le type historique « multiple_choice » reste dans lib/gram.js.)
//
// Principe : dès que c'est possible, la bonne réponse est calculée par le
// serveur (conjugueur, liste de verbes, contrôles) et pas laissée au LLM.

const g = require(`${__hooks}/lib/gram.js`);
const conj = require(`${__hooks}/lib/conjugaison.js`);
const temps = require(`${__hooks}/lib/temps.js`);

// ────────────────────────────────────────────────────────────────────────────
// Utilitaires
// ────────────────────────────────────────────────────────────────────────────

function shuffle(arr) {
	const a = arr.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const t = a[i];
		a[i] = a[j];
		a[j] = t;
	}
	return a;
}

/**
 * Tire n éléments sans répétition tant que possible, puis recommence.
 * recent (optionnel) : Map élément → rang de l'exercice où l'élève l'a vu
 * (0 = le plus récent). On tire d'abord ce qu'il n'a pas vu récemment, puis
 * ce qu'il a vu il y a le plus longtemps.
 */
function drawN(pool, n, recent) {
	const order = () => {
		if (!recent || !recent.size) return shuffle(pool);
		const fresh = shuffle(pool.filter((v) => !recent.has(v)));
		const stale = shuffle(pool.filter((v) => recent.has(v))).sort((a, b) => recent.get(b) - recent.get(a));
		return fresh.concat(stale);
	};
	const out = [];
	let bag = [];
	while (out.length < n) {
		if (bag.length === 0) bag = order();
		out.push(bag.shift());
	}
	return out;
}

/**
 * Verbes des derniers exercices de l'élève → Map verbe → rang (0 = exercice
 * le plus récent). lists : [[verbes de l'exercice le plus récent], …].
 */
function recencyMap(lists) {
	const m = new Map();
	(Array.isArray(lists) ? lists : []).forEach((verbs, rank) => {
		for (const v of Array.isArray(verbs) ? verbs : []) {
			const k = String(v).trim().toLowerCase();
			if (k && !m.has(k)) m.set(k, rank);
		}
	});
	return m;
}

/** Répartit n tirages selon des poids { clé: poids } (arrondi, total exact). */
function spread(n, weights) {
	const keys = Object.keys(weights);
	const total = keys.reduce((s, k) => s + weights[k], 0);
	const counts = {};
	let used = 0;
	for (const k of keys) {
		counts[k] = Math.floor((n * weights[k]) / total);
		used += counts[k];
	}
	const order = shuffle(keys);
	for (let i = 0; used < n; i++, used++) counts[order[i % order.length]]++;
	return counts;
}

/**
 * Tire n verbes d'un réservoir { difficulté: [verbes] } selon le palier du
 * niveau scolaire (mélange de difficultés défini dans conj.TIER_MIX).
 */
function drawLeveled(poolByDiff, n, tier, recent) {
	const mix = conj.TIER_MIX[tier] || conj.TIER_MIX[2];
	const weights = {};
	for (const d of Object.keys(mix)) if (poolByDiff[d] && poolByDiff[d].length) weights[d] = mix[d];
	if (!Object.keys(weights).length) weights[Object.keys(poolByDiff)[0]] = 1;
	const counts = spread(n, weights);
	let out = [];
	for (const d of Object.keys(counts)) out = out.concat(drawN(poolByDiff[d], counts[d], recent));
	return out;
}

function config(rule) {
	return rule.config && typeof rule.config === 'object' ? rule.config : {};
}

/** Contenu entre [[ ]] (une seule fois), ou null. */
function highlighted(prompt) {
	const m = String(prompt).match(/\[\[([^\]]+)\]\]/g);
	if (!m || m.length !== 1) return null;
	return m[0].slice(2, -2).trim();
}

function stripMarkers(s) {
	return String(s).replace(/\[\[|\]\]/g, '');
}

// ────────────────────────────────────────────────────────────────────────────
// QCM « Groupe d'un verbe » — sans LLM
// ────────────────────────────────────────────────────────────────────────────

const GROUP_LABELS = { 1: '1er groupe', 2: '2e groupe', 3: '3e groupe' };

function groupExplanation(verb, group) {
	if (group === 1) return `« ${verb} » se termine par -er : 1er groupe.`;
	const refl = /^(s'|se )/.test(verb) ? 'nous ' : '';
	const nous = conj.conjugatePerson(verb, '1p');
	if (group === 2) return `« ${verb} » se termine par -ir et fait « nous ${refl}${nous[0]} » : 2e groupe.`;
	if (verb === 'aller') return '« aller » se termine par -er, mais c\'est l\'exception : 3e groupe.';
	if (verb.endsWith('ir') && !verb.endsWith('oir')) {
		return `« ${verb} » se termine par -ir mais fait « nous ${refl}${nous[0]} » (pas de -issons) : 3e groupe.`;
	}
	const ending = verb.endsWith('oir') ? '-oir' : verb.endsWith('re') ? '-re' : `-${verb.slice(-2)}`;
	return `« ${verb} » se termine par ${ending} : 3e groupe.`;
}

const SUBJECTS = { '1s': ['je'], '2s': ['tu'], '3s': ['il', 'elle', 'on'], '1p': ['nous'], '2p': ['vous'], '3p': ['ils', 'elles'] };
const REFLEXIVE = { '1s': 'me', '2s': 'te', '3s': 'se', '1p': 'nous', '2p': 'vous', '3p': 'se' };
// Voyelle ou h muet (« j'habite »), pas h aspiré (« je hais »).
const startsWithVowel = (w) => conj.elidesBefore(w);

function pickOne(arr) {
	return arr[Math.floor(Math.random() * arr.length)];
}

/** « je » + « me/te/se » élidés devant une voyelle (pas devant h : haïr, h aspiré). */
function joinElided(word, next) {
	return (word === 'je' || word === 'me' || word === 'te' || word === 'se') && startsWithVowel(next)
		? `${word.slice(0, -1)}'`
		: `${word} `;
}

/**
 * Phrase sans IA : sujet + [[forme conjuguée]] + complément écrit à la main
 * (conj.GROUP_SENTENCES). Retourne { sentence, form } ou null.
 */
function buildGroupSentence(verb, person) {
	const entry = conj.GROUP_SENTENCES[verb];
	if (!entry) return null;
	const comp = typeof entry === 'string' ? entry : entry.c;
	const forms = conj.conjugatePerson(verb, person);
	if (!forms) return null;
	const form = forms[0];
	// Verbes à sujet inanimé (mûrir, fleurir…) : « il / elle », pas « on ».
	const restricted = typeof entry === 'object' && Array.isArray(entry.p);
	const subject = pickOne(SUBJECTS[person].filter((x) => !(restricted && x === 'on')));
	let s = '';
	if (/^(s'|se )/.test(verb)) {
		// « je m'assieds », « il s'évanouit », « nous nous asseyons »
		const refl = REFLEXIVE[person];
		s = joinElided(subject, refl) + joinElided(refl, form);
	} else {
		s = joinElided(subject, form);
	}
	const sentence = `${s}[[${form}]] ${comp}.`;
	return { sentence: sentence.charAt(0).toUpperCase() + sentence.slice(1), form };
}

function allowedPersons(verb) {
	const entry = conj.GROUP_SENTENCES[verb];
	return entry && typeof entry === 'object' && Array.isArray(entry.p) ? entry.p : conj.PERSONS;
}

function generateVerbGroups(numItems, grade, recent) {
	const pools = conj.POOLS.groups;
	const tier = conj.levelTier(grade);
	// À peu près un tiers par groupe ; difficulté des verbes selon le niveau.
	const counts = spread(numItems, { 1: 1, 2: 1, 3: 1 });
	let verbs = [];
	for (const k of Object.keys(counts)) {
		verbs = verbs.concat(drawLeveled(pools[k], counts[k], tier, recent).map((v) => ({ verb: v, group: Number(k) })));
	}
	// « aller » est LE piège (dès le CE2) : on le met souvent s'il y a de la place.
	// … mais moins souvent si l'élève vient de l'avoir.
	const allerChance = recent && recent.has('aller') ? 0.2 : 0.6;
	if (numItems >= 6 && !verbs.some((v) => v.verb === 'aller') && Math.random() < allerChance) {
		const i = verbs.findIndex((v) => v.group === 3);
		if (i >= 0) verbs[i] = { verb: 'aller', group: 3 };
	}
	verbs = shuffle(verbs);

	// À partir du CM2 : une partie des verbes est conjuguée dans une phrase,
	// l'élève doit d'abord retrouver l'infinitif.
	const nConj = Math.round(numItems * conj.conjugatedShare(grade));
	const conjIdx = new Set(shuffle(verbs.map((_, i) => i)).slice(0, nConj));

	const blanks = verbs.map((v, i) => {
		const base = {
			position: i + 1,
			prompt: v.verb,
			correct: GROUP_LABELS[v.group],
			explanation: groupExplanation(v.verb, v.group),
			category: GROUP_LABELS[v.group]
		};
		if (!conjIdx.has(i)) return base;
		const built = buildGroupSentence(v.verb, pickOne(allowedPersons(v.verb)));
		if (!built) return base;
		return {
			...base,
			prompt: built.sentence,
			verb: v.verb,
			explanation: `« ${built.form} » vient du verbe « ${v.verb} ». ${base.explanation}`
		};
	});

	return {
		text:
			nConj > 0
				? "Pour chaque verbe, indique son groupe. Quand le verbe est conjugué dans une phrase, retrouve d'abord son infinitif."
				: 'Pour chaque verbe, indique son groupe.',
		theme: 'Liste de verbes',
		llm_model: 'aucun (liste de verbes)',
		blanks
	};
}

// ────────────────────────────────────────────────────────────────────────────
// Contrôles déterministes des réponses du LLM
// ────────────────────────────────────────────────────────────────────────────

const VENIR_FORMS = new Set(['viens', 'vient', 'venons', 'venez', 'viennent']);
const ALLER_FORMS = new Set(['vais', 'vas', 'va', 'allons', 'allez', 'vont']);
const CLITICS = new Set(['me', 'm', 'te', 't', 'se', 's', 'le', 'la', 'l', 'les', 'lui', 'leur', 'y', 'en', 'nous', 'vous']);
const NEGATIONS = new Set(['ne', 'n', 'pas', 'plus', 'jamais', 'rien', 'point']);

function isInfinitive(w) {
	return !!w && w.length > 2 && /(er|ir|re|oir)$/.test(w);
}

/** Classe le groupe verbal surligné : 'passé proche' | 'futur proche' | 'présent'. */
function classifyProche(segment) {
	const toks = String(segment)
		.toLowerCase()
		.replace(/[’']/g, "' ")
		.replace(/[.,;:!?«»"]/g, ' ')
		.split(/\s+/)
		.map((t) => t.replace(/'$/, ''))
		.filter(Boolean);
	const i = toks.findIndex((t) => VENIR_FORMS.has(t) || ALLER_FORMS.has(t));
	if (i < 0) return 'présent';
	let j = i + 1;
	while (j < toks.length && NEGATIONS.has(toks[j])) j++;
	if (VENIR_FORMS.has(toks[i])) {
		if (toks[j] !== 'de' && toks[j] !== 'd') return 'présent';
		j++;
	}
	while (j < toks.length && CLITICS.has(toks[j])) j++;
	if (!isInfinitive(toks[j])) return 'présent';
	return VENIR_FORMS.has(toks[i]) ? 'passé proche' : 'futur proche';
}

/** Vérifie la cohérence pronom ↔ GNS surligné ; retourne un message ou null. */
function checkPronoun(gns, answer) {
	const raw = String(gns).trim();
	const s = raw.toLowerCase().replace(/[’]/g, "'");
	if (/\bmoi\b/.test(s)) return answer === 'nous' ? null : `« ${raw} » contient « moi » : il faut « nous ».`;
	if (/\btoi\b/.test(s)) return answer === 'vous' ? null : `« ${raw} » contient « toi » : il faut « vous ».`;
	if (answer === 'nous' || answer === 'vous') return `« ${answer} » sans « moi » / « toi » dans le sujet « ${raw} ».`;
	if (/^(je|tu|il|elle|on|nous|vous|ils|elles)\b/.test(s)) return `Le sujet « ${raw} » est déjà un pronom.`;

	const plural =
		/\set\s/.test(s) ||
		/^(les|des|mes|tes|ses|nos|vos|leurs|ces|plusieurs|quelques|certains|certaines|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|cent|mille|beaucoup|tous|toutes)\b/.test(s);
	const singular = /^(le|la|l'|un|une|mon|ma|ton|ta|son|sa|notre|votre|leur|ce|cet|cette|chaque)\b/.test(s);
	if (plural && (answer === 'il' || answer === 'elle')) return `« ${raw} » est au pluriel.`;
	if (singular && !plural && (answer === 'ils' || answer === 'elles')) return `« ${raw} » est au singulier.`;
	if (!plural) {
		if (/^(la|une|ma|ta|sa|cette)\s/.test(s) && answer !== 'elle') return `« ${raw} » est féminin singulier.`;
		if (/^(le|un|ce|cet)\s/.test(s) && answer !== 'il') return `« ${raw} » est masculin singulier.`;
	}
	return null;
}

// ────────────────────────────────────────────────────────────────────────────
// QCM écrit par le LLM (passé/futur proche, pronoms…)
// ────────────────────────────────────────────────────────────────────────────

function formatQcmExamples(rule) {
	const ex = Array.isArray(rule.examples) ? rule.examples : [];
	if (!ex.length) return '';
	return (
		'\nEXEMPLES (format attendu) :\n' +
		ex
			.map((e) => `- "${e.sentence}" → ${e.answer}${e.rationale ? ` (${e.rationale})` : ''}`)
			.join('\n')
	);
}

// « Retrouver le temps » : temps à faire apparaître (répartis à parts égales).
const TENSE_QCM = {
	1: ['present', 'imparfait', 'futur', 'passe_compose'],
	2: ['present', 'imparfait', 'futur', 'passe_compose', 'passe_simple', 'plus_que_parfait'],
	3: ['present', 'imparfait', 'futur', 'passe_compose', 'passe_simple', 'plus_que_parfait']
};

/** Nombre de phrases par temps : { présent: 3, imparfait: 2, … } (libellés du QCM). */
function tenseQcmPlan(n, grade) {
	const list = TENSE_QCM[conj.levelTier(grade)] || TENSE_QCM[2];
	const counts = spread(n, Object.fromEntries(list.map((t) => [temps.TENSE_LABELS[t], 1])));
	return counts;
}

// Indice pour reconnaître chaque temps (explication calculée, pas écrite par le LLM).
const TENSE_CLUE = {
	present: "c'est le présent : l'action se passe maintenant, le verbe est en un seul mot",
	imparfait: "terminaison de l'imparfait (-ais, -ait, -ions, -iez, -aient) : c'est l'imparfait",
	futur: 'on entend le « r » du futur avant la terminaison (-rai, -ras, -ra, -rons, -rez, -ront) : c\'est le futur',
	conditionnel: 'radical du futur + terminaison de l\'imparfait (-rais, -rait…) : c\'est le conditionnel',
	passe_simple: 'terminaison du passé simple (-a, -èrent, -it, -irent, -ut, -urent…), le temps du récit : c\'est le passé simple',
	passe_compose: 'auxiliaire avoir ou être AU PRÉSENT + participe passé : c\'est le passé composé',
	plus_que_parfait: "auxiliaire avoir ou être À L'IMPARFAIT + participe passé : c'est le plus-que-parfait"
};
const TENSE_BY_LABEL = Object.fromEntries(Object.entries(temps.TENSE_LABELS).map(([k, v]) => [v, k]));

function callQcm(cfg, rule, req, attemptIdx, plan) {
	const c = config(rule);
	const highlightRule = c.highlight
		? c.check === 'tense'
			? "- Dans chaque phrase, mets entre [[ ]] le verbe conjugué EN ENTIER, sans le sujet ni « ne … pas » : un seul mot pour un temps simple (« Elle [[chantera]] »), l'auxiliaire ET le participe passé pour un temps composé (« Nous [[étions partis]] », « Il [[a mangé]] »). Un seul [[ ]] par phrase, et un seul verbe conjugué dans la phrase. Donne aussi l'infinitif de ce verbe (champ verb)."
			: c.check === 'proche'
			? "- Dans chaque phrase, mets entre [[ ]] le verbe conjugué ET, s'il y en a un, l'infinitif qui le suit : « Il [[va partir]] », « Elle [[vient d'arriver]] », « Je [[vais]] à la piscine ». Un seul [[ ]] par phrase, et un seul verbe conjugué dans la phrase."
			: '- Dans chaque phrase, mets entre [[ ]] le groupe nominal sujet COMPLET (déterminant, nom, adjectifs, compléments du nom) : « [[Le chien de mes voisins]] aboie ». Un seul [[ ]] par phrase. Le sujet ne doit jamais être déjà un pronom.'
		: '';
	const specific =
		c.check === 'proche'
			? `- Environ un tiers de phrases par réponse. Les phrases au « présent » doivent être des PIÈGES : « aller » ou « venir de » suivis d'un lieu ou d'un nom (« Il va au marché », « Elle vient de Lyon »), ou un verbe au présent simple.
- La réponse « passé proche » ou « futur proche » doit correspondre exactement à « venir de + infinitif » ou « aller + infinitif ».`
			: c.check === 'pronom'
				? `- Varie les sujets : masculin / féminin, singulier / pluriel, sujets composés (« Léa et Tom », « mes cousins et ma tante » → ils), quelques sujets avec « moi » (→ nous) ou « toi » (→ vous), noms propres, compléments du nom (« le chat des voisins » → il).
- Accorde bien le verbe de la phrase avec le sujet.`
				: c.check === 'tense' && plan
					? `- Répartition EXACTE des réponses : ${Object.entries(plan)
							.filter(([, k]) => k > 0)
							.map(([label, k]) => `${k} au ${label}`)
							.join(', ')}.
- Varie les personnes (je, tu, il, elle, nous, vous, ils, elles, groupes nominaux) et les verbes des trois groupes (être, avoir, aller, faire, prendre, venir, finir, chanter…). Évite les formes qui existent à deux temps : « il finit », « je dis », « tu lis » sont au présent ET au passé simple ; préfère alors le pluriel (« ils finirent ») ou un autre verbe.
- Mets dans la phrase un indice de temps naturel (hier, demain, autrefois, maintenant, ce jour-là…), mais l'élève doit surtout regarder la forme du verbe.`
					: '';
	const retryHint =
		attemptIdx > 0
			? "\n\n⚠️ Ta tentative précédente était invalide (mauvais nombre de phrases, réponse hors liste, [[ ]] manquant ou réponse incohérente avec la phrase). Vérifie chaque phrase avant de répondre."
			: '';

	const userPrompt = `NOTION : ${rule.display_name}
EXPLICATION : ${rule.short_description}
RÉPONSES POSSIBLES : ${JSON.stringify(rule.candidates)}
${formatQcmExamples(rule)}

Écris exactement ${req.num_blanks} phrases courtes et variées, adaptées à un élève de niveau ${req.grade_level}, en lien avec le thème « ${req.theme} ». Pour chacune, donne la bonne réponse (exactement une des réponses possibles) et une explication très courte (une phrase, ton bienveillant, qui donne le « truc » pour trouver).

CONTRAINTES :
${highlightRule}
${specific}
- Pas deux fois la même phrase. Pas de phrase ambiguë : une seule bonne réponse possible.${retryHint}

Réponds UNIQUEMENT en appelant le tool submit_items.`;

	const tools = [
		{
			type: 'function',
			function: {
				name: 'submit_items',
				description: 'Soumet les questions du QCM.',
				parameters: {
					type: 'object',
					required: ['items'],
					properties: {
						items: {
							type: 'array',
							items: {
								type: 'object',
								required: ['prompt', 'correct', 'explanation'],
								properties: {
									prompt: { type: 'string', description: 'La phrase, avec [[ ]] si demandé' },
									correct: { type: 'string', enum: rule.candidates },
									explanation: { type: 'string' },
									verb: { type: 'string', description: 'Infinitif du verbe en [[ ]] (si demandé)' }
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
				{
					role: 'system',
					content: `Tu es un professeur des écoles expérimenté qui prépare des exercices de grammaire et de conjugaison pour des élèves de niveau ${req.grade_level}. Tes phrases sont naturelles, correctes, et chaque question n'a qu'une seule bonne réponse.`
				},
				{ role: 'user', content: userPrompt }
			],
			tools,
			tool_choice: { type: 'function', function: { name: 'submit_items' } },
			temperature: 0.7,
			max_tokens: 3000
		},
		cfg.timeoutGenerate
	);
	return g.parseToolCall(json);
}

function validateQcm(out, rule, numItems, plan) {
	const fail = (error) => ({ error });
	const c = config(rule);
	if (!out || !Array.isArray(out.items)) return fail('Liste de questions manquante.');
	if (out.items.length !== numItems) return fail(`Nombre de questions : attendu ${numItems}, reçu ${out.items.length}.`);
	const byNorm = new Map(rule.candidates.map((x) => [g.normalizeWord(x), x]));
	const seen = new Set();
	const counts = {};
	const blanks = [];
	for (let i = 0; i < out.items.length; i++) {
		const it = out.items[i] || {};
		const prompt = String(it.prompt || '').trim();
		if (prompt.length < 3 || prompt.length > 300) return fail(`Question ${i + 1} vide ou trop longue.`);
		const key = g.normalizeWord(stripMarkers(prompt));
		if (seen.has(key)) return fail(`Question en double : « ${prompt} ».`);
		seen.add(key);
		const correct = byNorm.get(g.normalizeWord(it.correct));
		if (!correct) return fail(`Réponse hors liste : « ${it.correct} ».`);
		let seg = null;
		if (c.highlight) {
			seg = highlighted(prompt);
			if (!seg) return fail(`Question ${i + 1} : il faut exactement un passage entre [[ ]].`);
		}
		if (c.check === 'proche') {
			const expected = classifyProche(seg || prompt);
			if (expected !== correct) {
				return fail(`« ${stripMarkers(prompt)} » : réponse « ${correct} » alors que la phrase est au ${expected}.`);
			}
		}
		if (c.check === 'pronom') {
			const err = checkPronoun(seg || '', correct);
			if (err) return fail(`« ${stripMarkers(prompt)} » : ${err}`);
		}
		let explanation = String(it.explanation || '').trim().slice(0, 300);
		let verbInf = '';
		if (c.check === 'tense') {
			// Le serveur vérifie la forme : verbe connu, temps unique et égal à la réponse.
			verbInf = g.normalizeWord(it.verb || '');
			const tense = TENSE_BY_LABEL[correct];
			if (!verbInf || !conj.conjugate(conj.bare(verbInf))) return fail(`Question ${i + 1} : verbe inconnu « ${it.verb || ''} ».`);
			const found = temps.analyzeForm(verbInf, seg || '', normalizeTyped);
			const tenses = found.map((f) => f.tense).filter((x, k, arr) => arr.indexOf(x) === k);
			if (!tenses.length) return fail(`« ${seg} » n'est pas une forme de « ${verbInf} » reconnue.`);
			if (tenses.length > 1) return fail(`« ${seg} » existe à plusieurs temps (${tenses.join(', ')}).`);
			if (tenses[0] !== tense) return fail(`« ${seg} » est au ${temps.TENSE_LABELS[tenses[0]]}, pas au ${correct}.`);
			explanation = `« ${seg} » (${verbInf}) : ${TENSE_CLUE[tense]}.`;
		}
		counts[correct] = (counts[correct] || 0) + 1;
		const row = {
			position: i + 1,
			prompt,
			correct,
			explanation,
			category: correct
		};
		if (verbInf) row.verb = verbInf;
		blanks.push(row);
	}
	if (plan) {
		const off = Object.keys(plan).filter((label) => (counts[label] || 0) !== plan[label]);
		if (off.length) return fail(`Répartition des temps non respectée (${off.map((l) => `${l} : ${counts[l] || 0}/${plan[l]}`).join(', ')}).`);
	}
	if (c.balance && numItems >= rule.candidates.length * 2) {
		const absent = rule.candidates.filter((x) => !counts[x]);
		if (absent.length) return fail(`Aucune question pour : ${absent.join(', ')}.`);
	}
	// Le LLM rend souvent les questions groupées par réponse (toutes les
	// « passé proche », puis toutes les « futur proche »…) : on mélange.
	return { blanks: shuffle(blanks).map((b, i) => Object.assign(b, { position: i + 1 })) };
}

function qcmConsigne(rule) {
	const c = config(rule);
	if (c.check === 'proche') {
		return 'Pour chaque phrase, indique si le verbe en surbrillance est au passé proche, au futur proche ou simplement au présent.';
	}
	if (c.check === 'pronom') return 'Par quel pronom peut-on remplacer le groupe nominal sujet en surbrillance ?';
	if (c.check === 'tense') return 'À quel temps est conjugué le verbe en surbrillance ?';
	return 'Choisis la bonne réponse pour chaque phrase.';
}

// ────────────────────────────────────────────────────────────────────────────
// Texte à trous « au clavier » : conjugaison au présent
// ────────────────────────────────────────────────────────────────────────────

const SUBJECT_PRONOUNS = { je: '1s', j: '1s', tu: '2s', il: '3s', elle: '3s', on: '3s', nous: '1p', vous: '2p', ils: '3p', elles: '3p' };
const OBJECT_CLITICS = new Set(['ne', 'n', 'me', 'm', 'te', 't', 'se', 's', 'le', 'la', 'l', 'les', 'lui', 'leur', 'y', 'en']);

/**
 * Personne déduite du pronom sujet collé au trou (« nous {{3}} », « j'{{2}} »,
 * « {{4}}-tu »), ou null si le sujet est un groupe nominal / indéterminé.
 */
function personFromContext(before, after, declaredSubject) {
	const inv = String(after).match(/^-(?:t-)?(je|tu|il|elle|on|nous|vous|ils|elles)\b/i);
	if (inv) return SUBJECT_PRONOUNS[inv[1].toLowerCase()];
	const toks = String(before)
		.toLowerCase()
		.replace(/[’]/g, "'")
		.replace(/([.;:!?«»"—()\n])/g, ' . ')
		.replace(/,/g, ' , ')
		.split(/[\s']+/)
		.filter(Boolean);
	let i = toks.length - 1;
	while (i >= 0 && OBJECT_CLITICS.has(toks[i])) i--;
	if (i < 0) return null;
	const t = toks[i];
	if (t === 'nous' || t === 'vous') {
		let j = i - 1;
		while (j >= 0 && OBJECT_CLITICS.has(toks[j])) j--;
		const prev = toks[j];
		if (prev === t) return SUBJECT_PRONOUNS[t]; // « nous nous levons »
		if (prev && SUBJECT_PRONOUNS[prev] && prev !== 'nous' && prev !== 'vous') return SUBJECT_PRONOUNS[prev]; // « il nous voit »
		if (prev === undefined || prev === '.') return SUBJECT_PRONOUNS[t]; // début de phrase
		if (prev === ',') {
			// Ambigu : « Soudain, nous partons » (sujet, cas le plus courant) ou
			// « Le forgeron, ravi, nous donne… » (complément). Si le sujet déclaré
			// pour ce trou est clairement autre chose, on ne conclut pas.
			const d = String(declaredSubject || '').trim().toLowerCase();
			const self = t === 'nous' ? /\b(nous|moi)\b/ : /\b(vous|toi)\b/;
			return d && !self.test(d) ? null : SUBJECT_PRONOUNS[t];
		}
		return null; // « Les enfants nous regardent » : indéterminé
	}
	return SUBJECT_PRONOUNS[t] || null;
}

function eterElerCategory(verb, person) {
	if (person === '1p' || person === '2p') return 'nous / vous : pas de changement';
	return conj.GRAVE_ONLY.includes(verb) ? 'accent grave (acheter, geler…)' : 'consonne doublée (appeler, jeter…)';
}

function presentCategory(verb) {
	const grp = conj.verbGroup(verb);
	return grp === 0 ? 'être / avoir' : GROUP_LABELS[grp];
}

// Verbes conjugués avec être, pour l'accord du participe passé.
const ETRE_POOL = {
	1: ['aller', 'venir', 'partir', 'arriver', 'entrer', 'rester', 'tomber', 'revenir'],
	2: ['devenir', 'repartir', 'naître', 'mourir', "s'envoler", "s'habiller", "s'endormir", 'se lever', 'se cacher', 'se promener', 'retomber'],
	3: ["s'enfuir", "s'évanouir", "s'asseoir", "s'écrier", 'parvenir', 'se taire', "s'apercevoir", 'intervenir', 'survenir']
};

// Révision : temps tirés selon le palier du niveau.
const REVISION_TENSES = {
	1: ['present', 'imparfait', 'futur', 'passe_compose'],
	2: ['present', 'imparfait', 'futur', 'passe_compose', 'passe_simple', 'plus_que_parfait'],
	3: ['present', 'imparfait', 'futur', 'passe_compose', 'passe_simple', 'plus_que_parfait', 'conditionnel']
};

/** Temps imposé à chaque trou : config.tense, ou un mélange (config.tenses = 'revision'). */
function tensesFor(c, n, tier) {
	if (c.tenses === 'revision') {
		const list = REVISION_TENSES[tier] || REVISION_TENSES[2];
		return shuffle(drawN(list, n));
	}
	return Array(n).fill(c.tense || 'present');
}

const GENDER_NUMBER = { m: { s: 'masculin singulier', p: 'masculin pluriel' }, f: { s: 'féminin singulier', p: 'féminin pluriel' } };

/**
 * Ajoute le temps (et le genre du sujet pour un temps composé avec être, à la
 * 3e personne) aux couples verbe + personne.
 */
function withTenses(list, c, tier) {
	const ts = tensesFor(c, list.length, tier);
	return list.map((a, i) => {
		const tense = ts[i];
		const out = Object.assign({}, a, { tense });
		if (temps.COMPOUND[tense] && temps.auxiliary(a.verb) === 'être' && (a.person === '3s' || a.person === '3p')) {
			out.gender = Math.random() < 0.5 ? 'm' : 'f';
		}
		if (c.tenses === 'revision') out.category = temps.TENSE_LABELS[tense];
		else if (c.pool === 'etre_pp') {
			const num = /p$/.test(a.person) ? 'p' : 's';
			out.category = out.gender ? GENDER_NUMBER[out.gender][num] : a.person === '1s' || a.person === '2s' ? 'je / tu' : 'nous / vous';
		} else if (temps.COMPOUND[tense]) out.category = temps.auxiliary(a.verb) === 'être' ? 'avec être' : 'avec avoir';
		return out;
	});
}

/** Verbes + personnes (+ temps) imposés par le serveur pour chaque trou (selon le niveau). */
function pickConjAssignments(rule, n, grade, recent) {
	const c = config(rule);
	const tier = conj.levelTier(grade);
	const compound = !!temps.COMPOUND[c.tense] || c.tenses === 'revision';
	const persons = (weights) => {
		const counts = spread(n, weights);
		let list = [];
		for (const p of Object.keys(counts)) for (let k = 0; k < counts[p]; k++) list.push(p);
		return shuffle(list);
	};
	// Conjugaison : chaque personne au moins une fois (dès 6 trous), le reste
	// réparti selon les poids. En dessous de 6 trous : personnes toutes différentes.
	const coveringPersons = (weights) => {
		if (n >= conj.PERSONS.length) {
			const rest = spread(n - conj.PERSONS.length, weights);
			let list = conj.PERSONS.slice();
			for (const p of Object.keys(rest)) for (let k = 0; k < rest[p]; k++) list.push(p);
			return shuffle(list);
		}
		// Tirage pondéré sans remise.
		const pool = Object.keys(weights).flatMap((p) => Array(weights[p]).fill(p));
		const out = [];
		for (const p of shuffle(pool)) if (!out.includes(p) && out.length < n) out.push(p);
		return shuffle(out);
	};

	if (c.pool === 'etre_pp') {
		const verbs = shuffle(drawLeveled(ETRE_POOL, n, tier, recent));
		// Surtout la 3e personne (le genre du sujet compte), un peu de je / nous.
		const ps = persons({ '3s': 4, '3p': 4, '1s': 1, '1p': 1 });
		return withTenses(verbs.map((verb, i) => ({ verb, person: ps[i] })), c, tier);
	}

	if (c.pool === 'eter_eler') {
		const pool = conj.POOLS.eter_eler;
		const half = Math.ceil(n / 2);
		const verbs = shuffle(
			drawLeveled(pool.double, half, tier, recent).concat(drawLeveled(pool.grave, n - half, tier, recent))
		);
		// Surtout des personnes où le verbe change (e muet), quelques nous/vous en piège.
		const ps = coveringPersons({ '1s': 2, '2s': 2, '3s': 3, '3p': 3, '1p': 1, '2p': 1 });
		return verbs.map((verb, i) => ({ verb, person: ps[i], category: eterElerCategory(verb, ps[i]) }));
	}

	const poolName = c.pool === 'accord' ? 'accord' : 'present';
	let pool = conj.POOLS[poolName];
	if (compound) {
		// Temps composés : pas de verbe dont l'auxiliaire dépend de la phrase
		// (« elle est sortie » / « elle a sorti le chien »).
		const keep = (v) => !temps.AMBIGUOUS_AUX.includes(conj.bare(v));
		pool = Object.fromEntries(
			Object.entries(pool).map(([grp, byDiff]) => [
				grp,
				Object.fromEntries(Object.entries(byDiff).map(([d, list]) => [d, list.filter(keep)]))
			])
		);
	}
	const counts = spread(n, { 1: 4, 2: 2, 3: 4 });
	let verbs = [];
	for (const k of Object.keys(counts)) verbs = verbs.concat(drawLeveled(pool[k], counts[k], tier, recent));
	verbs = shuffle(verbs);

	if (poolName === 'accord') {
		// Petits niveaux : seulement singulier / pluriel à la 3e personne.
		const ps = persons(tier === 1 ? { '3s': 1, '3p': 1 } : { '3s': 9, '3p': 9, '1p': 1, '2p': 1 });
		return verbs.map((verb, i) => ({
			verb,
			person: ps[i],
			category: ps[i] === '3s' ? 'sujet au singulier' : 'sujet au pluriel'
		}));
	}
	// Passé simple : temps du récit, surtout à la 3e personne.
	const weights = c.tense === 'passe_simple'
		? { '1s': 1, '2s': 1, '3s': 3, '1p': 1, '2p': 1, '3p': 3 }
		: { '1s': 1, '2s': 1, '3s': 1, '1p': 1, '2p': 1, '3p': 1 };
	const ps = coveringPersons(weights);
	const list = verbs.map((verb, i) => ({ verb, person: ps[i], category: presentCategory(verb) }));
	return c.tense || c.tenses ? withTenses(list, c, tier) : list;
}

// Pièges d'accord demandés au LLM, selon le palier du niveau.
const ACCORD_FOCUS = {
	1: `\nOBJECTIF : travailler l'ACCORD SUJET-VERBE, niveau débutant. Sujets SIMPLES : un groupe nominal court (« le chat », « les enfants », « ma sœur ») ou deux prénoms (« Léa et Tom »), placé JUSTE AVANT le verbe. Pas de sujet inversé, pas de pronom complément entre le sujet et le verbe.`,
	2: `\nOBJECTIF : travailler l'ACCORD SUJET-VERBE. Pour les sujets au singulier ou au pluriel, utilise surtout des GROUPES NOMINAUX (pas des pronoms) et varie les pièges :
- sujet éloigné du verbe (« Les enfants de la classe de CM2 {{1}} … ») ;
- nom complément au nombre différent du sujet (« Le chien des voisins {{2}} … ») ;
- sujet composé (« Léa et Tom {{3}} … ») ;
- pronom complément entre le sujet et le verbe (« Les oiseaux les {{4}} … »).`,
	3: `\nOBJECTIF : travailler l'ACCORD SUJET-VERBE, niveau avancé. Utilise surtout des GROUPES NOMINAUX et multiplie les pièges :
- sujet éloigné du verbe, avec une proposition intercalée (« Les élèves, que la directrice félicite chaque année, {{1}} … ») ;
- nom complément au nombre différent du sujet (« Le bruit des vagues {{2}} … ») ;
- sujet inversé (« Dans la cour {{3}} les élèves. ») ;
- sujet composé, y compris de personnes différentes (« Toi et moi {{4}} … » → nous) ;
- pronom relatif sujet (« les fleurs qui {{5}} … ») ;
- pronom complément entre le sujet et le verbe (« Les oiseaux les {{6}} … »).`
};

const PERSON_HINT = {
	'1s': '1re personne du singulier (je / j\')',
	'2s': '2e personne du singulier (tu)',
	'3s': '3e personne du singulier (il, elle, on, ou un nom au singulier)',
	'1p': '1re personne du pluriel (nous, ou un sujet comme « Léa et moi »)',
	'2p': '2e personne du pluriel (vous, ou un sujet comme « toi et ton frère »)',
	'3p': '3e personne du pluriel (ils, elles, ou un nom au pluriel)'
};

// Type de texte selon le temps des trous.
const TENSE_TEXT = {
	present: 'un texte narratif AU PRÉSENT',
	imparfait: "un texte AU PASSÉ où les verbes des trous sont à l'IMPARFAIT (description d'un lieu ou d'un personnage, habitudes d'autrefois, « quand j'étais petit… ») ; les autres verbes peuvent être à l'imparfait ou au passé composé",
	futur: 'un texte AU FUTUR (projets, prédictions, programme d\'une sortie ou d\'un voyage à venir)',
	conditionnel: 'un texte où les verbes des trous sont au CONDITIONNEL PRÉSENT (souhaits, rêves, « si j\'étais… je… », politesse)',
	passe_simple: "un RÉCIT AU PASSÉ (conte, aventure) dont les actions principales sont au PASSÉ SIMPLE ; les descriptions hors des trous peuvent être à l'imparfait",
	passe_compose: "un récit AU PASSÉ COMPOSÉ (journal, lettre ou message qui raconte une journée, une sortie, un événement récent)",
	plus_que_parfait: "un récit au passé où les verbes des trous sont au PLUS-QUE-PARFAIT : des actions ANTÉRIEURES à d'autres actions passées (« Quand il arriva, elle était déjà partie. », « Il avait oublié ses clés. ») ; le reste du récit est au passé simple, à l'imparfait ou au passé composé",
	revision: 'un texte qui MÊLE LES TEMPS : un récit au passé et des dialogues au présent, au futur ou au passé composé ; chaque trou a son temps imposé, et le temps doit être naturel à cet endroit du texte'
};

function callConj(cfg, rule, req, assignments, attemptIdx) {
	const c = config(rule);
	const n = assignments.length;
	const tensed = !!(c.tense || c.tenses);
	const compound = assignments.some((a) => temps.COMPOUND[a.tense]);
	const kindOfText = TENSE_TEXT[c.tenses === 'revision' ? 'revision' : c.tense || 'present'];
	// Assez de place pour une vraie histoire : environ un trou pour 20 mots.
	const textLength = Math.min(80 + n * 18, 520);
	// Lot imposé, mais l'ordre est libre : le LLM place chaque verbe là où il
	// sert le récit (un ordre imposé donnait une suite de phrases sans lien).
	const genderHint = (a) => (a.gender ? `, sujet ${a.gender === 'f' ? 'FÉMININ' : 'MASCULIN'}` : '');
	const list = assignments
		.map((a) => `- « ${a.verb} », ${PERSON_HINT[a.person]}${tensed ? `, ${temps.TENSE_AT[a.tense].toUpperCase()}` : ''}${genderHint(a)}`)
		.join('\n');
	const focus = c.focus === 'accord' ? ACCORD_FOCUS[conj.levelTier(req.grade_level)] || ACCORD_FOCUS[2] : '';
	// Conjugaison (pas l'accord, qui travaille justement les groupes nominaux) :
	// on veut voir tous les pronoms personnels, sans sacrifier la cohérence.
	const pronounRule =
		c.focus === 'accord'
			? ''
			: "\n- PRONOMS : pour chaque personne présente dans la liste, essaie d'utiliser AU MOINS UNE FOIS le pronom sujet lui-même (je / j', tu, il ou elle ou on, nous, vous, ils ou elles) plutôt qu'un groupe nominal ; un dialogue entre les personnages aide pour « tu » et « vous ». Si ça rend l'histoire bancale, tu peux mettre un groupe nominal à la place (« les chiens » pour ils) : la cohérence du récit passe avant.";
	const retryHint =
		attemptIdx > 0
			? "\n\n⚠️ Ta tentative précédente était invalide : vérifie que chaque marqueur est présent une seule fois, que chaque couple verbe + personne imposé est utilisé exactement une fois, que le sujet est bien à la bonne personne, et qu'il n'y a pas d'infinitif entre parenthèses."
			: '';

	const userPrompt = `NOTION : ${rule.display_name}
EXPLICATION : ${rule.short_description}

Écris ${kindOfText}, d'environ ${textLength} mots, sur le thème « ${req.theme} », pour un élève de niveau ${req.grade_level}.
Il contient exactement ${n} trous. Chaque trou remplace un verbe conjugué ${tensed ? 'au temps indiqué' : "au présent de l'indicatif"}. Voici les ${n} ${tensed ? 'verbes avec leur personne et leur temps' : 'couples verbe + personne'} IMPOSÉS, chacun à utiliser exactement une fois, DANS L'ORDRE QUE TU VEUX :
${list}
${focus}

MÉTHODE (le plus important) :
1. Imagine d'abord une VRAIE HISTOIRE : quelques personnages qui reviennent, un fil (début, péripétie, fin), un seul narrateur, des lieux cohérents entre eux. Chaque phrase doit découler de la précédente.
2. Place ensuite chaque verbe imposé à l'endroit où il sert ce récit. Tu peux réordonner librement la liste.
3. Au plus UN trou par phrase, et garde des phrases sans trou pour que le récit respire : ce n'est pas une liste de phrases d'exemple.
4. Tout pronom complément (le, la, l', les, lui, leur, en, y) doit renvoyer à quelqu'un ou quelque chose de clairement nommé juste avant.
5. Relis-toi : si une phrase n'a de sens que pour placer un piège, ou contredit le reste de l'histoire, réécris-la.

RÈGLES DE FORME (très important) :
- Le marqueur \`{{N}}\` remplace UNIQUEMENT la forme conjuguée du verbe : le sujet, « ne », le pronom réfléchi (« nous nous {{2}} ») et les pronoms compléments restent écrits dans le texte.${compound ? `
- TEMPS COMPOSÉS (passé composé, plus-que-parfait) : le marqueur remplace l'auxiliaire ET le participe passé (« Elle {{3}} au marché. » pour « Elle est allée au marché. »). Pour ces trous : pas de négation autour du verbe, pas d'inversion du sujet (« As-tu… »), pas de pronom complément devant le verbe (le, la, l', les, me, te, nous, vous) et pas de « que » complément (« la pomme qu'il… ») : sinon l'accord du participe passé change. Le sujet a le genre indiqué (« sujet FÉMININ » : elle, elles, Léa, la voisine, les filles…).` : ''}
- N'écris jamais l'infinitif ni d'indice à côté du marqueur (pas de « {{1}} (jeter) ») : l'affichage l'ajoute.
- Si le sujet est « je » et que le verbe commence par une voyelle ou un h muet, écris « j'{{N}} » (apostrophe collée au marqueur).
- Le sujet de chaque trou doit être clairement à la personne demandée.${pronounRule}
- Numérote les marqueurs {{1}}, {{2}}, … dans l'ordre d'apparition dans le texte.
- Pour chaque trou, indique le verbe (à l'infinitif, sans « se »), la personne (1s, 2s, 3s, 1p, 2p, 3p)${tensed ? ', le temps' : ''} et le sujet tel qu'il est écrit dans le texte.${retryHint}

Réponds UNIQUEMENT en appelant le tool submit_text.`;

	const tools = [
		{
			type: 'function',
			function: {
				name: 'submit_text',
				description: 'Soumet le texte à trous.',
				parameters: {
					type: 'object',
					required: ['text', 'blanks'],
					properties: {
						text: { type: 'string', description: `Texte avec marqueurs {{1}} … {{${n}}}` },
						blanks: {
							type: 'array',
							items: {
								type: 'object',
								required: ['position', 'verb', 'person', 'subject'],
								properties: {
									position: { type: 'integer', minimum: 1, maximum: n },
									verb: { type: 'string' },
									person: { type: 'string', enum: conj.PERSONS },
									subject: { type: 'string' },
									tense: { type: 'string', enum: temps.TENSES },
									gender: { type: 'string', enum: ['m', 'f'] }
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
				{
					role: 'system',
					content: `Tu es un professeur des écoles expérimenté qui écrit des textes à trous de conjugaison pour des élèves de niveau ${req.grade_level}. Tu respectes scrupuleusement les verbes, personnes et temps imposés.`
				},
				{ role: 'user', content: userPrompt }
			],
			tools,
			tool_choice: { type: 'function', function: { name: 'submit_text' } },
			temperature: 0.7,
			max_tokens: 2500
		},
		cfg.timeoutGenerate
	);
	return g.parseToolCall(json);
}

/** Mots qui précèdent le trou (minuscules, apostrophes séparées). */
function tokensBefore(before) {
	return String(before)
		.toLowerCase()
		.replace(/[’]/g, "'")
		.replace(/([.;:!?«»"—()\n,])/g, ' . ')
		.split(/[\s']+/)
		.filter(Boolean);
}

const NEGATION_AFTER = /^\s+(pas|jamais|plus|rien|point|guère|personne)\b/i;
const GENDER_OF_PRONOUN = { il: 'm', ils: 'm', elle: 'f', elles: 'f' };
const MASC_DET = /^(le|un|ce|cet|mon|ton|son|du|au|notre|votre|leur)$/i;
const FEM_DET = /^(la|une|cette|ma|ta|sa)$/i;

/**
 * Temps composés : refuse les constructions où l'accord du participe ou la
 * place de la réponse deviendraient ambigus. Renvoie un message ou null.
 */
function compoundProblem(a, before, after, subject) {
	if (/^-/.test(after)) return 'sujet inversé autour d\'un temps composé';
	if (NEGATION_AFTER.test(after) || /\b(ne|n)\s*['’]?\s*$/i.test(before.replace(/\s+(me|m'|te|t'|se|s'|nous|vous)\s*$/i, ' '))) {
		return 'négation autour d\'un temps composé';
	}
	const toks = tokensBefore(before);
	if (temps.auxiliary(a.verb) === 'avoir') {
		let i = toks.length - 1;
		const clitics = [];
		while (i >= 0 && OBJECT_CLITICS.has(toks[i])) clitics.push(toks[i--]);
		if (clitics.some((t) => ['le', 'la', 'l', 'les', 'me', 'm', 'te', 't'].includes(t))) return 'pronom complément devant un temps composé avec avoir';
		const prev = toks[i];
		if ((prev === 'nous' && a.person !== '1p') || (prev === 'vous' && a.person !== '2p')) return 'pronom complément devant un temps composé avec avoir';
		if (toks.slice(-3).some((t) => t === 'que' || t === 'qu')) return '« que » complément devant un temps composé avec avoir';
	} else if (a.gender) {
		// Genre du sujet : pronom juste avant le trou, ou déterminant du sujet déclaré.
		let i = toks.length - 1;
		while (i >= 0 && (OBJECT_CLITICS.has(toks[i]) || toks[i] === 'nous' || toks[i] === 'vous')) i--;
		const pron = GENDER_OF_PRONOUN[toks[i]];
		if (pron && pron !== a.gender) return `sujet « ${toks[i]} » alors que le sujet devait être ${a.gender === 'f' ? 'féminin' : 'masculin'}`;
		const det = String(subject || '').trim().split(/[\s']+/)[0] || '';
		const detGender = MASC_DET.test(det) ? 'm' : FEM_DET.test(det) ? 'f' : null;
		if (!pron && detGender && detGender !== a.gender) return `sujet « ${subject} » alors que le sujet devait être ${a.gender === 'f' ? 'féminin' : 'masculin'}`;
	}
	return null;
}

/** Formes acceptées pour un trou (temps, genre ; « on » + être : accord libre). */
function acceptedForms(a, before) {
	if (!a.tense || a.tense === 'present') return conj.conjugatePerson(a.verb, a.person);
	if (temps.COMPOUND[a.tense] && temps.auxiliary(a.verb) === 'être' && a.person === '3s') {
		const toks = tokensBefore(before);
		let i = toks.length - 1;
		while (i >= 0 && OBJECT_CLITICS.has(toks[i])) i--;
		if (toks[i] === 'on') {
			const sing = temps.tensePerson(a.verb, a.tense, '3s');
			const aux = sing[0].split(' ')[0];
			const pp = temps.participle(a.verb);
			return sing.concat(['m', 'f'].map((g) => `${aux} ${temps.agree(pp, g, true)}`));
		}
	}
	return temps.tensePerson(a.verb, a.tense, a.person, { gender: a.gender || null });
}

function validateConj(out, assignments) {
	const fail = (error) => ({ error });
	const n = assignments.length;
	const mixed = new Set(assignments.map((a) => a.tense || 'present')).size > 1;
	if (!out || typeof out.text !== 'string' || !out.text.trim()) return fail('Texte manquant.');
	if (!Array.isArray(out.blanks) || out.blanks.length !== n) {
		return fail(`Nombre de trous : attendu ${n}, reçu ${Array.isArray(out.blanks) ? out.blanks.length : 0}.`);
	}
	let text = out.text;
	if (/\{\{\d+\}\}\s*\(/.test(text)) return fail("Indice entre parenthèses collé à un marqueur.");
	const blanks = [];
	const remaining = assignments.slice();
	for (let pos = 1; pos <= n; pos++) {
		const marker = `{{${pos}}}`;
		const idx = text.indexOf(marker);
		if (idx < 0 || text.indexOf(marker, idx + 1) >= 0) return fail(`Le marqueur ${marker} doit apparaître une seule fois.`);
		const b = out.blanks.find((x) => x && x.position === pos);
		if (!b) return fail(`Trou ${pos} non décrit.`);
		const verb = g.normalizeWord(b.verb).replace(/^(se |s')/, '');
		// Ordre libre : chaque trou consomme un couple verbe + personne (+ temps) du lot imposé.
		const k = remaining.findIndex(
			(x) => conj.bare(x.verb) === verb && x.person === b.person && (!mixed || x.tense === b.tense)
		);
		if (k < 0) return fail(`Trou ${pos} : « ${b.verb} » (${b.person}${mixed ? `, ${b.tense}` : ''}) ne fait pas partie des verbes imposés restants.`);
		const a = remaining.splice(k, 1)[0];
		const before = text.slice(0, idx);
		const after = text.slice(idx + marker.length);
		const ctx = personFromContext(before, after, b.subject);
		if (ctx && ctx !== a.person) {
			return fail(`Trou ${pos} : le pronom sujet du texte correspond à ${ctx}, pas à ${a.person}.`);
		}
		if (temps.COMPOUND[a.tense]) {
			const pb = compoundProblem(a, before, after, b.subject);
			if (pb) return fail(`Trou ${pos} : ${pb}.`);
		}
		const accepted = acceptedForms(a, before);
		if (!accepted) return fail(`Verbe inconnu du conjugueur : ${a.verb}.`);
		// Élision oubliée devant une forme qui commence par une voyelle (« le {{3}} »
		// pour « appellent ») : on répare (« l'{{3}} ») plutôt que de tout regénérer.
		const unelided = text.slice(0, idx).match(/(^|[\s«"(])(je|me|te|se|le|la|ne)(\s+)$/i);
		if (unelided && conj.elidesBefore(accepted[0])) {
			const start = idx - unelided[2].length - unelided[3].length;
			text = text.slice(0, start) + unelided[2].slice(0, -1) + "'" + text.slice(idx);
		}
		const blank = {
			position: pos,
			verb: a.verb,
			person: a.person,
			subject: String(b.subject || '').trim().slice(0, 80),
			accepted,
			correct: accepted[0],
			category: a.category
		};
		if (a.tense && a.tense !== 'present') blank.tense = a.tense;
		else if (mixed) blank.tense = 'present';
		if (a.gender) blank.gender = a.gender;
		blanks.push(blank);
	}
	// Pas de marqueur en trop.
	const extra = (text.match(/\{\{(\d+)\}\}/g) || []).map((m) => Number(m.slice(2, -2))).filter((p) => p < 1 || p > n);
	if (extra.length) return fail(`Marqueurs en trop : ${extra.join(', ')}.`);
	return { blanks, text };
}

// ────────────────────────────────────────────────────────────────────────────
// Point d'entrée : génération selon le type de règle
// ────────────────────────────────────────────────────────────────────────────

/**
 * Retourne { text, blanks, theme?, llm_model? } ou lève une erreur
 * (err.providerStatus si le provider LLM a répondu en erreur, err.invalid
 * si le LLM n'a pas produit d'exercice valide après les retries).
 */
/**
 * ctx.recentVerbs (optionnel) : verbes des derniers exercices de l'élève,
 * [[…le plus récent…], …] — tirés en dernier pour varier.
 */
function generate(cfg, rule, req, logger, ctx) {
	const recent = recencyMap(ctx && ctx.recentVerbs);
	const c = config(rule);
	if (c.generator === 'verb_groups') return generateVerbGroups(req.num_blanks, req.grade_level, recent);

	const MAX_ATTEMPTS = 3;
	let lastError = '';
	const assignments = c.generator === 'conj_present' ? pickConjAssignments(rule, req.num_blanks, req.grade_level, recent) : null;
	const plan = c.check === 'tense' ? tenseQcmPlan(req.num_blanks, req.grade_level) : null;

	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		try {
			if (c.generator === 'conj_present') {
				const out = callConj(cfg, rule, req, assignments, attempt);
				const v = validateConj(out, assignments);
				if (!v.error) return { text: v.text, blanks: v.blanks };
				lastError = v.error;
			} else {
				const out = callQcm(cfg, rule, req, attempt, plan);
				const v = validateQcm(out, rule, req.num_blanks, plan);
				if (!v.error) return { text: qcmConsigne(rule), blanks: v.blanks };
				lastError = v.error;
			}
			logger.warn(`Génération : tentative ${attempt + 1} invalide`, 'error', lastError);
		} catch (err) {
			if (err && err.providerStatus !== undefined) throw err;
			lastError = String((err && err.message) || err);
			logger.warn(`Génération : tentative ${attempt + 1} échouée`, 'error', lastError);
		}
	}
	const e = new Error(lastError);
	e.invalid = true;
	throw e;
}

// ────────────────────────────────────────────────────────────────────────────
// Correction
// ────────────────────────────────────────────────────────────────────────────

/**
 * Explication d'une erreur au clavier, calculée par le conjugueur :
 * - forme correcte mais d'une autre personne → erreur d'accord avec le sujet ;
 * - sinon → la règle d'orthographe qui s'applique (ou le tableau du verbe).
 */
function explainTypedError(b, given) {
	if (b.tense && b.tense !== 'present') return explainTenseError(b, given);
	const persons = given ? conj.personsOfForm(b.verb, given, normalizeTyped) : [];
	if (persons.length && !persons.includes(b.person)) {
		const as = persons.map((p) => `« ${conj.PERSON_SHORT[p]} »`).join(' ou ');
		const subject = b.subject && !/^(je|j'|tu|il|elle|on|nous|vous|ils|elles)$/i.test(b.subject.trim())
			? `le sujet « ${b.subject} »`
			: 'le sujet';
		return `« ${given.trim()} » est la bonne forme pour ${as}. Ici, ${subject} est à la ${conj.PERSON_NAMES[b.person]} (${conj.PERSON_SHORT[b.person]}) : ${b.correct}.`;
	}
	return conj.explainForm(b.verb, b.person);
}

/**
 * Erreur à un autre temps que le présent : bonne forme d'un autre temps, bonne
 * forme d'une autre personne, participe mal accordé, sinon la règle du temps.
 */
function explainTenseError(b, given) {
	const expected = temps.TENSE_LABELS[b.tense];
	const rule = temps.explainTense(b.verb, b.tense, b.person, { gender: b.gender || null });
	if (!given) return rule;
	const found = temps.analyzeForm(b.verb, given, normalizeTyped);
	if (found.length && !found.some((f) => f.tense === b.tense)) {
		const the = /^[aeiouéè]/.test(expected) ? `l'${expected}` : `le ${expected}`;
		return `« ${given.trim()} » est le verbe ${temps.TENSE_AT[found[0].tense]}. Ici, il faut ${the} : ${b.correct}. ${rule}`;
	}
	if (found.length && !found.some((f) => f.person === b.person)) {
		const as = found.map((f) => `« ${conj.PERSON_SHORT[f.person]} »`).filter((x, i, arr) => arr.indexOf(x) === i).join(' ou ');
		const subject = b.subject && !/^(je|j'|tu|il|elle|on|nous|vous|ils|elles)$/i.test(b.subject.trim()) ? `le sujet « ${b.subject} »` : 'le sujet';
		return `« ${given.trim()} » est la bonne forme pour ${as}. Ici, ${subject} est à la ${conj.PERSON_NAMES[b.person]} (${conj.PERSON_SHORT[b.person]}) : ${b.correct}.`;
	}
	if (temps.COMPOUND[b.tense] && found.length) {
		// Bon temps, bonne personne, mauvais accord du participe (avec être).
		const subject = b.subject ? ` « ${b.subject} »` : '';
		return `Avec être, le participe passé s'accorde avec le sujet${subject} (${b.gender === 'f' ? 'féminin' : b.gender === 'm' ? 'masculin' : 'genre'}${/p$/.test(b.person) ? ' pluriel' : ' singulier'}) : ${b.correct}.`;
	}
	return rule;
}

/** Normalisation d'une réponse tapée : casse, apostrophes, ponctuation finale. */
function normalizeTyped(s) {
	return g.normalizeWord(s).replace(/[.,;:!?]+$/, '').replace(/\s+/g, ' ').trim();
}

function grade(ruleType, exercise, responses) {
	const attempted = exercise.blanks.filter((b) =>
		Object.prototype.hasOwnProperty.call(responses, String(b.position))
	);
	const per_blank = [];
	const per_cat = {};
	let score = 0;
	for (const b of attempted) {
		const given = responses[String(b.position)] ?? null;
		let ok = false;
		let variant = false;
		let context = '';
		if (ruleType === 'free_text') {
			const accepted = Array.isArray(b.accepted) && b.accepted.length ? b.accepted : [b.correct];
			const k = given === null ? -1 : accepted.findIndex((a) => normalizeTyped(a) === normalizeTyped(given));
			ok = k >= 0;
			variant = k > 0;
			context = `« ${b.verb} » avec le sujet « ${b.subject || b.person} »`;
		} else {
			ok = given !== null && g.normalizeWord(given) === g.normalizeWord(b.correct);
			context = `« ${stripMarkers(b.prompt)} »`;
		}
		if (ok) score++;
		const entry = { position: b.position, given, correct: b.correct, ok, context };
		if (variant) entry.variant = true;
		if (b.explanation) entry.explanation = b.explanation;
		if (ruleType === 'free_text' && !ok && b.verb && b.person) {
			entry.explanation = explainTypedError(b, given);
		}
		per_blank.push(entry);
		if (b.category) {
			per_cat[b.category] = per_cat[b.category] || { ok: 0, total: 0 };
			per_cat[b.category].total++;
			if (ok) per_cat[b.category].ok++;
		}
	}
	const total = attempted.length;
	const ratio = total > 0 ? score / total : 0;
	return {
		score,
		score_total: total,
		per_blank,
		per_rule_breakdown: { [exercise.rule]: { ok: score, total } },
		// Détail par catégorie seulement s'il y en a plusieurs (sinon redondant).
		per_group_breakdown: Object.keys(per_cat).length > 1 ? per_cat : {},
		suggested_next_rule_id: ratio < 0.8 ? exercise.rule : null
	};
}

module.exports = {
	generate,
	grade,
	shuffle,
	recencyMap,
	drawN,
	// exportés pour les tests
	classifyProche,
	checkPronoun,
	personFromContext,
	pickConjAssignments,
	validateConj,
	validateQcm,
	tenseQcmPlan,
	compoundProblem,
	generateVerbGroups,
	buildGroupSentence,
	explainTypedError
};
