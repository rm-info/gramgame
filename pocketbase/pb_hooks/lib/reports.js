/// <reference path="../../pb_data/types.d.ts" />
// Signalements de défauts dans un exercice.
//
// Un utilisateur qui ne peut pas modifier un exercice (élève, parent…) signale
// un problème (une question précise ou tout l'exercice). Le signalement va au
// professeur en charge :
//   - exercice d'évaluation → l'auteur de l'évaluation ;
//   - exercice d'entraînement → les profs de l'élève (classes et liens acceptés) ;
//   - personne → les administrateurs.
// Collection `reports` sans règle d'accès : tout passe par /api/gram/reports.

const STATUSES = ['open', 'resolved', 'dismissed'];
const MESSAGE_MAX = 1000;
const CONTEXT_MAX = 300;
const PER_DAY = 20;

/** Peut-il modifier l'exercice ? (même logique que exercises.updateRule) */
function canEdit(auth, exercise) {
	const role = auth.getString('role');
	const evaluation = exercise.getString('evaluation');
	const owner = exercise.getString('owner');
	if (role === 'admin') return true;
	if (role === 'prof' && (!evaluation || owner === auth.id)) return true;
	return !!evaluation && owner === auth.id;
}

/**
 * Peut-il voir l'exercice (et donc le signaler) ?
 * Renvoie { ok, student, evaluation } : l'élève concerné (pour trouver ses profs).
 */
function access(app, auth, exercise) {
	const h = require(`${__hooks}/lib/history.js`);
	const owner = exercise.getString('owner');
	const evalId = exercise.getString('evaluation');
	if (evalId) {
		let ev;
		try {
			const evs = require(`${__hooks}/lib/evals.js`);
			ev = evs.evalData(app.findRecordById('evaluations', evalId));
			if (ev.status !== 'published' || !evs.isTarget(app, ev, auth.id)) return { ok: false };
		} catch (_) {
			return { ok: false };
		}
		return { ok: true, evaluation: ev, student: auth.id };
	}
	if (owner === auth.id) return { ok: true, student: auth.getString('role') === 'eleve' ? auth.id : '' };
	if (h.canSeeStudent(app, auth, owner)) return { ok: true, student: owner };
	return { ok: false };
}

/** Profs de l'élève : liens acceptés avec un compte prof + enseignants de ses classes. */
function profsOf(app, studentId) {
	if (!studentId) return [];
	const ids = {};
	for (const l of app.findRecordsByFilter('links', "student = {:s} && status = 'accepted' && kind = 'prof'", '', 0, 0, {
		s: studentId
	})) {
		ids[l.getString('supervisor')] = true;
	}
	for (const m of app.findRecordsByFilter('class_members', 'student = {:s}', '', 0, 0, { s: studentId })) {
		try {
			ids[app.findRecordById('classes', m.getString('class')).getString('teacher')] = true;
		} catch (_) {}
	}
	return Object.keys(ids).filter((id) => {
		try {
			const r = app.findRecordById('users', id).getString('role');
			return r === 'prof' || r === 'admin';
		} catch (_) {
			return false;
		}
	});
}

/** Destinataires : { ids, toAdmin }. */
function recipientsFor(app, auth, acc) {
	let ids = acc.evaluation ? [acc.evaluation.author] : profsOf(app, acc.student);
	ids = ids.filter((id) => id && id !== auth.id);
	return { ids, toAdmin: ids.length === 0 };
}

/** Texte libre nettoyé (espaces, longueur). */
function clean(s, max) {
	return String(s == null ? '' : s)
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max);
}

/** Contrôle du corps de la requête de création. Renvoie { error } ou les valeurs propres. */
function validateInput(body) {
	const exercise = String((body && body.exercise) || '');
	if (!/^[a-z0-9]{15}$/.test(exercise)) return { error: 'Exercice manquant.' };
	const message = clean(body.message, MESSAGE_MAX + 1);
	if (message.length < 3) return { error: 'Décris le problème en quelques mots.' };
	if (message.length > MESSAGE_MAX) return { error: `Message trop long (${MESSAGE_MAX} caractères au plus).` };
	let position = null;
	if (body.position !== undefined && body.position !== null && body.position !== '') {
		position = Number(body.position);
		if (!Number.isInteger(position) || position < 0 || position > 10000) return { error: 'Question inconnue.' };
	}
	const attempt = body.attempt ? String(body.attempt) : '';
	if (attempt && !/^[a-z0-9]{15}$/.test(attempt)) return { error: 'Tentative inconnue.' };
	return { exercise, message, position, context: clean(body.context, CONTEXT_MAX), attempt };
}

