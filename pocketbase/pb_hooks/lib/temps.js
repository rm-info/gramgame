// Conjugaison aux autres temps de l'indicatif, déterministe (sans LLM).
//
// S'appuie sur lib/conjugaison.js (présent, classement des verbes) et ajoute :
// imparfait, futur, conditionnel présent, passé simple, passé composé,
// plus-que-parfait. Mêmes conventions : 6 personnes (0 je … 5 ils), chaque
// personne = liste de formes acceptées, la 1re étant la forme usuelle.
//
// Temps composés : la forme est « auxiliaire + participe passé » (« ai mangé »,
// « étaient parties »). Avec « être », le participe s'accorde avec le sujet :
// tenseForms(verb, tense, { gender }) donne les formes d'un genre ('m' / 'f'),
// ou des deux si le genre n'est pas précisé (masculin d'abord).

const conj = require(`${__hooks}/lib/conjugaison.js`);

const TENSES = ['present', 'imparfait', 'futur', 'conditionnel', 'passe_simple', 'passe_compose', 'plus_que_parfait'];
const TENSE_LABELS = {
	present: 'présent',
	imparfait: 'imparfait',
	futur: 'futur',
	conditionnel: 'conditionnel présent',
	passe_simple: 'passé simple',
	passe_compose: 'passé composé',
	plus_que_parfait: 'plus-que-parfait'
};
// « au présent », « à l'imparfait »…
const TENSE_AT = {
	present: 'au présent',
	imparfait: "à l'imparfait",
	futur: 'au futur',
	conditionnel: 'au conditionnel présent',
	passe_simple: 'au passé simple',
	passe_compose: 'au passé composé',
	plus_que_parfait: 'au plus-que-parfait'
};
const COMPOUND = { passe_compose: 'present', plus_que_parfait: 'imparfait' };

const { IRREGULAR, DERIVED, LIKE_ER, DRE, INDRE, UIRE, AITRE, SECOND_GROUP } = conj;

// ────────────────────────────────────────────────────────────────────────────
// Données des verbes irréguliers
// ────────────────────────────────────────────────────────────────────────────

// Radical du futur (et du conditionnel), variantes séparées par « | ».
const FUTURE_STEM = {
	être: 'ser',
	avoir: 'aur',
	aller: 'ir',
	faire: 'fer',
	venir: 'viendr',
	tenir: 'tiendr',
	pouvoir: 'pourr',
	vouloir: 'voudr',
	savoir: 'saur',
	voir: 'verr',
	prévoir: 'prévoir', // exception : je prévoirai
	devoir: 'devr',
	recevoir: 'recevr',
	courir: 'courr',
	mourir: 'mourr',
	envoyer: 'enverr',
	renvoyer: 'renverr',
	cueillir: 'cueiller',
	accueillir: 'accueiller',
	recueillir: 'recueiller',
	acquérir: 'acquerr',
	conquérir: 'conquerr',
	asseoir: 'assiér|assoir',
	valoir: 'vaudr'
};

// Passé simple du 3e groupe : « type:radical ». i → -is, u → -us, in → -ins ;
// a → -ai (comme le 1er groupe).
const PS_IRREGULAR = {
	être: 'u:f',
	avoir: 'u:e',
	aller: 'a:all',
	faire: 'i:f',
	dire: 'i:d',
	venir: 'in:v',
	tenir: 'in:t',
	prendre: 'i:pr',
	mettre: 'i:m',
	pouvoir: 'u:p',
	vouloir: 'u:voul',
	savoir: 'u:s',
	voir: 'i:v',
	devoir: 'u:d',
	recevoir: 'u:reç',
	partir: 'i:part',
	sortir: 'i:sort',
	dormir: 'i:dorm',
	sentir: 'i:sent',
	mentir: 'i:ment',
	servir: 'i:serv',
	courir: 'u:cour',
	mourir: 'u:mour',
	lire: 'u:l',
	écrire: 'i:écriv',
	boire: 'u:b',
	croire: 'u:cr',
	rire: 'i:r',
	vivre: 'u:véc',
	suivre: 'i:suiv',
	battre: 'i:batt',
	plaire: 'u:pl',
	taire: 'u:t',
	fuir: 'i:fu',
	bouillir: 'i:bouill',
	acquérir: 'i:acqu',
	conquérir: 'i:conqu',
	asseoir: 'i:ass',
	valoir: 'u:val',
	rompre: 'i:romp',
	vaincre: 'i:vainqu',
	convaincre: 'i:convainqu',
	coudre: 'i:cous',
	résoudre: 'u:résol',
	vêtir: 'i:vêt',
	maudire: 'i:maudiss',
	moudre: 'u:moul',
	naître: 'i:naqu'
};
const PS_ENDINGS = {
	a: ['ai', 'as', 'a', 'âmes', 'âtes', 'èrent'],
	i: ['is', 'is', 'it', 'îmes', 'îtes', 'irent'],
	u: ['us', 'us', 'ut', 'ûmes', 'ûtes', 'urent'],
	in: ['ins', 'ins', 'int', 'înmes', 'întes', 'inrent']
};

