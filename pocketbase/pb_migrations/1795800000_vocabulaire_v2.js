/// <reference path="../pb_data/types.d.ts" />

// Vocabulaire V2 : découper un mot (préfixe / radical / suffixe) et trouver
// les préfixes qui forment un vrai mot avec une base (porter, venir…).
// config.hard_mode = 'no_hint' : le découpage ne dit plus s'il faut chercher
// un préfixe, un suffixe ou les deux.

migrate(
	(app) => {
		const rules = app.findCollectionByNameOrId('rules');
		const common = { category: 'vocabulaire', rule_type: 'vocab', candidates: null, groups: null, examples: null };
		const seed = [
			{
				id: 'vocab-decoupe',
				display_name: 'Radical, préfixe, suffixe : découper un mot',
				short_description:
					"Le radical est la partie commune aux mots d'une famille. Le préfixe se place devant (in-connu), le suffixe derrière (jardin-ier). Certains mots ont les deux : dé-mont-able.",
				difficulty_hint: 'CM1',
				config: { generator: 'vocab_decoupe', hard_mode: 'no_hint' }
			},
			{
				id: 'vocab-prefixes',
				display_name: 'Préfixes : former des mots avec une base',
				short_description:
					'Avec un même mot, on forme d\'autres mots en ajoutant un préfixe : porter → apporter, emporter, reporter, transporter. Mais « malporter » n\'existe pas !',
				difficulty_hint: 'CM1',
				config: { generator: 'vocab_prefixes' }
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
		for (const id of ['vocab-decoupe', 'vocab-prefixes']) {
			try {
				app.delete(app.findRecordById('rules', id));
			} catch (_) {}
		}
	}
);
