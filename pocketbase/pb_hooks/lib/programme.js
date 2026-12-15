// Correspondance entre le programme officiel de français et les notions de
// GramGame (cycle 3 : CM1, CM2, 6e — parties « Grammaire et orthographe
// grammaticale » et « Vocabulaire »).
//
// Source : programme de français pour le cycle 3, ministère de l'Éducation
// nationale (version d'avril 2025). Les intitulés des objectifs reprennent le
// texte officiel, parfois raccourci.
//
// coverage : 'full' (couvert), 'partial' (en partie), 'none' (pas encore),
//            'na' (hors du champ d'un exercice en ligne : lecture, oral…).
// rules    : identifiants des notions GramGame qui travaillent l'objectif.
// Le cycle 2 et le cycle 4 viendront compléter ce fichier.

const SOURCE = {
	title: 'Programme de français pour le cycle 3 (CM1, CM2, 6e)',
	url: 'https://www.education.gouv.fr/sites/default/files/programme-de-fran-ais-pour-le-cycle-3-439824.pdf',
	date: 'avril 2025'
};

const LEVELS = ['CM1', 'CM2', '6e'];

const HOMOPHONES = ['a-a', 'ou-ou', 'a-a-ou-ou', 'et-es-est', 'on-ont', 'son-sont', 'on-son-et', 'se-ce', 'ses-ces', 'se-ce-ses-ces', 'ni-ny', 'si-sy', 'ni-ny-si-sy'];
const MORPHO = ['vocab-intrus', 'vocab-groupes', 'vocab-tableau', 'vocab-prefixe', 'vocab-prefixes', 'vocab-contraire', 'vocab-suffixe', 'vocab-decoupe'];
const TRANSFOS = ['transfo-negative', 'transfo-interrogative', 'transfo-exclamative', 'transfo-imperative', 'transformations'];

// [id, niveaux, intitulé, couverture, notions, remarque]
const o = (id, levels, text, coverage, rules, note) => ({ id, levels, text, coverage, rules: rules || [], note: note || '' });