// Participe passé (masculin singulier) des verbes irréguliers.
const PARTICIPLE = {
	être: 'été',
	avoir: 'eu',
	aller: 'allé',
	faire: 'fait',
	dire: 'dit',
	venir: 'venu',
	tenir: 'tenu',
	prendre: 'pris',
	mettre: 'mis',
	pouvoir: 'pu',
	vouloir: 'voulu',
	savoir: 'su',
	voir: 'vu',
	devoir: 'dû',
	recevoir: 'reçu',
	partir: 'parti',
	sortir: 'sorti',
	dormir: 'dormi',
	sentir: 'senti',
	mentir: 'menti',
	servir: 'servi',
	courir: 'couru',
	mourir: 'mort',
	lire: 'lu',
	écrire: 'écrit',
	boire: 'bu',
	croire: 'cru',
	rire: 'ri',
	vivre: 'vécu',
	suivre: 'suivi',
	battre: 'battu',
	plaire: 'plu',
	taire: 'tu',
	fuir: 'fui',
	bouillir: 'bouilli',
	acquérir: 'acquis',
	conquérir: 'conquis',
	asseoir: 'assis',
	valoir: 'valu',
	rompre: 'rompu',
	vaincre: 'vaincu',
	convaincre: 'convaincu',
	coudre: 'cousu',
	résoudre: 'résolu',
	haïr: 'haï',
	vêtir: 'vêtu',
	maudire: 'maudit',
	moudre: 'moulu',
	naître: 'né'
};

// Verbes conjugués avec « être » aux temps composés (emploi sans complément
// d'objet). Les verbes pronominaux aussi.
const ETRE_VERBS = [
	'aller', 'venir', 'devenir', 'revenir', 'parvenir', 'intervenir', 'survenir',
	'partir', 'repartir', 'arriver', 'entrer', 'rentrer', 'rester', 'tomber', 'retomber',
	'naître', 'mourir', 'monter', 'remonter', 'descendre', 'redescendre', 'sortir', 'ressortir',
	'retourner', 'passer', 'décéder', 'apparaître', 'accourir'
];
// Verbes qui prennent « avoir » quand ils ont un complément d'objet (« elle a
// sorti le chien ») ou dont l'auxiliaire hésite : jamais tirés pour un temps
// composé (la bonne réponse dépendrait de la phrase).
const AMBIGUOUS_AUX = [
	'monter', 'remonter', 'descendre', 'redescendre', 'sortir', 'ressortir', 'rentrer',
	'retourner', 'passer', 'apparaître', 'accourir', 'convenir', 'disparaître'
];

// ────────────────────────────────────────────────────────────────────────────
// Utilitaires
// ────────────────────────────────────────────────────────────────────────────

