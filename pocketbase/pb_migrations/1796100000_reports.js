/// <reference path="../pb_data/types.d.ts" />

// Signalements de défauts dans un exercice (pb_hooks/lib/reports.js).
// Aucune règle d'accès : création, lecture et traitement via /api/gram/reports.

migrate(
	(app) => {
		const users = app.findCollectionByNameOrId('users');
		const exercises = app.findCollectionByNameOrId('exercises');
		const attempts = app.findCollectionByNameOrId('attempts');
		const evaluations = app.findCollectionByNameOrId('evaluations');
		const reports = new Collection({
			type: 'base',
			name: 'reports',
			listRule: null,
			viewRule: null,
			createRule: null,
			updateRule: null,
			deleteRule: null,
			fields: [
				{ name: 'exercise', type: 'relation', required: true, maxSelect: 1, collectionId: exercises.id, cascadeDelete: true },
				{ name: 'attempt', type: 'relation', maxSelect: 1, collectionId: attempts.id, cascadeDelete: false },
				{ name: 'evaluation', type: 'relation', maxSelect: 1, collectionId: evaluations.id, cascadeDelete: true },
				{ name: 'rule_name', type: 'text', max: 200 },
				{ name: 'position', type: 'number', onlyInt: true, min: -1, max: 10000 },
				{ name: 'context', type: 'text', max: 300 },
				{ name: 'message', type: 'text', required: true, min: 3, max: 1000 },
				{ name: 'reporter', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
				{ name: 'reporter_username', type: 'text', max: 20 },
				{ name: 'reporter_role', type: 'text', max: 20 },
				{ name: 'student_username', type: 'text', max: 20 },
				{ name: 'recipients', type: 'relation', maxSelect: 50, collectionId: users.id, cascadeDelete: false },
				{ name: 'recipients_label', type: 'text', max: 300 },
				{ name: 'to_admin', type: 'bool' },
				{ name: 'status', type: 'select', required: true, maxSelect: 1, values: ['open', 'resolved', 'dismissed'] },
				{ name: 'reply', type: 'text', max: 1000 },
				{ name: 'handled_by', type: 'relation', maxSelect: 1, collectionId: users.id, cascadeDelete: false },
				{ name: 'handled_by_username', type: 'text', max: 20 },
				{ name: 'handled_at', type: 'date' },
				{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
				{ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }
			],
			indexes: [
				'CREATE INDEX idx_reports_reporter ON reports (reporter)',
				'CREATE INDEX idx_reports_exercise ON reports (exercise)',
				'CREATE INDEX idx_reports_status ON reports (status)'
			]
		});
		app.save(reports);
	},
	(app) => {
		app.delete(app.findCollectionByNameOrId('reports'));
	}
);
