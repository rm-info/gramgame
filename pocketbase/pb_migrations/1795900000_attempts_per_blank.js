/// <reference path="../pb_data/types.d.ts" />

// Historique : la correction détaillée de chaque réponse est gardée avec la
// tentative (copie corrigée visible plus tard par l'élève, ses parents et
// ses profs). Les tentatives plus anciennes n'en ont pas : elle est alors
// recalculée sans IA (pb_hooks/lib/history.js).

migrate(
	(app) => {
		const attempts = app.findCollectionByNameOrId('attempts');
		attempts.fields.add(new JSONField({ name: 'per_blank', maxSize: 0 }));
		app.save(attempts);
	},
	(app) => {
		const attempts = app.findCollectionByNameOrId('attempts');
		attempts.fields.removeByName('per_blank');
		app.save(attempts);
	}
);
