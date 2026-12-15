import { gramRequest } from './_helpers';

export type Coverage = 'full' | 'partial' | 'none' | 'na';

export interface ProgrammeRule {
	id: string;
	display_name: string;
	category: string;
}

export interface Objective {
	id: string;
	levels: string[];
	text: string;
	coverage: Coverage;
	note: string;
	rules: ProgrammeRule[];
}

export interface Programme {
	source: { title: string; url: string; date: string };
	levels: string[];
	level: string | null;
	counts: Record<Coverage, number>;
	domains: { id: string; label: string; chapters: { label: string; objectives: Objective[] }[] }[];
	outside: ProgrammeRule[];
}

export const programmeApi = {
	get: (level: string) => gramRequest<Programme>('GET', `programme?level=${encodeURIComponent(level)}`)
};

export const COVERAGE_LABELS: Record<Coverage, string> = {
	full: 'Couvert',
	partial: 'En partie',
	none: 'Pas encore',
	na: "Hors de l'appli"
};