const DOMAINS = [
	{
		id: 'phrase',
		label: 'Grammaire : la phrase',
		chapters: [
			{
				label: 'Types et formes de phrases',
				objectives: [
					o('c1-types', ['CM1', 'CM2'], 'Identifier les trois types de phrases (déclaratif, interrogatif, impératif) et comprendre leurs effets', 'partial', ['transfo-interrogative', 'transfo-imperative', 'ponctuation'], "On transforme les phrases, mais on ne demande pas encore d'en reconnaître le type."),
					o('c1-formes', ['CM1', 'CM2'], 'Identifier les formes de phrases (négative, exclamative) et comprendre leurs effets', 'partial', ['transfo-negative', 'transfo-exclamative'], 'Même remarque : transformation oui, identification pas encore.'),
					o('c1-transfo', ['CM1', 'CM2'], "Transformer des phrases d'un type à un autre, d'une forme à une autre", 'full', TRANSFOS),
					o('c1-interro', ['CM1', 'CM2'], "Produire différentes formes de l'interrogation (inversion du sujet, est-ce que…) et employer le point d'interrogation", 'full', ['transfo-interrogative', 'ponctuation'])
				]
			},
			{
				label: 'Analyser une phrase simple',
				objectives: [
					o('c1-verbe', ['CM1', 'CM2'], "Consolider l'identification du verbe conjugué", 'none', [], 'Prévu : sélectionner le verbe conjugué dans une phrase.'),
					o('c1-sujet', ['CM1', 'CM2'], "Consolider l'identification du groupe sujet", 'full', ['retrouver-gns', 'pronom-gns']),
					o('c1-types-sujets', ['CM1', 'CM2'], 'Identifier les différents types de sujets (pronoms personnels, groupes nominaux, plusieurs noms)', 'partial', ['retrouver-gns', 'pronom-gns', 'accord-sujet-verbe']),
					o('c2-sujet-inverse', ['CM2'], 'Identifier le sujet inversé dans des cas simples', 'partial', ['accord-sujet-verbe'], "Présent dans les pièges de l'accord sujet-verbe, pas encore en exercice d'identification."),
					o('c2-groupes', ['CM2'], "Consolider l'identification du groupe sujet, du groupe verbal et du groupe circonstanciel", 'partial', ['retrouver-gns'], 'Groupe sujet seulement.'),
					o('c1-co-cc', ['CM1'], 'Distinguer le complément d\'objet du complément circonstanciel', 'none'),
					o('c1-cod-coi', ['CM1', 'CM2'], "Différencier complément d'objet direct (COD) et indirect (COI)", 'none'),
					o('c1-cc', ['CM1'], 'Identifier les groupes circonstanciels (sans les distinguer)', 'none'),
					o('c2-cc', ['CM2'], 'Différencier les compléments circonstanciels de temps, de lieu, de cause', 'none'),
					o('c2-attribut', ['CM2'], "Différencier attribut du sujet et complément d'objet", 'none'),
					o('c1-manip', ['CM1', 'CM2'], 'Utiliser les manipulations syntaxiques : déplacement, suppression, remplacement, ajout, encadrement', 'none')
				]
			},
			{
				label: 'Se repérer dans la phrase complexe',
				objectives: [
					o('c2-complexe', ['CM2'], 'Distinguer phrase simple et phrase complexe à partir du repérage des verbes conjugués', 'none'),
					o('6-proposition', ['6e'], 'Comprendre la notion de proposition ; distinguer phrase simple et phrase complexe', 'none'),
					o('6-articulation', ['6e'], 'Juxtaposition, coordination, subordination ; rôle des conjonctions de coordination et de subordination', 'none')
				]
			},
			{
				label: 'Analyser une phrase (6e)',
				objectives: [
					o('6-constituants', ['6e'], 'Identifier tous les constituants de la phrase simple dans des phrases plus complexes', 'none'),
					o('6-attribut-cod', ['6e'], 'Opposer et distinguer attribut du sujet et COD', 'none'),
					o('6-construction', ['6e'], 'Utiliser les manipulations syntaxiques et la construction du verbe pour reconnaître les constituants', 'none')
				]
			}
		]
	},
	{
		id: 'mots',
		label: 'Grammaire : nature des mots et groupe nominal',
		chapters: [
			{
				label: 'Nature et fonction',
				objectives: [
					o('c1-nature-fonction', ['CM1', 'CM2'], 'Connaître et distinguer les notions de nature (classe grammaticale) et de fonction', 'none'),
					o('c2-groupes-fonctionnels', ['CM2'], 'Distinguer les classes de mots et la nature des groupes fonctionnels', 'none')
				]
			},
			{
				label: 'Identifier les mots selon leur nature',
				objectives: [
					o('c1-determinants', ['CM1'], 'Identifier et nommer les déterminants : articles définis, indéfinis, possessifs, démonstratifs', 'partial', ['ses-ces', 'se-ce-ses-ces'], 'Seulement ses (possessif) / ces (démonstratif), par les homophones.'),
					o('c1-conj-coord', ['CM1'], 'Identifier et nommer les conjonctions de coordination', 'partial', ['et-es-est', 'ni-ny'], 'Seulement « et » et « ni », par les homophones.'),
					o('c1-adverbes', ['CM1'], 'Identifier et nommer les adverbes les plus fréquents (invariables)', 'partial', ['vocab-suffixe'], 'Formation des adverbes en -ment.'),
					o('c1-pronoms', ['CM1', 'CM2'], 'Distinguer les pronoms personnels sujets des pronoms personnels compléments', 'partial', ['pronom-gns'], 'Pronoms sujets seulement.'),
					o('c1-pronom-sujet', ['CM1'], 'Remplacer un groupe nominal sujet par un pronom personnel sujet', 'full', ['pronom-gns']),
					o('c1-pronom-objet', ['CM1'], 'Remplacer un groupe nominal objet par un pronom personnel objet', 'none'),
					o('c2-prepositions', ['CM2'], 'Identifier et nommer les prépositions', 'partial', ['a-a'], 'Seulement « à », par l\'homophone a / à.'),
					o('c2-conj-sub', ['CM2'], 'Identifier et nommer les conjonctions de subordination', 'none'),
					o('c2-pronoms-cod', ['CM2'], "Identifier les pronoms personnels compléments d'objet ; connaître les variations du pronom personnel", 'none'),
					o('6-antecedent', ['6e'], 'Préciser la fonction des pronoms personnels et les relier à leur antécédent', 'none'),
					o('6-gn', ['6e'], 'Identifier le groupe nominal, quelle que soit sa fonction', 'partial', ['retrouver-gns'], 'Groupe nominal sujet seulement.')
				]
			},
			{
				label: 'Analyser le groupe nominal',
				objectives: [
					o('c1-gn', ['CM1'], 'Repérer les groupes nominaux et nommer leurs éléments (dét. + nom, dét. + nom + adj.)', 'none'),
					o('c1-noyau', ['CM1'], 'Repérer et nommer le nom noyau', 'none'),
					o('c1-epithete', ['CM1'], "Aborder la notion d'épithète", 'none'),
					o('c2-expansion', ['CM2'], "Aborder l'expansion du nom (adjectif, groupe nominal prépositionnel) et le complément du nom", 'none'),
					o('c2-epithete-attribut', ['CM2'], 'Différencier épithète et attribut du sujet', 'none'),
					o('6-epithete-cdn', ['6e'], 'Différencier épithète et complément du nom', 'none')
				]
			}
		]
	},
	{
		id: 'accords',
		label: 'Orthographe grammaticale',
		chapters: [
			{
				label: 'Classes de mots qui varient',
				objectives: [
					o('c1-variations', ['CM1', 'CM2'], 'Repérer les variations (genre, nombre, personne, temps) du déterminant, du nom, de l\'adjectif, du pronom et du verbe', 'none'),
					o('c1-var-det', ['CM1'], 'Connaître les variations des déterminants (articles, possessifs, démonstratifs)', 'none'),
					o('c1-nom-verbe', ['CM1'], 'Distinguer les variations du verbe de celles du nom (il élève / une élève)', 'none'),
					o('c2-outils', ['CM2'], 'Utiliser les outils de référence pour comprendre les variations', 'na', [], 'Cahier de référence, manuel : hors de l\'application.')
				]
			},
			{
				label: 'Accords dans le groupe nominal',
				objectives: [
					o('c1-accord-gn', ['CM1', 'CM2', '6e'], 'Réaliser la chaîne d\'accords dans le groupe nominal (genre et nombre des noms, adjectifs, déterminants)', 'none', [], 'Prévu : transformer le genre et le nombre de groupes nominaux.'),
					o('c2-pluriels', ['CM2', '6e'], 'Pluriels irréguliers (-x, -al / -aux) et marques du féminin', 'none')
				]
			},
			{
				label: 'Accord du sujet et du verbe',
				objectives: [
					o('c1-donneur', ['CM1', 'CM2', '6e'], 'Repérer le sujet du verbe (le nom noyau d\'un groupe nominal) et accorder le verbe', 'partial', ['accord-sujet-verbe', 'retrouver-gns'], 'Accord travaillé au présent seulement.'),
					o('c1-marques-personne', ['CM1'], 'Mémoriser les marques de personne des verbes fréquents aux temps étudiés', 'full', ['present-indicatif', 'conj-imparfait', 'conj-futur', 'conj-passe-compose', 'accord-sujet-verbe']),
					o('c1-varier', ['CM1'], 'Transformer des phrases en faisant varier le temps ou le sujet, en respectant les chaînes d\'accord', 'none'),
					o('c2-inverse', ['CM2'], 'Repérer les sujets inversés, d\'abord dans des phrases simples puis plus complexes', 'partial', ['accord-sujet-verbe']),
					o('c2-attribut-accord', ['CM2'], 'Accorder le verbe avec le sujet et l\'attribut avec le sujet', 'partial', ['accord-sujet-verbe', 'accord-pp-etre'], "L'accord de l'attribut (« elles sont grandes ») n'est pas encore travaillé.")
				]
			}
		]
	},
	{
		id: 'conjugaison',
		label: 'Conjugaison',
		chapters: [
			{
				label: 'Temps à mémoriser',
				objectives: [
					o('c1-temps', ['CM1'], 'Présent, imparfait, futur, passé composé : être, avoir, 1er et 2e groupes, faire, aller, dire, venir, pouvoir, voir, vouloir, prendre', 'full', ['present-indicatif', 'conj-imparfait', 'conj-futur', 'conj-passe-compose', 'conj-revision-temps', 'groupe-verbe']),
					o('c2-temps', ['CM2'], 'Passé simple et plus-que-parfait : être, avoir, 1er et 2e groupes, faire, aller, dire, venir, pouvoir, voir, vouloir, prendre', 'full', ['conj-passe-simple', 'conj-plus-que-parfait', 'conj-revision-temps']),
					o('6-temps', ['6e'], 'Impératif présent et conditionnel présent', 'none', [], 'Le conjugueur sait déjà faire le conditionnel : il reste à créer les exercices.')
				]
			},
			{
				label: 'Temps composés',
				objectives: [
					o('c1-pc', ['CM1'], 'Connaître la composition du passé composé (auxiliaire + participe passé) et retrouver l\'infinitif', 'partial', ['conj-passe-compose', 'conj-trouver-temps'], "Retrouver l'infinitif d'un verbe conjugué n'est pas encore travaillé."),
					o('c2-composes', ['CM2', '6e'], 'Connaître la composition des temps composés (passé composé, plus-que-parfait)', 'full', ['conj-passe-compose', 'conj-plus-que-parfait', 'conj-trouver-temps']),
					o('c1-pp-etre', ['CM1', 'CM2', '6e'], 'Accorder le participe passé avec le sujet (auxiliaire être)', 'full', ['accord-pp-etre', 'conj-passe-compose', 'conj-plus-que-parfait']),
					o('c2-pp-cod', ['CM2', '6e'], 'Accorder le participe passé avec le COD placé avant (auxiliaire avoir)', 'none'),
					o('c1-negation', ['CM1', 'CM2'], 'Mettre à la forme négative un verbe à un temps composé (place de ne… pas)', 'none', [], 'La transformation négative existe, mais sans viser les temps composés.')
				]
			},
			{
				label: 'Radical et terminaisons',
				objectives: [
					o('c1-marques', ['CM1', 'CM2', '6e'], 'Identifier dans la terminaison la marque de temps et la marque de personne', 'partial', ['conj-trouver-temps'], 'On reconnaît le temps ; découper la terminaison est prévu.'),
					o('c1-marques-temps', ['CM1'], 'Connaître les marques de temps de l\'imparfait (-ai-, -i-) et du futur (-r-)', 'partial', ['conj-trouver-temps', 'conj-imparfait', 'conj-futur']),
					o('c1-radical', ['CM1', 'CM2', '6e'], 'Variations du radical des verbes du 1er groupe (-yer, -eler, -eter, -cer, -ger, e muet ou é) et du 3e groupe', 'full', ['present-indicatif', 'present-eter-eler', 'conj-imparfait', 'conj-futur', 'conj-passe-simple']),
					o('6-valeurs', ['6e'], 'Valeurs des temps : temps du discours, temps du récit', 'none')
				]
			}
		]
	},
	{
		id: 'vocabulaire',
		label: 'Vocabulaire',
		chapters: [
			{
				label: 'Enrichir son vocabulaire',
				objectives: [
					o('v1-contexte', ['CM1', 'CM2'], 'Comprendre les mots inconnus grâce à la morphologie et au contexte', 'partial', ['vocab-decoupe', 'vocab-intrus'], 'Morphologie oui, contexte non.'),
					o('v1-corpus', ['CM1', 'CM2', '6e'], 'Mémoriser et acquérir un vocabulaire précis dans différents univers de référence (toutes les disciplines)', 'none'),
					o('v2-dictionnaire', ['CM2'], 'Utiliser des dictionnaires', 'none', [], 'Prévu : ordre alphabétique, trouver le bon sens.'),
					o('6-strategies', ['6e'], 'Choisir une stratégie pour comprendre un mot inconnu (déduire, vérifier, rechercher)', 'partial', ['vocab-decoupe'])
				]
			},
			{
				label: 'Relations entre les mots',
				objectives: [
					o('v1-morpho', ['CM1', 'CM2'], 'Établir des relations morphologiques entre les mots (familles, préfixes, suffixes)', 'full', MORPHO),
					o('v1-semantique', ['CM1', 'CM2'], 'Établir des relations sémantiques entre les mots (mot générique et mots particuliers, gradation…)', 'none'),
					o('v1-syn-ant', ['CM1', '6e'], 'Synonymes et antonymes (de la même classe grammaticale)', 'partial', ['vocab-contraire'], 'Contraires formés avec un préfixe seulement.'),
					o('v2-polysemie', ['CM2', '6e'], 'Comprendre et employer les mots polysémiques selon le contexte', 'none'),
					o('6-composes', ['6e'], 'Composer et décomposer des mots ; différencier mots simples, dérivés et composés', 'partial', ['vocab-decoupe', 'vocab-prefixes'], 'Pas encore de mots composés.'),
					o('6-etymologie', ['6e'], "S'initier à l'étymologie et à l'évolution du sens des mots", 'none')
				]
			},
			{
				label: 'Réemployer et orthographier',
				objectives: [
					o('v1-reemploi', ['CM1', 'CM2', '6e'], "Réemployer à l'oral et à l'écrit les mots appris, en respectant le registre de langue", 'na', [], 'Production orale et écrite : hors de l\'application.'),
					o('v1-frequents', ['CM1', 'CM2', '6e'], 'Écrire correctement les mots les plus fréquents en s\'appuyant sur les régularités et la formation des mots', 'partial', HOMOPHONES.concat(['vocab-suffixe', 'vocab-contraire']), 'Homophones grammaticaux et mots dérivés ; pas encore de dictée de mots.'),
					o('v1-morpho-ortho', ['CM1'], "S'appuyer sur la morphologie des mots pour les orthographier", 'partial', ['vocab-tableau', 'vocab-suffixe', 'vocab-contraire'])
				]
			}
		]
	}
];