const bare = conj.bare;
const isPronominal = (raw) => /^(se |s')/.test(String(raw || '').trim().toLowerCase());

/** Verbe de base dont `verb` est un dérivé (devenir → venir), ou null. */
function baseOf(verb) {
	for (const base of Object.keys(DERIVED)) if (DERIVED[base].includes(verb)) return base;
	return null;
}

/**
 * Applique à une forme de la base la transformation base → dérivé
 * (même logique que conjugaison.js) : venu → devenu, reçu → aperçu.
 */
function derive(verb, base, form) {
	let common = 0;
	while (common < base.length && verb[verb.length - 1 - common] === base[base.length - 1 - common]) common++;
	const cut = base.length - common;
	return verb.slice(0, verb.length - common) + form.slice(cut);
}

/** Radical d'un verbe du 1er groupe devant une terminaison en a / o (ç, ge). */
function softStem(stem, ending) {
	if (!/^[aâo]/.test(ending)) return stem;
	if (stem.endsWith('c')) return stem.slice(0, -1) + 'ç';
	if (stem.endsWith('g')) return stem + 'e';
	return stem;
}

const uniq = (arr) => arr.filter((x, i) => arr.indexOf(x) === i);

// ────────────────────────────────────────────────────────────────────────────
// Temps simples
// ────────────────────────────────────────────────────────────────────────────

const IMP_ENDINGS = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const FUT_ENDINGS = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];

function imparfait(verb) {
	if (verb === 'être') return IMP_ENDINGS.map((e) => ['ét' + e]);
	if (verb !== 'aller' && verb.endsWith('er') && !IRREGULAR[verb]) {
		const stem = verb.slice(0, -2);
		return IMP_ENDINGS.map((e) => [softStem(stem, e) + e]);
	}
	// Radical de « nous » au présent : nous finissons → finiss-.
	const present = conj.conjugate(verb);
	if (!present) return null;
	const stems = present[3].map((f) => f.replace(/ons$/, ''));
	return IMP_ENDINGS.map((e) => stems.map((s) => s + e));
}

/** Radicaux du futur (variantes acceptées, la 1re = usuelle). */
function futureStems(verb) {
	if (FUTURE_STEM[verb]) return FUTURE_STEM[verb].split('|');
	const base = baseOf(verb);
	if (base && FUTURE_STEM[base]) return FUTURE_STEM[base].split('|').map((s) => derive(verb, base, s));
	if (verb.endsWith('er') && conj.verbGroup(verb) === 1) {
		const stem = verb.slice(0, -2);
		switch (conj.firstGroupRule(verb)) {
			case 'oyer':
				return [stem.slice(0, -1) + 'ier'];
			case 'ayer':
				return [stem.slice(0, -1) + 'ier', verb];
			case 'double':
				return [stem + stem.slice(-1) + 'er'];
			case 'grave':
				return [conj.graveOnLastE(stem) + 'er'];
			case 'double_reform':
				return [stem + stem.slice(-1) + 'er', conj.graveOnLastE(stem) + 'er'];
			case 'e_grave':
				return [conj.graveOnLastE(stem) + 'er'];
			case 'e_acute':
				// je préférerai (orthographe traditionnelle), je préfèrerai (1990).
				return [verb, stem.replace(/é((?:gu|qu|[^aeiouyéèêëàâîïôûù])+)$/, 'è$1') + 'er'];
			default:
				return [verb];
		}
	}
	if (!conj.conjugate(verb)) return null;
	if (verb.endsWith('re')) {
		const stem = verb.slice(0, -1); // prendre → prendr
		return AITRE.includes(verb) ? conj.withCircumflexVariant(stem) : [stem];
	}
	return [verb]; // finir, partir, ouvrir…
}

function futur(verb, endings) {
	const stems = futureStems(verb);
	if (!stems) return null;
	return (endings || FUT_ENDINGS).map((e) => uniq(stems.map((s) => s + e)));
}

function passeSimple(verb) {
	let spec = PS_IRREGULAR[verb];
	if (!spec) {
		const base = baseOf(verb);
		if (base && PS_IRREGULAR[base]) {
			const [type, stem] = PS_IRREGULAR[base].split(':');
			return PS_ENDINGS[type].map((e) => [derive(verb, base, stem + e)]);
		}
	}
	if (verb === 'haïr') return ['haïs', 'haïs', 'haït', 'haïmes', 'haïtes', 'haïrent'].map((f) => [f]);
	if (!spec) {
		if (SECOND_GROUP.includes(verb)) spec = 'i:' + verb.slice(0, -2);
		else if (LIKE_ER.includes(verb)) spec = 'i:' + verb.slice(0, -2);
		else if (DRE.includes(verb)) spec = 'i:' + verb.slice(0, -2);
		else if (INDRE.includes(verb)) spec = 'i:' + verb.slice(0, -4) + 'gn';
		else if (UIRE.includes(verb)) spec = 'i:' + verb.slice(0, -2) + 's';
		else if (AITRE.includes(verb)) spec = 'u:' + verb.slice(0, -5);
		else if (verb.endsWith('er') && conj.verbGroup(verb) === 1) spec = 'a:' + verb.slice(0, -2);
		else return null;
	}
	const [type, stem] = spec.split(':');
	return PS_ENDINGS[type].map((e) => [(type === 'a' ? softStem(stem, e) : stem) + e]);
}

