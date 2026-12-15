/// <reference path="../pb_data/types.d.ts" />

// Conjugaison du cycle 3 : imparfait, futur, passé composé, passé simple,
// plus-que-parfait, révision des temps, accord du participe passé avec être,
// et « retrouver le temps » (QCM). Réponses calculées par lib/temps.js.
//
// config (generator 'conj_present', texte à trous au clavier) :
//   tense   : temps imposé à tous les trous ;
//   tenses  : 'revision' → un temps par trou, selon le niveau ;
//   pool    : 'etre_pp' → verbes conjugués avec être (accord du participe).
// config (generator 'llm_qcm', check 'tense') : le serveur impose la
// répartition des temps et vérifie chaque forme avec le conjugueur.

migrate(
	(app) => {
		const rules = app.findCollectionByNameOrId('rules');
		const text = { category: 'conjugaison', rule_type: 'free_text', candidates: null, groups: null, examples: null };
		const seed = [
			{
				id: 'conj-imparfait',
				display_name: "Imparfait de l'indicatif",
				short_description:
					"Radical de « nous » au présent (nous finissons → finiss-) + -ais, -ais, -ait, -ions, -iez, -aient. « être » : j'étais. Devant a, -cer prend une cédille (je lançais) et -ger garde le e (je mangeais).",
				difficulty_hint: 'CM1',
				config: { generator: 'conj_present', pool: 'present', tense: 'imparfait' }
			},
			{
				id: 'conj-futur',
				display_name: 'Futur simple',
				short_description:
					"Infinitif + -ai, -as, -a, -ons, -ez, -ont (je chanterai, je finirai ; prendre → je prendrai). Radicaux irréguliers : je serai, j'aurai, j'irai, je ferai, je viendrai, je pourrai, je voudrai, je verrai.",
				difficulty_hint: 'CM1',
				config: { generator: 'conj_present', pool: 'present', tense: 'futur' }
			},
			{
				id: 'conj-passe-compose',
				display_name: 'Passé composé',
				short_description:
					"Auxiliaire avoir ou être au présent + participe passé (j'ai mangé, elle est partie). Avec être, le participe passé s'accorde avec le sujet ; avec avoir, il ne s'accorde pas avec le sujet.",
				difficulty_hint: 'CM1',
				config: { generator: 'conj_present', pool: 'present', tense: 'passe_compose' }
			},
			{
				id: 'conj-passe-simple',
				display_name: 'Passé simple',
				short_description:
					'Le temps du récit. Verbes en -er : -ai, -as, -a, -âmes, -âtes, -èrent. 2e groupe : -is, -is, -it, -îmes, -îtes, -irent. 3e groupe : en -is (il prit), en -us (il voulut) ou en -ins (il vint). être : il fut ; avoir : il eut.',
				difficulty_hint: 'CM2',
				config: { generator: 'conj_present', pool: 'present', tense: 'passe_simple' }
			},
			{
				id: 'conj-plus-que-parfait',
				display_name: 'Plus-que-parfait',
				short_description:
					"Auxiliaire avoir ou être à l'imparfait + participe passé (j'avais mangé, elle était partie). Il exprime une action passée qui a eu lieu AVANT une autre action passée.",
				difficulty_hint: 'CM2',
				config: { generator: 'conj_present', pool: 'present', tense: 'plus_que_parfait' }
			},
			{
				id: 'conj-revision-temps',
				display_name: 'Révision : tous les temps',
				short_description:
					"Chaque verbe est à conjuguer au temps indiqué : présent, imparfait, futur, passé composé, et à partir du CM1 passé simple et plus-que-parfait.",
				difficulty_hint: 'CM2',
				config: { generator: 'conj_present', pool: 'present', tenses: 'revision' }
			},
			{
				id: 'accord-pp-etre',
				display_name: 'Accord du participe passé avec être',
				short_description:
					"Avec l'auxiliaire être, le participe passé s'accorde en genre et en nombre avec le sujet : il est parti, elle est partie, ils sont partis, elles sont parties. Les verbes pronominaux se conjuguent aussi avec être (elle s'est endormie).",
				difficulty_hint: 'CM2',
				config: { generator: 'conj_present', pool: 'etre_pp', tense: 'passe_compose' }
			}
		];
		for (const data of seed) upsert(app, rules, Object.assign({}, text, data));

		upsert(app, rules, {
			id: 'conj-trouver-temps',
			category: 'conjugaison',
			display_name: "Retrouver le temps d'un verbe",
			short_description:
				"Un seul mot : présent, imparfait (-ais, -ait…), futur (-rai, -ra…) ou passé simple (-a, -it, -ut, -èrent…). Deux mots (auxiliaire + participe passé) : passé composé si l'auxiliaire est au présent, plus-que-parfait s'il est à l'imparfait.",
			rule_type: 'qcm',
			candidates: ['présent', 'imparfait', 'futur', 'passé composé', 'passé simple', 'plus-que-parfait'],
			groups: null,
			config: { generator: 'llm_qcm', check: 'tense', highlight: true },
			difficulty_hint: 'CM2',
			examples: [
				{ sentence: 'Demain, nous [[partirons]] tôt.', answer: 'futur' },
				{ sentence: 'Autrefois, les enfants [[jouaient]] dans la rue.', answer: 'imparfait' },
				{ sentence: "Ce jour-là, les chevaliers [[partirent]] à l'aube.", answer: 'passé simple' },
				{ sentence: 'Hier, Léa [[est allée]] au cinéma.', answer: 'passé composé' },
				{ sentence: 'Quand nous sommes arrivés, le train [[était parti]].', answer: 'plus-que-parfait' }
			]
		});
	},
	(app) => {
		for (const id of ['conj-imparfait', 'conj-futur', 'conj-passe-compose', 'conj-passe-simple', 'conj-plus-que-parfait', 'conj-revision-temps', 'accord-pp-etre', 'conj-trouver-temps']) {
			try {
				app.delete(app.findRecordById('rules', id));
			} catch (_) {}
		}
	}
);

function upsert(app, rules, data) {
	let r;
	try {
		r = app.findRecordById('rules', data.id);
	} catch (_) {
		r = new Record(rules);
	}
	r.load(data);
	app.save(r);
}
