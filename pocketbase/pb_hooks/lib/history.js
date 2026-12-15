// Historique des exercices d'entraînement : liste et copie corrigée d'une
// tentative, pour l'élève lui-même, ses parents et profs liés, et l'admin.
//
// La correction détaillée (per_blank) est gardée avec la tentative depuis
// la migration 1795900000. Pour une tentative plus ancienne, on la recalcule
// à partir des réponses, SANS IA : les réponses que l'IA avait jugées
// (phrases écrites, mots du tableau hors lexique) apparaissent « à vérifier ».

const g = require(`${__hooks}/lib/gram.js`);

/** L'utilisateur connecté peut-il voir les exercices de cet élève ? */
function canSeeStudent(app, auth, studentId) {
	if (!auth || !studentId) return false;
	if (auth.id === studentId) return true;
	const role = auth.getString('role');
	if (role === 'admin') return true;
	if (role !== 'parent' && role !== 'prof') return false;
	try {
		app.findFirstRecordByFilter('links', "supervisor = {:me} && student = {:s} && status = 'accepted'", {
			me: auth.id,
			s: studentId
		});
		return true;
	} catch (_) {}
	if (role === 'prof') {
		try {
			app.findFirstRecordByFilter('class_members', 'student = {:s} && class.teacher = {:me}', {
				me: auth.id,
				s: studentId
			});
			return true;
		} catch (_) {}
	}
	return false;
}

const DAY = 24 * 3600 * 1000;

/** « 2026-12-09 10:00:00.000Z » (format des dates PocketBase) il y a n jours. */
function sinceDays(days) {
	return new Date(Date.now() - days * DAY).toISOString().replace('T', ' ');
}

/**
 * Liste paginée des tentatives d'un élève (récentes d'abord).
 *   opts : { rule, days, page (1…), perPage }
 */
function listAttempts(app, studentId, opts) {
	const perPage = Math.max(1, Math.min(50, Number(opts.perPage) || 20));
	const page = Math.max(1, Math.min(200, Number(opts.page) || 1));
	let filter = 'user = {:u}';
	const params = { u: studentId };
	if (opts.rule) {
		filter += ' && exercise.rule = {:r}';
		params.r = String(opts.rule);
	}
	const days = Number(opts.days);
	if (days > 0) {
		filter += ' && created >= {:since}';
		params.since = sinceDays(days);
	}
	// Un de plus pour savoir s'il reste une page.
	const recs = app.findRecordsByFilter('attempts', filter, '-created', perPage + 1, (page - 1) * perPage, params);
	const has_more = recs.length > perPage;
	const rows = recs.slice(0, perPage);
	const exIds = [...new Set(rows.map((r) => r.getString('exercise')))];
	const exs = {};
	if (exIds.length) for (const ex of app.findRecordsByIds('exercises', exIds)) exs[ex.id] = ex;
	const rules = {};
	for (const r of app.findAllRecords('rules')) {
		rules[r.id] = { name: r.getString('display_name'), category: r.getString('category'), type: r.getString('rule_type') };
	}
	const items = rows.map((r) => {
		const ex = exs[r.getString('exercise')];
		const ruleId = ex ? ex.getString('rule') : '';
		const rule = rules[ruleId] || {};
		return {
			id: r.id,
			date: r.getString('created'),
			rule_id: ruleId,
			rule_name: rule.name || ruleId || '—',
			category: rule.category || '',
			theme: ex && rule.type !== 'vocab' ? ex.getString('theme') : '',
			score: r.getInt('score'),
			score_total: r.getInt('score_total'),
			hard_mode: r.getBool('hard_mode')
		};
	});
	return { items, page, has_more };
}

/** Notions déjà travaillées par l'élève (pour le filtre). */
function workedRules(app, studentId) {
	const recs = app.findRecordsByFilter('attempts', 'user = {:u}', '-created', 1000, 0, { u: studentId });
	const exIds = [...new Set(recs.map((r) => r.getString('exercise')))];
	const ruleIds = {};
	if (exIds.length) for (const ex of app.findRecordsByIds('exercises', exIds)) ruleIds[ex.getString('rule')] = true;
	const out = [];
	for (const id of Object.keys(ruleIds)) {
		try {
			const r = app.findRecordById('rules', id);
			out.push({ id, name: r.getString('display_name'), category: r.getString('category') });
		} catch (_) {}
	}
	return out.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

/** Copie corrigée d'une tentative (exercice complet, réponses, correction). */
function attemptDetail(app, attempt, logger) {
	const gr = require(`${__hooks}/lib/grading.js`);
	const exRec = app.findRecordById('exercises', attempt.getString('exercise'));
	const exercise = gr.exerciseData(exRec);
	const rule = gr.loadRule(app, exercise.rule);
	let ruleCategory = '';
	try {
		ruleCategory = app.findRecordById('rules', rule.id).getString('category');
	} catch (_) {}
	const hard = attempt.getBool('hard_mode');
	const responses = g.jsonField(attempt, 'responses') || {};
	const breakdown = g.jsonField(attempt, 'per_rule_breakdown') || {};
	let per_blank = g.jsonField(attempt, 'per_blank');
	let recomputed = false;
	let per_group_breakdown = (breakdown[rule.id] && breakdown[rule.id].groups) || {};
	if (!Array.isArray(per_blank)) {
		const res = gr.gradeExercise(exercise, rule, gr.cleanResponses(rule.rule_type, responses), hard, logger, { noLlm: true });
		per_blank = res.per_blank;
		if (!Object.keys(per_group_breakdown).length) per_group_breakdown = res.per_group_breakdown || {};
		recomputed = true;
	}
	let student = { id: attempt.getString('user'), username: '' };
	try {
		student.username = app.findRecordById('users', student.id).getString('username');
	} catch (_) {}
	return {
		id: attempt.id,
		date: attempt.getString('created'),
		student,
		rule: {
			id: rule.id,
			display_name: rule.display_name,
			category: ruleCategory,
			rule_type: rule.rule_type,
			candidates: rule.candidates,
			groups: rule.groups,
			config: {
				generator: rule.config.generator,
				hard_mode: rule.config.hard_mode,
				hard_consigne: rule.config.hard_consigne,
				tense: rule.config.tense,
				tenses: rule.config.tenses
			}
		},
		exercise: {
			id: exercise.id,
			text: exercise.text,
			theme: exRec.getString('theme'),
			grade_level: exercise.grade_level,
			num_blanks: exRec.getInt('num_blanks'),
			blanks: exercise.blanks,
			extra: exercise.extra
		},
		responses,
		hard_mode: hard,
		score: attempt.getInt('score'),
		score_total: attempt.getInt('score_total'),
		per_blank,
		per_rule_breakdown: breakdown,
		per_group_breakdown,
		appreciation: attempt.getString('appreciation'),
		recomputed
	};
}

module.exports = { canSeeStudent, listAttempts, workedRules, attemptDetail };
