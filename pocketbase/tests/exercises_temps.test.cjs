// Exercices de conjugaison aux autres temps (lib/exercises.js + lib/temps.js).
const ex = require('./load.cjs')('exercises.js');
let fail = 0;
const ok = (c, m) => {
	if (!c) {
		fail++;
		console.log('✗', m);
	}
};

// Tirage : temps imposé, genre pour être à la 3e personne, pas d'auxiliaire ambigu.
for (const tense of ['imparfait', 'futur', 'passe_simple', 'passe_compose', 'plus_que_parfait']) {
	for (let k = 0; k < 20; k++) {
		const a = ex.pickConjAssignments({ config: { pool: 'present', tense } }, 12, 'CM2');
		ok(a.length === 12 && a.every((x) => x.tense === tense), `${tense} : temps imposé`);
		if (tense === 'passe_compose' || tense === 'plus_que_parfait') {
			ok(!a.some((x) => ['monter', 'descendre', 'sortir', 'passer', 'rentrer'].includes(x.verb)), 'pas d\'auxiliaire ambigu : ' + a.map((x) => x.verb));
			for (const x of a) {
				const etre = require('./load.cjs')('temps.js').auxiliary(x.verb) === 'être';
				ok(!!x.gender === (etre && (x.person === '3s' || x.person === '3p')), `genre seulement pour être + 3e personne : ${JSON.stringify(x)}`);
			}
		}
	}
}
{
	const a = ex.pickConjAssignments({ config: { pool: 'etre_pp', tense: 'passe_compose' } }, 10, 'CM2');
	ok(a.length === 10 && a.every((x) => x.tense === 'passe_compose' && x.category), 'accord PP : ' + JSON.stringify(a));
	const r = ex.pickConjAssignments({ config: { pool: 'present', tenses: 'revision' } }, 12, 'CM2');
	ok(new Set(r.map((x) => x.tense)).size >= 4, 'révision : plusieurs temps');
	ok(r.every((x) => x.category && !/groupe/.test(x.category)), 'révision : catégorie = temps');
	const ce2 = ex.pickConjAssignments({ config: { pool: 'present', tenses: 'revision' } }, 12, 'CE2');
	ok(!ce2.some((x) => x.tense === 'passe_simple'), 'révision CE2 : pas de passé simple');
}

// Validation : passé composé avec être et genre.
const A = (verb, person, tense, gender) => ({ verb, person, tense, gender, category: 'x' });
{
	const asg = [A('aller', '3s', 'passe_compose', 'f'), A('manger', '1s', 'passe_compose')];
	const v = ex.validateConj(
		{ text: "Léa {{1}} au marché. J'{{2}} une pomme.", blanks: [{ position: 1, verb: 'aller', person: '3s', subject: 'Léa' }, { position: 2, verb: 'manger', person: '1s', subject: 'je' }] },
		asg
	);
	ok(!v.error && v.blanks[0].correct === 'est allée' && v.blanks[0].accepted.length === 1 && v.blanks[1].correct === 'ai mangé', 'PC être f + avoir : ' + (v.error || JSON.stringify(v.blanks)));
	ok(v.blanks[0].tense === 'passe_compose' && v.blanks[0].gender === 'f', 'temps et genre gardés');
}
{
	// « il » pour un sujet imposé féminin → refus.
	const v = ex.validateConj({ text: 'Il {{1}} au marché.', blanks: [{ position: 1, verb: 'aller', person: '3s', subject: 'il' }] }, [A('aller', '3s', 'passe_compose', 'f')]);
	ok(!!v.error, 'genre du pronom vérifié');
	const v2 = ex.validateConj({ text: 'Le voisin {{1}} au marché.', blanks: [{ position: 1, verb: 'aller', person: '3s', subject: 'Le voisin' }] }, [A('aller', '3s', 'passe_compose', 'f')]);
	ok(!!v2.error, 'genre du déterminant vérifié');
}
{
	// Pronom COD devant avoir, négation, inversion : refus.
	const one = (text, a) => ex.validateConj({ text, blanks: [{ position: 1, verb: a.verb, person: a.person, subject: 'x' }] }, [a]).error;
	ok(!!one('La pomme ? Il la {{1}}.', A('manger', '3s', 'passe_compose')), 'COD « la » devant avoir');
	ok(!!one("Il l'{{1}} hier.", A('manger', '3s', 'passe_compose')), "COD « l' » devant avoir");
	ok(!!one('Les fruits que tu {{1}} sont bons.', A('manger', '2s', 'passe_compose')), '« que » devant avoir');
	ok(!!one("Il n'{{1}} pas.", A('manger', '3s', 'passe_compose')), 'négation');
	ok(!!one('Le chien nous {{1}} hier.', A('voir', '3s', 'passe_compose')), '« nous » COD devant avoir');
	ok(!!one('{{1}}-tu fini ?', A('finir', '2s', 'passe_compose')), 'inversion');
	ok(!one('Il {{1}} la pomme.', A('manger', '3s', 'passe_compose')), 'COD après le verbe : OK');
	ok(!one("Elle s'{{1}} tôt.", A("s'endormir", '3s', 'passe_compose', 'f')), 'pronominal + être : OK');
	ok(!one('Nous {{1}} ensemble.', A('chanter', '1p', 'passe_compose')), 'nous sujet + avoir : OK');
	// Temps simples : la négation est permise.
	ok(!one("Il ne {{1}} pas.", A('manger', '3s', 'imparfait')), 'négation à un temps simple : OK');
}
{
	// « on » + être : accord libre.
	const v = ex.validateConj({ text: 'Hier, on {{1}} à la plage.', blanks: [{ position: 1, verb: 'aller', person: '3s', subject: 'on' }] }, [A('aller', '3s', 'passe_compose', 'm')]);
	ok(!v.error && ['est allé', 'est allée', 'est allés', 'est allées'].every((f) => v.blanks[0].accepted.includes(f)), 'on + être : ' + (v.error || v.blanks[0].accepted));
}
{
	// Révision : le temps de chaque trou doit correspondre.
	const asg = [A('finir', '3p', 'passe_simple'), A('finir', '3p', 'futur')];
	const v = ex.validateConj(
		{ text: 'Ils {{1}} le travail. Demain, ils {{2}} le reste.', blanks: [{ position: 1, verb: 'finir', person: '3p', tense: 'passe_simple', subject: 'ils' }, { position: 2, verb: 'finir', person: '3p', tense: 'futur', subject: 'ils' }] },
		asg
	);
	ok(!v.error && v.blanks[0].correct === 'finirent' && v.blanks[1].correct === 'finiront', 'révision : ' + (v.error || JSON.stringify(v.blanks)));
	// Verbe pronominal du réservoir (« s'envoler ») : le LLM rend « envoler ».
	const v2 = ex.validateConj({ text: "Les oiseaux s'{{1}}.", blanks: [{ position: 1, verb: 'envoler', person: '3p', subject: 'Les oiseaux' }] }, [A("s'envoler", '3p', 'passe_compose', 'm')]);
	ok(!v2.error && v2.blanks[0].correct === 'sont envolés', 'pronominal : ' + (v2.error || v2.blanks[0].correct));
}