// ────────────────────────────────────────────────────────────────────────────
// Participe passé, auxiliaire, temps composés
// ────────────────────────────────────────────────────────────────────────────

/** Participe passé au masculin singulier, ou null. */
function participle(rawVerb) {
	const verb = bare(rawVerb);
	if (PARTICIPLE[verb]) return PARTICIPLE[verb];
	const base = baseOf(verb);
	if (base && PARTICIPLE[base]) return derive(verb, base, PARTICIPLE[base]);
	if (LIKE_ER.includes(verb)) return /[vf]rir$/.test(verb) ? verb.slice(0, -3) + 'ert' : verb.slice(0, -2) + 'i';
	if (DRE.includes(verb)) return verb.slice(0, -2) + 'u';
	if (INDRE.includes(verb)) return verb.slice(0, -4) + 'nt';
	if (UIRE.includes(verb)) return verb.slice(0, -2) + 't';
	if (AITRE.includes(verb)) return verb.slice(0, -5) + 'u';
	if (SECOND_GROUP.includes(verb)) return verb.slice(0, -2) + 'i';
	if (verb.endsWith('er') && conj.verbGroup(verb) === 1) return verb.slice(0, -2) + 'é';
	return null;
}

/** Participe accordé : gender 'm' | 'f', plural true/false. */
function agree(pp, gender, plural) {
	if (pp === 'dû') return gender === 'f' ? (plural ? 'dues' : 'due') : plural ? 'dus' : 'dû';
	let f = pp;
	if (gender === 'f') f += 'e';
	if (plural && !/[sx]$/.test(f)) f += 's';
	return f;
}

/** 'être' ou 'avoir' (emploi sans complément d'objet pour monter, sortir…). */
function auxiliary(rawVerb) {
	if (isPronominal(rawVerb)) return 'être';
	return ETRE_VERBS.includes(bare(rawVerb)) ? 'être' : 'avoir';
}

/**
 * Formes d'un temps composé pour chaque personne.
 * gender : 'm', 'f' ou null (les deux, masculin d'abord). Avec « avoir », le
 * participe ne s'accorde pas (pas de COD placé avant dans nos exercices).
 */
function compound(rawVerb, tense, gender) {
	const pp = participle(rawVerb);
	if (!pp) return null;
	const aux = auxiliary(rawVerb);
	const auxForms = simpleTense(aux, COMPOUND[tense]);
	return auxForms.map((a, p) => {
		if (aux === 'avoir') return [a[0] + ' ' + pp];
		const plural = p >= 3;
		const genders = gender ? [gender] : ['m', 'f'];
		return uniq(genders.map((g) => a[0] + ' ' + agree(pp, g, plural)));
	});
}

function simpleTense(verb, tense) {
	switch (tense) {
		case 'present':
			return conj.conjugate(verb);
		case 'imparfait':
			return imparfait(verb);
		case 'futur':
			return futur(verb);
		case 'conditionnel':
			return futur(verb, IMP_ENDINGS);
		case 'passe_simple':
			return passeSimple(verb);
		default:
			return null;
	}
}

/**
 * Formes du verbe à un temps : [[formes acceptées pour je], …], ou null.
 * opts.gender ('m' | 'f') : accord du participe avec « être ».
 */
function tenseForms(rawVerb, tense, opts) {
	const verb = bare(rawVerb);
	if (!conj.conjugate(verb)) return null;
	if (COMPOUND[tense]) return compound(rawVerb, tense, opts && opts.gender);
	return simpleTense(verb, tense);
}

