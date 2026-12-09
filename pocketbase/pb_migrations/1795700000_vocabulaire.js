/// <reference path="../pb_data/types.d.ts" />

// Vocabulaire : familles de mots, préfixes, suffixes (programme CE2 → 6e).
//
// rule_type « vocab » : exercices tirés d'un lexique écrit à la main
// (pb_hooks/lib/vocab_data.js), sans IA. config.generator choisit l'exercice.
// config.hard_mode = 'writing' : en mode difficile, l'élève écrit le mot au
// lieu de choisir parmi trois propositions.

migrate(
	(app) => {
		const rules = app.findCollectionByNameOrId('rules');
		rules.fields.getByName('rule_type').values = ['multiple_choice', 'free_text', 'qcm', 'span', 'punctuation', 'transform', 'vocab'];
		rules.fields.getByName('category').values = ['orthographe', 'grammaire', 'conjugaison', 'vocabulaire'];
		app.save(rules);

		const common = { category: 'vocabulaire', rule_type: 'vocab', candidates: null, groups: null, examples: null };
		const seed = [
			{
				id: 'vocab-intrus',
				display_name: "Familles de mots : trouver l'intrus",
				short_description:
					"Les mots d'une même famille ont le même radical et un sens proche : jardin, jardinier, jardiner. Attention aux mots qui leur ressemblent sans avoir le même sens : « jarre » n'est pas de la famille de « jardin ».",
				difficulty_hint: 'CE2',
				config: { generator: 'vocab_intrus' }
			},
			{
				id: 'vocab-groupes',
				display_name: 'Familles de mots : regrouper les mots',
				short_description:
					'Range les mots par familles. Les mots d\'une même famille ont le même radical et un sens proche : lent, lenteur, ralentir, lentement.',
				difficulty_hint: 'CE2',
				config: { generator: 'vocab_groupes' }
			},
			{
				id: 'vocab-tableau',
				display_name: 'Familles de mots : nom, verbe, adjectif',
				short_description:
					'Dans une famille, on trouve souvent un nom, un verbe, un adjectif (et un adverbe) : liberté, libérer, libre, librement. Complète chaque ligne avec des mots de la même famille.',
				difficulty_hint: 'CM1',
				config: { generator: 'vocab_tableau' }
			},
			{
				id: 'vocab-prefixe',
				display_name: 'Préfixes : trouver le mot sans préfixe',
				short_description:
					"Un préfixe se place devant un mot pour en former un autre : re + faire = refaire. Dans « regard », on ne peut pas enlever « re » : il n'y a pas de préfixe.",
				difficulty_hint: 'CM1',
				config: { generator: 'vocab_prefixe' }
			},
			{
				id: 'vocab-contraire',
				display_name: 'Préfixes : former le contraire',
				short_description:
					'Les préfixes in-, dé- (dés-), dis-, mal- et mé- forment des contraires. Devant m, b, p, in- devient im- (impossible) ; devant l, il- (illisible) ; devant r, ir- (irréel).',
				difficulty_hint: 'CE2',
				config: { generator: 'vocab_contraire', hard_mode: 'writing' }
			},
			{
				id: 'vocab-suffixe',
				display_name: 'Suffixes : former des adverbes et des adjectifs',
				short_description:
					"Un suffixe se place à la fin d'un mot : lent → lentement (adverbe), courage → courageux (adjectif). Pour l'adverbe, on part de l'adjectif au féminin ; -ant donne -amment et -ent donne -emment.",
				difficulty_hint: 'CM1',
				config: { generator: 'vocab_suffixe', hard_mode: 'writing' }
			}
		];
		for (const data of seed) {
			let r;
			try {
				r = app.findRecordById('rules', data.id);
			} catch (_) {
				r = new Record(rules);
			}
			r.load(Object.assign({}, common, data));
			app.save(r);
		}
	},
	(app) => {
		for (const id of ['vocab-intrus', 'vocab-groupes', 'vocab-tableau', 'vocab-prefixe', 'vocab-contraire', 'vocab-suffixe']) {
			try {
				app.delete(app.findRecordById('rules', id));
			} catch (_) {}
		}
		const rules = app.findCollectionByNameOrId('rules');
		rules.fields.getByName('rule_type').values = ['multiple_choice', 'free_text', 'qcm', 'span', 'punctuation', 'transform'];
		rules.fields.getByName('category').values = ['orthographe', 'grammaire', 'conjugaison'];
		app.save(rules);
	}
);