/** Destinataires lisibles pour l'auteur du signalement (« ton professeur »…). */
function recipientLabel(app, ids, toAdmin) {
	if (toAdmin) return "l'administrateur";
	const names = ids
		.map((id) => {
			try {
				return app.findRecordById('users', id).getString('username');
			} catch (_) {
				return '';
			}
		})
		.filter(Boolean);
	return names.length ? names.join(', ') : "l'administrateur";
}

/** Données renvoyées au front. */
function reportData(app, r, me) {
	return {
		id: r.id,
		exercise: r.getString('exercise'),
		attempt: r.getString('attempt'),
		evaluation: r.getString('evaluation'),
		rule_name: r.getString('rule_name'),
		position: r.get('position') === null || r.getInt('position') < 0 ? null : r.getInt('position'),
		context: r.getString('context'),
		message: r.getString('message'),
		status: r.getString('status'),
		reply: r.getString('reply'),
		reporter: r.getString('reporter'),
		reporter_username: r.getString('reporter_username'),
		reporter_role: r.getString('reporter_role'),
		student_username: r.getString('student_username'),
		recipients_label: r.getString('recipients_label'),
		to_admin: r.getBool('to_admin'),
		handled_by_username: r.getString('handled_by_username'),
		handled_at: r.getString('handled_at'),
		created: r.getString('created'),
		mine: r.getString('reporter') === me
	};
}

/** Peut-il traiter le signalement ? Destinataire, ou admin. */
function canHandle(auth, r) {
	if (auth.getString('role') === 'admin') return true;
	return r.getStringSlice('recipients').indexOf(auth.id) >= 0;
}

/** Filtre « reçus » : destinataire, ou admin (tout). */
function inboxFilter(auth) {
	return auth.getString('role') === 'admin' ? "id != ''" : 'recipients ~ {:me}';
}

const escapeHtml = (s) =>
	String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Mail aux destinataires (ou aux admins). Ne lève jamais. */
function notify(app, r, ids) {
	try {
		let users = ids.map((id) => app.findRecordById('users', id));
		if (r.getBool('to_admin')) users = app.findRecordsByFilter('users', "role = 'admin'", '', 20, 0);
		const meta = app.settings().meta;
		const link = `${String(meta.appURL || '').replace(/\/+$/, '')}/signalements`;
		const who = r.getString('reporter_username');
		const what = r.getString('rule_name') + (r.getString('context') ? ` — ${r.getString('context')}` : '');
		const subject = `Signalement : ${r.getString('rule_name')}`;
		for (const u of users) {
			const address = u.getString('real_email');
			if (!address || u.id === r.getString('reporter')) continue;
			const intro = `${who} signale un problème dans un exercice.`;
			const text = [`Bonjour ${u.getString('username')},`, '', intro, '', what, `« ${r.getString('message')} »`, '', `Pour le voir : ${link}`, '', '— GramGame'].join('\n');
			const html =
				`<p>Bonjour ${escapeHtml(u.getString('username'))},</p>` +
				`<p>${escapeHtml(intro)}</p>` +
				`<p><strong>${escapeHtml(what)}</strong><br>« ${escapeHtml(r.getString('message'))} »</p>` +
				`<p><a href="${escapeHtml(link)}">Voir les signalements</a></p><p>— GramGame</p>`;
			app.newMailClient().send(
				new MailerMessage({
					from: { address: meta.senderAddress, name: meta.senderName },
					to: [{ address, name: u.getString('username') }],
					subject,
					html,
					text
				})
			);
		}
	} catch (err) {
		app.logger().warn('Signalement : mail non envoyé', 'report', r.id, 'error', String(err));
	}
}

module.exports = {
	STATUSES,
	MESSAGE_MAX,
	PER_DAY,
	canEdit,
	access,
	profsOf,
	recipientsFor,
	validateInput,
	recipientLabel,
	reportData,
	canHandle,
	inboxFilter,
	notify
};
