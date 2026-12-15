// Conjugueur des autres temps (lib/temps.js).
const t = require('./load.cjs')('temps.js');
const c = require('./load.cjs')('conjugaison.js');
let fail = 0;
const check = (label, got, exp) => {
	if (got !== exp) {
		fail++;
		console.log('✗', label, '\n   got', got, '\n   exp', exp);
	}
};
const fmt = (forms) => (forms || []).map((f) => f.join('|')).join(',');

const EXPECT = {
	imparfait: {
		chanter: 'chantais,chantais,chantait,chantions,chantiez,chantaient',
		lancer: 'lançais,lançais,lançait,lancions,lanciez,lançaient',
		manger: 'mangeais,mangeais,mangeait,mangions,mangiez,mangeaient',
		payer: 'payais,payais,payait,payions,payiez,payaient',
		crier: 'criais,criais,criait,criions,criiez,criaient',
		être: 'étais,étais,était,étions,étiez,étaient',
		avoir: 'avais,avais,avait,avions,aviez,avaient',
		aller: 'allais,allais,allait,allions,alliez,allaient',
		finir: 'finissais,finissais,finissait,finissions,finissiez,finissaient',
		faire: 'faisais,faisais,faisait,faisions,faisiez,faisaient',
		dire: 'disais,disais,disait,disions,disiez,disaient',
		prendre: 'prenais,prenais,prenait,prenions,preniez,prenaient',
		voir: 'voyais,voyais,voyait,voyions,voyiez,voyaient',
		rire: 'riais,riais,riait,riions,riiez,riaient',
		peindre: 'peignais,peignais,peignait,peignions,peigniez,peignaient',
		connaître: 'connaissais,connaissais,connaissait,connaissions,connaissiez,connaissaient',
		haïr: 'haïssais,haïssais,haïssait,haïssions,haïssiez,haïssaient',
		appeler: 'appelais,appelais,appelait,appelions,appeliez,appelaient',
		venir: 'venais,venais,venait,venions,veniez,venaient'
	},
	futur: {
		chanter: 'chanterai,chanteras,chantera,chanterons,chanterez,chanteront',
		appeler: 'appellerai,appelleras,appellera,appellerons,appellerez,appelleront',
		jeter: 'jetterai,jetteras,jettera,jetterons,jetterez,jetteront',
		acheter: 'achèterai,achèteras,achètera,achèterons,achèterez,achèteront',
		lever: 'lèverai,lèveras,lèvera,lèverons,lèverez,lèveront',
		nettoyer: 'nettoierai,nettoieras,nettoiera,nettoierons,nettoierez,nettoieront',
		payer: 'paierai|payerai,paieras|payeras,paiera|payera,paierons|payerons,paierez|payerez,paieront|payeront',
		préférer: 'préférerai|préfèrerai,préféreras|préfèreras,préférera|préfèrera,préférerons|préfèrerons,préférerez|préfèrerez,préféreront|préfèreront',
		envoyer: 'enverrai,enverras,enverra,enverrons,enverrez,enverront',
		créer: 'créerai,créeras,créera,créerons,créerez,créeront',
		finir: 'finirai,finiras,finira,finirons,finirez,finiront',
		être: 'serai,seras,sera,serons,serez,seront',
		avoir: 'aurai,auras,aura,aurons,aurez,auront',
		aller: 'irai,iras,ira,irons,irez,iront',
		faire: 'ferai,feras,fera,ferons,ferez,feront',
		dire: 'dirai,diras,dira,dirons,direz,diront',
		venir: 'viendrai,viendras,viendra,viendrons,viendrez,viendront',
		devenir: 'deviendrai,deviendras,deviendra,deviendrons,deviendrez,deviendront',
		pouvoir: 'pourrai,pourras,pourra,pourrons,pourrez,pourront',
		vouloir: 'voudrai,voudras,voudra,voudrons,voudrez,voudront',
		voir: 'verrai,verras,verra,verrons,verrez,verront',
		revoir: 'reverrai,reverras,reverra,reverrons,reverrez,reverront',
		prévoir: 'prévoirai,prévoiras,prévoira,prévoirons,prévoirez,prévoiront',
		prendre: 'prendrai,prendras,prendra,prendrons,prendrez,prendront',
		apercevoir: 'apercevrai,apercevras,apercevra,apercevrons,apercevrez,apercevront',
		cueillir: 'cueillerai,cueilleras,cueillera,cueillerons,cueillerez,cueilleront',
		partir: 'partirai,partiras,partira,partirons,partirez,partiront',
		courir: 'courrai,courras,courra,courrons,courrez,courront',
		connaître: 'connaîtrai|connaitrai,connaîtras|connaitras,connaîtra|connaitra,connaîtrons|connaitrons,connaîtrez|connaitrez,connaîtront|connaitront',
		haïr: 'haïrai,haïras,haïra,haïrons,haïrez,haïront'
	},
	conditionnel: {
		chanter: 'chanterais,chanterais,chanterait,chanterions,chanteriez,chanteraient',
		être: 'serais,serais,serait,serions,seriez,seraient',
		pouvoir: 'pourrais,pourrais,pourrait,pourrions,pourriez,pourraient'
	},
	passe_simple: {
		chanter: 'chantai,chantas,chanta,chantâmes,chantâtes,chantèrent',
		lancer: 'lançai,lanças,lança,lançâmes,lançâtes,lancèrent',
		manger: 'mangeai,mangeas,mangea,mangeâmes,mangeâtes,mangèrent',
		aller: 'allai,allas,alla,allâmes,allâtes,allèrent',
		finir: 'finis,finis,finit,finîmes,finîtes,finirent',
		être: 'fus,fus,fut,fûmes,fûtes,furent',
		avoir: 'eus,eus,eut,eûmes,eûtes,eurent',
		faire: 'fis,fis,fit,fîmes,fîtes,firent',
		dire: 'dis,dis,dit,dîmes,dîtes,dirent',
		venir: 'vins,vins,vint,vînmes,vîntes,vinrent',
		devenir: 'devins,devins,devint,devînmes,devîntes,devinrent',
		tenir: 'tins,tins,tint,tînmes,tîntes,tinrent',
		prendre: 'pris,pris,prit,prîmes,prîtes,prirent',
		comprendre: 'compris,compris,comprit,comprîmes,comprîtes,comprirent',
		pouvoir: 'pus,pus,put,pûmes,pûtes,purent',
		vouloir: 'voulus,voulus,voulut,voulûmes,voulûtes,voulurent',
		voir: 'vis,vis,vit,vîmes,vîtes,virent',
		prévoir: 'prévis,prévis,prévit,prévîmes,prévîtes,prévirent',
		apercevoir: 'aperçus,aperçus,aperçut,aperçûmes,aperçûtes,aperçurent',
		devoir: 'dus,dus,dut,dûmes,dûtes,durent',
		rendre: 'rendis,rendis,rendit,rendîmes,rendîtes,rendirent',
		peindre: 'peignis,peignis,peignit,peignîmes,peignîtes,peignirent',
		conduire: 'conduisis,conduisis,conduisit,conduisîmes,conduisîtes,conduisirent',
		connaître: 'connus,connus,connut,connûmes,connûtes,connurent',
		naître: 'naquis,naquis,naquit,naquîmes,naquîtes,naquirent',
		ouvrir: 'ouvris,ouvris,ouvrit,ouvrîmes,ouvrîtes,ouvrirent',
		écrire: 'écrivis,écrivis,écrivit,écrivîmes,écrivîtes,écrivirent',
		vivre: 'vécus,vécus,vécut,vécûmes,vécûtes,vécurent',
		haïr: 'haïs,haïs,haït,haïmes,haïtes,haïrent',
		mettre: 'mis,mis,mit,mîmes,mîtes,mirent',
		lire: 'lus,lus,lut,lûmes,lûtes,lurent'
	},
	passe_compose: {
		chanter: 'ai chanté,as chanté,a chanté,avons chanté,avez chanté,ont chanté',
		aller: 'suis allé|suis allée,es allé|es allée,est allé|est allée,sommes allés|sommes allées,êtes allés|êtes allées,sont allés|sont allées',
		prendre: 'ai pris,as pris,a pris,avons pris,avez pris,ont pris',
		être: 'ai été,as été,a été,avons été,avez été,ont été',
		partir: 'suis parti|suis partie,es parti|es partie,est parti|est partie,sommes partis|sommes parties,êtes partis|êtes parties,sont partis|sont parties',
		"s'asseoir": 'suis assis|suis assise,es assis|es assise,est assis|est assise,sommes assis|sommes assises,êtes assis|êtes assises,sont assis|sont assises',
		ouvrir: 'ai ouvert,as ouvert,a ouvert,avons ouvert,avez ouvert,ont ouvert',
		finir: 'ai fini,as fini,a fini,avons fini,avez fini,ont fini',
		naître: 'suis né|suis née,es né|es née,est né|est née,sommes nés|sommes nées,êtes nés|êtes nées,sont nés|sont nées'
	},
	plus_que_parfait: {
		chanter: 'avais chanté,avais chanté,avait chanté,avions chanté,aviez chanté,avaient chanté',
		venir: 'étais venu|étais venue,étais venu|étais venue,était venu|était venue,étions venus|étions venues,étiez venus|étiez venues,étaient venus|étaient venues'
	}
};
for (const [tense, verbs] of Object.entries(EXPECT)) {
	for (const [v, exp] of Object.entries(verbs)) check(`${tense} ${v}`, fmt(t.tenseForms(v, tense)), exp);
}