/** Programme filtré par niveau, avec le nom des notions, et les notions hors programme. */
function programme(rules, level) {
	const byId = new Map(rules.map((r) => [r.id, r]));
	const used = new Set();
	const domains = DOMAINS.map((d) => ({
		id: d.id,
		label: d.label,
		chapters: d.chapters
			.map((c) => ({
				label: c.label,
				objectives: c.objectives
					.filter((x) => !level || x.levels.includes(level))
					.map((x) => {
						x.rules.forEach((id) => used.add(id));
						return {
							id: x.id,
							levels: x.levels,
							text: x.text,
							coverage: x.coverage,
							note: x.note,
							rules: x.rules.filter((id) => byId.has(id)).map((id) => ({ id, display_name: byId.get(id).display_name, category: byId.get(id).category }))
						};
					})
			}))
			.filter((c) => c.objectives.length)
	})).filter((d) => d.chapters.length);
	const counts = { full: 0, partial: 0, none: 0, na: 0 };
	for (const d of domains) for (const c of d.chapters) for (const x of c.objectives) counts[x.coverage]++;
	// Notions utilisées par aucun objectif du cycle 3 (tous niveaux confondus).
	const all = new Set();
	for (const d of DOMAINS) for (const c of d.chapters) for (const x of c.objectives) x.rules.forEach((id) => all.add(id));
	const outside = rules.filter((r) => !all.has(r.id)).map((r) => ({ id: r.id, display_name: r.display_name, category: r.category }));
	return { source: SOURCE, levels: LEVELS, level: level || null, counts, domains, outside };
}

/** Tous les identifiants de notions cités (pour les tests). */
function referencedRules() {
	const all = new Set();
	for (const d of DOMAINS) for (const c of d.chapters) for (const x of c.objectives) x.rules.forEach((id) => all.add(id));
	return Array.from(all);
}

module.exports = { SOURCE, LEVELS, DOMAINS, programme, referencedRules };
