import type { RecordModel } from 'pocketbase';

/**
 * Normalise les records PocketBase vers les formes utilisées par les pages
 * (noms de champs historiques : rule_id, created_at, created_by_username…).
 */

export type RuleType = 'multiple_choice' | 'free_text' | 'qcm' | 'span' | 'punctuation' | 'transform' | 'vocab';

export type VocabGenerator =
	| 'vocab_intrus'
	| 'vocab_prefixe'
	| 'vocab_groupes'
	| 'vocab_tableau'
	| 'vocab_contraire'
	| 'vocab_suffixe'
	| 'vocab_decoupe'
	| 'vocab_prefixes';

export interface RuleConfig {
	generator?: 'verb_groups' | 'llm_qcm' | 'conj_present' | 'llm_span' | 'llm_punctuation' | 'llm_transform' | VocabGenerator;
	targets?: string[];
	check?: string;
	highlight?: boolean;
	balance?: boolean;
	pool?: string;
	focus?: string;
	/** Conjugaison : temps imposé à tous les trous, ou 'revision' (un temps par trou). */
	tense?: string;
	tenses?: 'revision';
	/** QCM : 'hide_highlight' = le mode difficile masque le passage [[ ]] ;
	 *  vocabulaire : 'writing' = le mot est écrit au lieu d'être choisi. */
	hard_mode?: 'hide_highlight' | 'writing' | 'no_hint';
	/** Consigne affichée en mode difficile. */
	hard_consigne?: string;
}

/**
 * Un trou (texte à trous) ou une question (QCM).
 *  - multiple_choice : position, correct
 *  - free_text       : + verb, person, subject, accepted (formes acceptées)
 *  - qcm             : + prompt (phrase, [[ ]] = passage en surbrillance), explanation
 */
export interface BlankRow {
	position: number;
	correct: string;
	/** Ancien format (avant les groupes de confusion) — ignoré. */
	distractor?: string;
	prompt?: string;
	explanation?: string;
	accepted?: string[];
	verb?: string;
	person?: string;
	subject?: string;
	/** Conjugaison : temps du trou (present, imparfait, futur, passe_simple…), genre du sujet. */
	tense?: string;
	gender?: 'm' | 'f';
	category?: string;
	/** span : mots cliquables de la phrase et indices attendus (« 0,1,2 »). */
	tokens?: string[];
	answer?: string;
	kind?: string;
	/** transform : phrase de départ, transformation, réponses acceptées, propositions du QCM. */
	source?: string;
	target?: string;
	instruction?: string;
	references?: string[];
	options?: string[];
	/** vocab (kind = intrus | tri | tableau | derive | decoupe | choix) : voir pb_hooks/lib/vocab.js. */
	words?: string[];
	word?: string;
	family?: string;
	row?: number;
	base?: string;
	base_nature?: string;
	nature?: string;
	from_noun?: boolean;
	/** decoupe : « préfixe + radical » (absent en mode difficile) ; choix : préfixe proposé. */
	structure?: string;
	prefix?: string;
}

/** Données propres à un type d'exercice (ponctuation : mots affichés). */
export interface ExerciseExtra {
	words?: string[];
	proper_nouns?: string[];
	/** vocab : nombre de familles à former (tri), colonnes du tableau. */
	groups?: number;
	columns?: string[];
}

export interface RuleInfo {
	id: string;
	display_name: string;
	rule_type: RuleType;
	candidates: string[];
	groups: string[][] | null;
	config: RuleConfig;
}

export interface ExerciseRow {
	id: string;
	rule_id: string;
	theme: string;
	grade_level: string;
	num_blanks: number;
	text: string;
	blanks: BlankRow[];
	llm_model: string;
	created_at: string;
	created_by_username: string;
	verified: boolean;
	verified_at: string | null;
	verified_by_username: string | null;
	rule: RuleInfo | null;
	extra: ExerciseExtra | null;
	owner: string;
	/** Exercice d'une évaluation (sinon null). */
	evaluation: string | null;
}

export function mapExercise(r: RecordModel): ExerciseRow {
	const rule = r.expand?.rule as RecordModel | undefined;
	return {
		id: r.id,
		rule_id: r.rule,
		theme: r.theme,
		grade_level: r.grade_level,
		num_blanks: r.num_blanks,
		text: r.text ?? '',
		blanks: Array.isArray(r.blanks) ? r.blanks : [],
		llm_model: r.llm_model ?? '',
		created_at: r.created,
		created_by_username: r.owner_username,
		verified: !!r.verified,
		verified_at: r.verified_at || null,
		verified_by_username: r.verified_by_username || null,
		rule: rule
			? {
					id: rule.id,
					display_name: rule.display_name,
					rule_type: (rule.rule_type || 'multiple_choice') as RuleType,
					candidates: Array.isArray(rule.candidates) ? rule.candidates : [],
					groups: Array.isArray(rule.groups) ? rule.groups : null,
					config: rule.config && typeof rule.config === 'object' ? rule.config : {}
				}
			: null,
		extra: r.extra && typeof r.extra === 'object' ? (r.extra as ExerciseExtra) : null,
		owner: r.owner ?? '',
		evaluation: r.evaluation || null
	};
}