// Accord avec un genre précisé.
check('PC aller f', fmt(t.tenseForms('aller', 'passe_compose', { gender: 'f' })), 'suis allée,es allée,est allée,sommes allées,êtes allées,sont allées');
check('PC devoir', t.tensePerson('devoir', 'passe_compose', '3s')[0], 'a dû');
check('agree dû', [t.agree('dû', 'f', false), t.agree('dû', 'm', true), t.agree('pris', 'm', true), t.agree('pris', 'f', true)].join(','), 'due,dus,pris,prises');

// Participes passés.
const PP = { chanter: 'chanté', finir: 'fini', prendre: 'pris', apprendre: 'appris', découvrir: 'découvert', offrir: 'offert', cueillir: 'cueilli', rendre: 'rendu', peindre: 'peint', conduire: 'conduit', connaître: 'connu', paraître: 'paru', devenir: 'devenu', apercevoir: 'aperçu', mourir: 'mort', naître: 'né', prévoir: 'prévu', 's\'endormir': 'endormi' };
for (const [v, pp] of Object.entries(PP)) check(`pp ${v}`, t.participle(v), pp);

// Auxiliaires.
check('aux', ['aller', 'manger', "s'envoler", 'prévenir', 'devenir', 'appartenir', 'tomber'].map(t.auxiliary).join(','), 'être,avoir,être,avoir,être,avoir,être');