// Explications d'erreurs.
{
	const b = { verb: 'finir', person: '3s', tense: 'passe_simple', subject: 'il', correct: 'finit', accepted: ['finit'] };
	const e1 = ex.explainTypedError(Object.assign({}, b, { tense: 'imparfait', correct: 'finissait' }), 'finira');
	ok(/au futur/.test(e1) && /imparfait/.test(e1), 'autre temps : ' + e1);
	const e2 = ex.explainTypedError({ verb: 'aller', person: '3p', tense: 'passe_compose', gender: 'f', subject: 'les filles', correct: 'sont allées' }, 'sont allés');
	ok(/s'accorde/.test(e2) && /féminin pluriel/.test(e2), 'accord : ' + e2);
	const e3 = ex.explainTypedError({ verb: 'tomber', person: '3s', tense: 'passe_compose', gender: 'm', subject: 'il', correct: 'est tombé' }, 'a tombé');
	ok(/avec être/.test(e3), 'mauvais auxiliaire : ' + e3);
	const e4 = ex.explainTypedError({ verb: 'chanter', person: '3p', tense: 'imparfait', subject: 'les oiseaux', correct: 'chantaient' }, 'chantait');
	ok(/les oiseaux/.test(e4), 'autre personne : ' + e4);
}

// Grading au clavier : « ai  mangé » (espaces multiples) accepté.
{
	const exo = { rule: 'r', blanks: [{ position: 1, verb: 'manger', person: '1s', tense: 'passe_compose', accepted: ['ai mangé'], correct: 'ai mangé' }] };
	const g = ex.grade('free_text', exo, { 1: ' Ai   mangé ' });
	ok(g.score === 1, 'espaces multiples acceptés');
}

// QCM « retrouver le temps ».
{
	const rule = {
		candidates: ['présent', 'imparfait', 'futur', 'passé composé', 'passé simple', 'plus-que-parfait'],
		config: { check: 'tense', highlight: true }
	};
	const plan = ex.tenseQcmPlan(6, 'CM2');
	ok(Object.values(plan).reduce((a, b) => a + b, 0) === 6 && Object.keys(plan).length === 6, 'plan CM2 : ' + JSON.stringify(plan));
	const items = [
		['Demain, nous [[partirons]] tôt.', 'futur', 'partir'],
		['Autrefois, ils [[jouaient]] ici.', 'imparfait', 'jouer'],
		['Hier, elle [[est venue]] me voir.', 'passé composé', 'venir'],
		['Ce jour-là, les chevaliers [[partirent]] à l\'aube.', 'passé simple', 'partir'],
		['Quand je suis arrivé, ils [[avaient mangé]].', 'plus-que-parfait', 'manger'],
		['Maintenant, tu [[prends]] le bus.', 'présent', 'prendre']
	].map(([prompt, correct, verb]) => ({ prompt, correct, verb, explanation: 'x' }));
	const v = ex.validateQcm({ items }, rule, 6, plan);
	ok(!v.error, 'QCM temps valide : ' + v.error);
	ok(!v.error && v.blanks.every((b) => b.explanation.includes(b.correct === 'présent' ? 'présent' : b.correct)), 'explication calculée');
	// Forme ambiguë (présent et passé simple) : refusée.
	const amb = items.map((x) => (x.correct === 'présent' ? { prompt: 'Maintenant, il [[finit]] son dessin.', correct: 'présent', verb: 'finir', explanation: '' } : x));
	ok(!!ex.validateQcm({ items: amb }, rule, 6, plan).error, 'forme ambiguë refusée');
	// Mauvais temps : refusé.
	const bad = items.map((x) => (x.correct === 'futur' ? Object.assign({}, x, { correct: 'imparfait' }) : x));
	ok(!!ex.validateQcm({ items: bad }, rule, 6, plan).error, 'temps faux refusé');
	// Répartition non respectée : refusée.
	ok(!!ex.validateQcm({ items }, rule, 6, { présent: 2, imparfait: 1, futur: 1, 'passé composé': 1, 'passé simple': 1, 'plus-que-parfait': 0 }).error, 'répartition vérifiée');
}

console.log(fail ? `exercices (temps) : ${fail} échec(s)` : 'exercices (temps) : OK');
process.exit(fail ? 1 : 0);
