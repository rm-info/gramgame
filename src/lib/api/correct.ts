import { callGram } from './_helpers';

export interface CorrectInput {
	exercise_id: string;
	responses: Record<string, string>;
	hard_mode?: boolean;
}

export interface PerBlank {
	position: number;
	given: string | null;
	correct: string;
	ok: boolean;
	/** Réponse acceptée en orthographe rectifiée (réforme 1990). */
	variant?: boolean;
	/** QCM : explication de la bonne réponse. */
	explanation?: string;
	/** span : indices des mots choisis (« 0,1,2 »). */
	given_indices?: string;
	/** ponctuation : signe ajouté là où il n'en fallait pas. */
	extra?: boolean;
	/** transform (écriture) : retour pour l'élève, qui l'a jugé, doute éventuel. */
	feedback?: string;
	judged_by?: 'rules' | 'ia' | 'none' | 'prof';
	/** Évaluation : correction changée à la main par l'auteur (ok_auto = correction automatique). */
	overridden?: boolean;
	ok_auto?: boolean;
	uncertain?: boolean;
	/** Repère de la question (phrase, verbe, mot…), quand le correcteur en donne un. */
	context?: string;
	/** vocab : type de question (intrus, tri, tableau, derive). */
	kind?: string;
}

export interface CorrectionResult {
	/** Tentative enregistrée (absente pour une copie reconstituée). */
	attempt_id?: string;
	score: number;
	score_total: number;
	per_blank: PerBlank[];
	per_rule_breakdown: Record<string, { ok: number; total: number }>;
	/** Détail par groupe de confusion (vide si la règle n'a qu'un groupe). */
	per_group_breakdown?: Record<string, { ok: number; total: number }>;
	hard_mode?: boolean;
	appreciation: string;
	suggested_next_rule_id: string | null;
}

export function correctAttempt(input: CorrectInput): Promise<CorrectionResult> {
	return callGram<CorrectionResult>('correct', input as unknown as Record<string, unknown>);
}
