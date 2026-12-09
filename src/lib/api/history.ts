import { gramRequest } from './_helpers';
import type { BlankRow, ExerciseExtra } from '$lib/data';
import type { PerBlank } from './correct';
import type { PartRule } from './evals';

/** Une ligne de l'historique d'un élève. */
export interface HistoryItem {
	id: string;
	date: string;
	rule_id: string;
	rule_name: string;
	category: string;
	theme: string;
	score: number;
	score_total: number;
	hard_mode: boolean;
}

export interface HistoryPage {
	items: HistoryItem[];
	page: number;
	has_more: boolean;
	student: { id: string; username: string; grade_level: string };
	/** Notions déjà travaillées (1re page seulement). */
	rules?: { id: string; name: string; category: string }[];
}

/** Copie corrigée d'un exercice d'entraînement. */
export interface AttemptDetail {
	id: string;
	date: string;
	student: { id: string; username: string };
	rule: PartRule & { category: string };
	exercise: {
		id: string;
		text: string;
		theme: string;
		grade_level: string;
		num_blanks: number;
		blanks: BlankRow[];
		extra: ExerciseExtra | null;
	};
	responses: Record<string, string>;
	hard_mode: boolean;
	score: number;
	score_total: number;
	per_blank: PerBlank[];
	per_rule_breakdown: Record<string, { ok: number; total: number }>;
	per_group_breakdown: Record<string, { ok: number; total: number }>;
	appreciation: string;
	/** Ancienne tentative : correction refaite sans l'IA. */
	recomputed: boolean;
}

export const historyApi = {
	list(params: { student?: string; rule?: string; days?: number; page?: number }) {
		const q = new URLSearchParams();
		if (params.student) q.set('student', params.student);
		if (params.rule) q.set('rule', params.rule);
		if (params.days) q.set('days', String(params.days));
		if (params.page) q.set('page', String(params.page));
		const qs = q.toString();
		return gramRequest<HistoryPage>('GET', `attempts${qs ? `?${qs}` : ''}`);
	},
	get(id: string) {
		return gramRequest<AttemptDetail>('GET', `attempts/${encodeURIComponent(id)}`);
	}
};

export const noteOf = (score: number, total: number) => (total ? ((score / total) * 20).toFixed(1) : '—');

export function dateTime(iso: string): string {
	return new Date(iso.replace(' ', 'T')).toLocaleString('fr-FR', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}
