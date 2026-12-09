// Vocabulaire (familles de mots, préfixes, suffixes) : libellés et bornes
// partagés par les pages. Les bornes reprennent COUNT_RANGE de
// pb_hooks/lib/vocab.js.

export const VOCAB_RANGE: Record<string, [number, number]> = {
	vocab_intrus: [3, 15],
	vocab_prefixe: [3, 15],
	vocab_groupes: [8, 16],
	vocab_tableau: [3, 10],
	vocab_contraire: [3, 20],
	vocab_suffixe: [3, 20],
	vocab_decoupe: [4, 20],
	vocab_prefixes: [2, 8]
};

const VOCAB_UNIT: Record<string, string> = {
	vocab_intrus: 'listes',
	vocab_prefixe: 'listes',
	vocab_groupes: 'mots',
	vocab_tableau: 'lignes',
	vocab_contraire: 'mots',
	vocab_suffixe: 'mots',
	vocab_decoupe: 'mots',
	vocab_prefixes: 'mots'
};

export const isVocab = (generator: string | undefined | null) => !!generator && generator in VOCAB_RANGE;

/** Unité du nombre de questions (« trous », « phrases », « lignes »…). */
export function unitFor(ruleType: string | undefined, generator?: string | null): string {
	if (ruleType === 'vocab') return VOCAB_UNIT[generator ?? ''] ?? 'questions';
	if (ruleType === 'qcm') return 'questions';
	if (ruleType === 'span' || ruleType === 'punctuation' || ruleType === 'transform') return 'phrases';
	return 'trous';
}

/** Bornes du nombre de questions à demander. */
export function countRange(ruleType: string | undefined, generator?: string | null): [number, number] {
	if (ruleType === 'vocab') return VOCAB_RANGE[generator ?? ''] ?? [3, 20];
	if (ruleType === 'punctuation') return [3, 15];
	return [3, 30];
}

/** Libellé du mode difficile pour le vocabulaire (null : pas de mode difficile). */
export function vocabHardLabel(generator: string | undefined | null): string | null {
	if (generator === 'vocab_contraire') return 'tu écris toi-même le contraire, sans propositions.';
	if (generator === 'vocab_suffixe') return 'tu écris toi-même le mot, sans propositions.';
	if (generator === 'vocab_decoupe') return "on ne te dit pas s'il y a un préfixe, un suffixe ou les deux.";
	return null;
}

export const TARGET_LABELS: Record<string, string> = {
	contraire: 'le contraire',
	adverbe: 'un adverbe en -ment',
	adjectif: 'un adjectif'
};

/** Couleurs du tri (surligneurs). */
export const GROUP_COLORS = [
	{ id: 'A', name: 'jaune', bg: '#fff176', border: '#d4b800' },
	{ id: 'B', name: 'vert', bg: '#b9f6ca', border: '#2e9e5b' },
	{ id: 'C', name: 'rose', bg: '#f8bbd0', border: '#c2185b' },
	{ id: 'D', name: 'bleu', bg: '#b3e5fc', border: '#0277bd' }
];