// Analyse d'une forme : ambiguïtés présent / passé simple.
const norm = (s) => String(s).trim().toLowerCase();
const an = (v, f) => t.analyzeForm(v, f, norm).map((x) => `${x.tense}:${x.person}`).join(' ');
check('analyze finit', an('finir', 'finit'), 'present:3s passe_simple:3s');
check('analyze chantait', an('chanter', 'chantait'), 'imparfait:3s');
check('analyze est allée', an('aller', 'est allée'), 'passe_compose:3s');

// Tous les verbes des réservoirs se conjuguent à tous les temps.
const all = new Set();
for (const byKey of Object.values(c.POOLS)) for (const byDiff of Object.values(byKey)) for (const verbs of Object.values(byDiff)) verbs.forEach((v) => all.add(v));
for (const v of all) {
	for (const tense of t.TENSES) {
		const f = t.tenseForms(v, tense);
		if (!f || f.length !== 6 || f.some((x) => !x.length || x.some((y) => !y || /undefined|null/.test(y)))) {
			fail++;
			console.log('✗ non conjugable', tense, v, JSON.stringify(f));
		}
	}
	for (const tense of ['imparfait', 'futur', 'passe_simple', 'passe_compose']) {
		const e = t.explainTense(v, tense, '3s');
		if (!e || /undefined|null/.test(e)) {
			fail++;
			console.log('✗ explication', tense, v, e);
		}
	}
}

// Explications : quelques cas.
const ex = (v, tense, p) => t.explainTense(v, tense, p);
console.log(ex('lancer', 'imparfait', '1s'));
console.log(ex('venir', 'futur', '3p'));
console.log(ex('appeler', 'futur', '1s'));
console.log(ex('prendre', 'passe_simple', '3s'));
console.log(ex('aller', 'passe_compose', '3p', { gender: 'f' }));
console.log(ex('manger', 'plus_que_parfait', '1p'));
console.log(t.tenseParadigm('aimer', 'imparfait'));

console.log(fail ? `temps : ${fail} échec(s)` : 'temps : OK');
process.exit(fail ? 1 : 0);