export interface AttemptRow {
	id: string;
	score: number;
	score_total: number;
	completed_at: string;
	exercise: ExerciseRow | null;
}

export function mapAttempt(r: RecordModel): AttemptRow {
	const ex = r.expand?.exercise as RecordModel | undefined;
	return {
		id: r.id,
		score: r.score,
		score_total: r.score_total,
		completed_at: r.created,
		exercise: ex ? mapExercise(ex) : null
	};
}

export const PERSON_LABELS: Record<string, string> = {
	'1s': 'je',
	'2s': 'tu',
	'3s': 'il / elle',
	'1p': 'nous',
	'2p': 'vous',
	'3p': 'ils / elles'
};

/** Découpe « Le [[chien]] dort » en segments, le passage [[…]] étant marqué. */
export function highlightSegments(prompt: string): { text: string; mark: boolean }[] {
	const out: { text: string; mark: boolean }[] = [];
	const re = /\[\[([^\]]+)\]\]/g;
	let last = 0;
	for (const m of prompt.matchAll(re)) {
		const idx = m.index ?? 0;
		if (idx > last) out.push({ text: prompt.slice(last, idx), mark: false });
		out.push({ text: m[1], mark: true });
		last = idx + m[0].length;
	}
	if (last < prompt.length) out.push({ text: prompt.slice(last), mark: false });
	return out;
}

export const TENSE_LABELS: Record<string, string> = {
	present: 'présent',
	imparfait: 'imparfait',
	futur: 'futur',
	conditionnel: 'conditionnel présent',
	passe_simple: 'passé simple',
	passe_compose: 'passé composé',
	plus_que_parfait: 'plus-que-parfait'
};

/** « au présent », « à l'imparfait »… */
export function tenseAt(tense: string): string {
	const label = TENSE_LABELS[tense] ?? tense;
	return /^[aeiouéè]/.test(label) ? `à l'${label}` : `au ${label}`;
}

/** Consigne d'un texte à trous de conjugaison (temps imposé ou mélangé). */
export function freeTextConsigne(config: RuleConfig | null | undefined): { before: string; tense: string; after: string } {
	if (config?.tenses === 'revision') {
		return { before: 'Écris chaque verbe entre parenthèses au ', tense: 'temps indiqué', after: ', accordé avec son sujet.' };
	}
	const t = config?.tense ?? 'present';
	const label = TENSE_LABELS[t] ?? t;
	const compound = t === 'passe_compose' || t === 'plus_que_parfait';
	return {
		before: `Écris chaque verbe entre parenthèses ${/^[aeiouéè]/.test(label) ? "à l'" : 'au '}`,
		tense: label,
		after: compound ? ' (auxiliaire + participe passé), accordé avec son sujet.' : ', accordé avec son sujet.'
	};
}

/** Indice affiché à côté d'un trou de conjugaison : l'infinitif (+ le temps en révision). */
export function blankHint(blank: { verb?: string; tense?: string } | undefined, config: RuleConfig | null | undefined): string {
	if (!blank?.verb) return '';
	if (config?.tenses === 'revision' && blank.tense) return `${blank.verb}, ${TENSE_LABELS[blank.tense] ?? blank.tense}`;
	return blank.verb;
}

/**
 * Questions proposées dans « Signaler un problème » : numéro + extrait.
 * Ponctuation : pas de liste (un « trou » par mot), seulement tout l'exercice.
 */
export function reportQuestions(
	ruleType: string,
	blanks: Partial<BlankRow>[]
): { position: number; label: string }[] {
	if (ruleType === 'punctuation') return [];
	const unit = ruleType === 'multiple_choice' || ruleType === 'free_text' ? 'Trou' : 'Question';
	const cut = (s: string) => (s.length > 60 ? s.slice(0, 57) + '…' : s);
	return blanks
		.filter((b) => typeof b.position === 'number')
		.map((b, i) => {
			const bit =
				b.verb ||
				b.source ||
				b.prompt ||
				b.word ||
				b.base ||
				(b.words && b.words.join(', ')) ||
				(b.tokens && b.tokens.join(' ')) ||
				'';
			return { position: b.position as number, label: `${unit} ${i + 1}${bit ? ` : ${cut(bit)}` : ''}` };
		});
}