/** Formes acceptées pour une personne ('1s'…'3p'), ou null. */
function tensePerson(rawVerb, tense, person, opts) {
	const forms = tenseForms(rawVerb, tense, opts);
	const i = conj.PERSONS.indexOf(person);
	if (!forms || i < 0) return null;
	return forms[i];
}

/**
 * Temps et personnes pour lesquels `given` est une forme du verbe :
 * [{ tense, person }]. Sert à expliquer une erreur (« c'est l'imparfait »)
 * et à vérifier qu'une forme n'est pas ambiguë (« il finit » : présent et
 * passé simple).
 */
function analyzeForm(rawVerb, given, normalize) {
	const n = normalize(given);
	const out = [];
	for (const tense of TENSES) {
		const forms = tenseForms(rawVerb, tense);
		if (!forms) continue;
		conj.PERSONS.forEach((p, i) => {
			if (forms[i].some((f) => normalize(f) === n)) out.push({ tense, person: p });
		});
	}
	return out;
}

// ────────────────────────────────────────────────────────────────────────────
// Explications (sans LLM)
// ────────────────────────────────────────────────────────────────────────────

const PRONOUN_OF = conj.SUBJECT_OF; // je, tu, il, nous, vous, ils
const REFLEXIVE_OF = ['me', 'te', 'se', 'nous', 'vous', 'se'];

/** « je chantais, tu chantais, … » (élisions de je / me / te / se). */
function tenseParadigm(rawVerb, tense) {
	const forms = tenseForms(rawVerb, tense, { gender: 'm' });
	if (!forms) return '';
	const pronominal = isPronominal(rawVerb);
	const elide = (w, next) => (/^(je|me|te|se)$/.test(w) && conj.elidesBefore(next) ? `${w.slice(0, -1)}'` : `${w} `);
	return forms
		.map((f, i) => {
			const v = f[0];
			if (pronominal) return elide(PRONOUN_OF[i], REFLEXIVE_OF[i]) + elide(REFLEXIVE_OF[i], v) + v;
			return elide(PRONOUN_OF[i], v) + v;
		})
		.join(', ');
}

function groupOf(verb) {
	return conj.verbGroup(verb);
}

/** Explication de la forme attendue de (verbe, temps, personne). */
function explainTense(rawVerb, tense, person, opts) {
	if (tense === 'present') return conj.explainForm(rawVerb, person);
	const verb = bare(rawVerb);
	const shown = String(rawVerb || '').trim().toLowerCase();
	const forms = tensePerson(rawVerb, tense, person, opts);
	if (!forms) return '';
	const form = forms[0];
	const group = groupOf(verb);
	const par = tenseParadigm(rawVerb, tense);

	if (tense === 'imparfait') {
		if (verb === 'être') return `« être » est irrégulier à l'imparfait (radical ét-) : ${par}.`;
		if (group === 1 && verb.endsWith('cer') && !['1p', '2p'].includes(person)) {
			return `Devant a, le c prend une cédille pour qu'on entende « s » : ${form} (mais nous ${tensePerson(verb, tense, '1p')[0]}).`;
		}
		if (group === 1 && verb.endsWith('ger') && !['1p', '2p'].includes(person)) {
			return `Devant a, on garde un e après le g pour qu'on entende « j » : ${form} (mais nous ${tensePerson(verb, tense, '1p')[0]}).`;
		}
		if (['1p', '2p'].includes(person) && /[iy]$/.test(form.replace(/(ions|iez)$/, ''))) {
			return `Avec nous et vous, on garde le ${form.replace(/(ions|iez)$/, '').slice(-1)} du radical puis on ajoute -ions, -iez : ${form}.`;
		}
		const nous = (conj.conjugatePerson(verb, '1p') || [''])[0];
		return `À l'imparfait, on prend le radical de « nous » au présent (nous ${nous} → ${nous.replace(/ons$/, '')}-) et on ajoute -ais, -ais, -ait, -ions, -iez, -aient : ${par}.`;
	}

	if (tense === 'futur' || tense === 'conditionnel') {
		const endings = tense === 'futur' ? '-ai, -as, -a, -ons, -ez, -ont' : '-ais, -ais, -ait, -ions, -iez, -aient';
		const stem = futureStems(verb)[0];
		const cond = tense === 'conditionnel' ? ' (le radical du futur + les terminaisons de l\'imparfait)' : '';
		if (group === 1 || group === 2) {
			if (stem !== verb) {
				const how = {
					double: `double le ${verb.slice(-3, -2)}`,
					double_reform: `double le ${verb.slice(-3, -2)}`,
					grave: 'prend un accent grave',
					e_grave: 'change son e en è',
					oyer: 'change son y en i',
					ayer: 'peut changer son y en i'
				}[conj.firstGroupRule(verb)] || 'change de radical';
				return `Au ${TENSE_LABELS[tense]}, « ${verb} » ${how} : ${stem}-, puis ${endings}${cond} : ${par}.`;
			}
			const mute = group === 1 ? ` Le e de « ${verb} » ne s'entend pas toujours, mais il s'écrit.` : '';
			return `Au ${TENSE_LABELS[tense]}, on garde l'infinitif en entier et on ajoute ${endings}${cond} : ${par}.${mute}`;
		}
		if (FUTURE_STEM[verb] || (baseOf(verb) && FUTURE_STEM[baseOf(verb)])) {
			return `Au ${TENSE_LABELS[tense]}, « ${shown} » a un radical irrégulier : ${stem}-. On ajoute ${endings}${cond} : ${par}.`;
		}
		if (verb.endsWith('re')) {
			return `Au ${TENSE_LABELS[tense]}, on enlève le e final de l'infinitif (${verb} → ${stem}-) et on ajoute ${endings}${cond} : ${par}.`;
		}
		return `Au ${TENSE_LABELS[tense]}, on part de l'infinitif (${stem}-) et on ajoute ${endings}${cond} : ${par}.`;
	}

	if (tense === 'passe_simple') {
		if (group === 1 || verb === 'aller') {
			const soft = /[cg]er$/.test(verb) && person !== '3p' ? ` Devant a, ${verb.endsWith('cer') ? 'le c prend une cédille' : 'on garde un e après le g'}.` : '';
			return `Au passé simple, les verbes en -er se terminent par -ai, -as, -a, -âmes, -âtes, -èrent : ${par}.${soft}`;
		}
		if (group === 2) return `Au passé simple, les verbes du 2e groupe se terminent par -is, -is, -it, -îmes, -îtes, -irent : ${par}.`;
		const type = (passeSimple(verb)[2][0].match(/(it|ut|int)$/) || [''])[0];
		const kind = { it: '-is, -is, -it, -îmes, -îtes, -irent', ut: '-us, -us, -ut, -ûmes, -ûtes, -urent', int: '-ins, -ins, -int, -înmes, -întes, -inrent' }[type];
		return `Au passé simple, « ${shown} » se conjugue en ${kind} : ${par}.`;
	}

	// Temps composés.
	const aux = auxiliary(rawVerb);
	const auxTense = COMPOUND[tense] === 'present' ? 'au présent' : "à l'imparfait";
	const pp = participle(verb);
	const ppNote = group === 1 ? '' : group === 2 ? ` Participe passé en -i : ${pp}.` : ` Participe passé de « ${verb} » : ${pp}.`;
	if (aux === 'avoir') {
		return `${TENSE_LABELS[tense][0].toUpperCase() + TENSE_LABELS[tense].slice(1)} = auxiliaire avoir ${auxTense} + participe passé : ${form}. Avec avoir, le participe passé ne s'accorde pas avec le sujet.${ppNote}`;
	}
	const why = isPronominal(rawVerb) ? 'Les verbes pronominaux' : `« ${verb} »`;
	return `${TENSE_LABELS[tense][0].toUpperCase() + TENSE_LABELS[tense].slice(1)} = auxiliaire être ${auxTense} + participe passé. ${why} se conjugue${isPronominal(rawVerb) ? 'nt' : ''} avec être : le participe passé s'accorde avec le sujet (en genre et en nombre) : ${form}.${ppNote}`;
}

module.exports = {
	TENSES,
	TENSE_LABELS,
	TENSE_AT,
	COMPOUND,
	ETRE_VERBS,
	AMBIGUOUS_AUX,
	tenseForms,
	tensePerson,
	participle,
	agree,
	auxiliary,
	analyzeForm,
	explainTense,
	tenseParadigm,
	futureStems
};
