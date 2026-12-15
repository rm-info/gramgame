<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { pb } from '$lib/pb';
	import { auth } from '$lib/auth.svelte';
	import { mapExercise } from '$lib/data';
	import { activeUsername } from '$lib/active-username.svelte';
	import { profileState, GRADE_LEVELS } from '$lib/profile.svelte';
	import { generateExercise } from '$lib/api/generate';
	import { unitFor, countRange } from '$lib/vocab';

	interface RuleOption {
		id: string;
		display_name: string;
		short_description: string;
		rule_type: 'multiple_choice' | 'free_text' | 'qcm' | 'span' | 'punctuation' | 'transform' | 'vocab';
		category: string;
		config: { generator?: string } | null;
	}

	const CATEGORIES: { id: string; label: string }[] = [
		{ id: 'orthographe', label: 'Orthographe' },
		{ id: 'grammaire', label: 'Grammaire' },
		{ id: 'conjugaison', label: 'Conjugaison' },
		{ id: 'vocabulaire', label: 'Vocabulaire' },
		{ id: '', label: 'Autres' }
	];

	interface PastExercise {
		id: string;
		rule_id: string;
		theme: string;
		grade_level: string;
		num_blanks: number;
		created_at: string;
		verified: boolean;
		rule: { display_name: string; rule_type?: string; config?: { generator?: string } } | null;
	}

	let rules = $state<RuleOption[]>([]);
	let rulesLoading = $state(true);
	let rulesError = $state<string | null>(null);

	let ruleId = $state('');
	let theme = $state('');
	let gradeLevel = $state<string>('');
	let numBlanks = $state(20);

	let submitting = $state(false);
	let errorMsg = $state<string | null>(null);

	let pastExercises = $state<PastExercise[]>([]);
	let pastLoading = $state(true);
	let pastSelectedBlanks = $state<Record<string, number>>({});

	const SUGGESTED_THEMES = [
		'Harry Potter à la mer',
		'Une journée à la ferme',
		'Une mission spatiale',
		'Un match de foot épique',
		"Une enquête au musée",
		"Une aventure en forêt"
	];

	onMount(async () => {
		try {
			const data = await pb.collection('rules').getFullList({
				sort: 'display_name',
				fields: 'id,display_name,short_description,rule_type,category,config'
			});
			rules = data as unknown as RuleOption[];
		} catch (e) {
			rulesError = (e as Error).message;
		}
		rulesLoading = false;

		// Pré-remplissage depuis query params (cas "exercice ciblé").
		// Doit se faire après le chargement des règles pour valider rule_id.
		const params = page.url.searchParams;
		const queryRuleId = params.get('rule_id');
		const queryTheme = params.get('theme');
		const queryGrade = params.get('grade_level');
		const queryNum = params.get('num_blanks');

		ruleId =
			queryRuleId && rules.some((r) => r.id === queryRuleId)
				? queryRuleId
				: rules[0]?.id ?? '';
		theme = queryTheme ?? '';
		gradeLevel = queryGrade ?? profileState.gradeLevel ?? 'CE2';
		numBlanks = queryNum ? Math.min(30, Math.max(3, Number(queryNum))) : 20;
	});

	// Fetch des exercices passés en réaction au username actif (qui peut arriver
	// après le mount du composant si le layout charge encore l'auth).
	let lastFetchedFor: string | null = null;
	$effect(() => {
		const userId = auth.user?.id;
		if (!userId) {
			pastExercises = [];
			pastLoading = !activeUsername.loaded;
			return;
		}
		if (lastFetchedFor === userId) return;
		lastFetchedFor = userId;
		pastLoading = true;
		pb.collection('exercises')
			.getList(1, 20, {
				filter: pb.filter("owner = {:id} && evaluation = ''", { id: userId }),
				sort: '-created',
				expand: 'rule',
				fields:
					'id,rule,theme,grade_level,num_blanks,created,verified,expand.rule.id,expand.rule.display_name,expand.rule.rule_type,expand.rule.config'
			})
			.then((res) => {
				pastExercises = res.items.map(mapExercise) as unknown as PastExercise[];
				for (const ex of pastExercises) {
					pastSelectedBlanks[ex.id] = ex.num_blanks;
				}
			})
			.catch((e) => console.error('Failed to load past exercises', e))
			.finally(() => {
				pastLoading = false;
			});
	});

	const selectedRule = $derived(rules.find((r) => r.id === ruleId) ?? null);
	// Liste de verbes (groupes), vocabulaire : tirés au sort, pas de thème, pas d'IA.
	const isVocab = $derived(selectedRule?.rule_type === 'vocab');
	const needsTheme = $derived(selectedRule?.config?.generator !== 'verb_groups' && !isVocab);
	const unitLabel = $derived(unitFor(selectedRule?.rule_type, selectedRule?.config?.generator));
	// Ponctuation : un texte de 15 phrases au plus ; vocabulaire : selon l'exercice.
	const range = $derived(countRange(selectedRule?.rule_type, selectedRule?.config?.generator));
	const minCount = $derived(range[0]);
	const maxCount = $derived(range[1]);
	$effect(() => {
		if (numBlanks > maxCount) numBlanks = maxCount;
		if (numBlanks < minCount) numBlanks = minCount;
	});

	/** Unité d'un exercice déjà généré (num_blanks = nombre de cases / de mots). */
	function pastUnit(rule: PastExercise['rule']): string {
		if (rule?.rule_type === 'punctuation') return 'signes';
		const gen = rule?.config?.generator;
		if (gen === 'vocab_tableau') return 'cases';
		return unitFor(rule?.rule_type, gen);
	}
	/** Pas de version courte : ponctuation, tri par familles, tableau. */
	const fixedLength = (rule: PastExercise['rule']) =>
		rule?.rule_type === 'punctuation' ||
		rule?.config?.generator === 'vocab_groupes' ||
		rule?.config?.generator === 'vocab_tableau';
	const rulesByCategory = $derived(
		CATEGORIES.map((c) => ({
			...c,
			rules: rules.filter((r) =>
				c.id ? r.category === c.id : !CATEGORIES.some((k) => k.id && k.id === r.category)
			)
		})).filter((c) => c.rules.length > 0)
	);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!ruleId || (needsTheme && !theme.trim()) || !gradeLevel || !numBlanks) return;
		submitting = true;
		errorMsg = null;

		if (!auth.user) {
			errorMsg = 'Aucun compte actif. Reconnecte-toi.';
			submitting = false;
			return;
		}
		try {
			const ex = await generateExercise({
				rule_id: ruleId,
				theme: needsTheme ? theme.trim() : '',
				grade_level: gradeLevel,
				num_blanks: numBlanks
			});
			goto(`${base}/exercise/${ex.id}`);
		} catch (e) {
			errorMsg = (e as Error).message;
			submitting = false;
		}
	}

	function launchExisting(ex: PastExercise) {
		const max = pastSelectedBlanks[ex.id] ?? ex.num_blanks;
		const params = new URLSearchParams();
		if (max < ex.num_blanks) params.set('max', String(max));
		const qs = params.toString();
		goto(`${base}/exercise/${ex.id}${qs ? `?${qs}` : ''}`);
	}

	function formatDate(iso: string) {
		const d = new Date(iso);
		return d.toLocaleString('fr-FR', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	}
</script>

<section class="container stack">
	<h1>Nouvel exercice</h1>
	<p class="muted">
		Choisis une notion, un thème, ton niveau et la longueur de l'exercice.
		<a href="{base}/programme">Voir les notions par objectif du programme officiel →</a>
	</p>

	<aside class="disclaimer">
		<strong>⚠️ L'IA peut se tromper.</strong> Le texte généré, les bonnes réponses et le placement
		des trous peuvent contenir des erreurs (incohérence grammaticale, règle mal appliquée). Avant
		d'utiliser un exercice comme support pédagogique, fais-le relire par un professeur ou une
		personne avertie. Les comptes <strong>professeur</strong> et <strong>administrateur</strong>
		peuvent éditer chaque exercice pour corriger les défauts.
	</aside>

	{#if rulesLoading}
		<p class="muted">Chargement des règles…</p>
	{:else if rulesError}
		<p class="error">Impossible de charger les règles : {rulesError}</p>
	{:else}
		<form onsubmit={handleSubmit} class="card stack">
			<div>
				<label for="rule">Notion à pratiquer</label>
				<select id="rule" bind:value={ruleId} required>
					{#each rulesByCategory as cat (cat.id)}
						<optgroup label={cat.label}>
							{#each cat.rules as r (r.id)}
								<option value={r.id}>{r.display_name}</option>
							{/each}
						</optgroup>
					{/each}
				</select>
				{#if selectedRule}
					<p class="muted rule-desc">{selectedRule.short_description}</p>
				{/if}
			</div>

			{#if needsTheme}
			<div>
				<label for="theme">Thème de l'histoire</label>
				<input
					id="theme"
					type="text"
					bind:value={theme}
					placeholder="Ex : Harry Potter à la mer"
					list="theme-suggestions"
					maxlength="120"
					required
				/>
				<datalist id="theme-suggestions">
					{#each SUGGESTED_THEMES as t (t)}
						<option value={t}></option>
					{/each}
				</datalist>
			</div>
			{/if}

			<div>
				<label for="grade">Niveau</label>
				<select id="grade" bind:value={gradeLevel} required>
					{#each GRADE_LEVELS as level (level)}
						<option value={level}>{level}</option>
					{/each}
				</select>
				{#if isVocab}
					<p class="muted rule-desc">
						Le niveau règle la difficulté des mots (CE2, CM1, puis CM2 et 6e). Les exercices de
						vocabulaire viennent d'un lexique vérifié : pas d'IA, pas de thème.
					</p>
				{:else if selectedRule?.config?.generator === 'verb_groups' || selectedRule?.config?.generator === 'conj_present'}
					<p class="muted rule-desc">
						Le niveau règle aussi la difficulté des verbes proposés{selectedRule?.config
							?.generator === 'verb_groups'
							? ' (et, à partir du CM2, une partie est conjuguée dans une phrase)'
							: ''}.
					</p>
				{/if}
			</div>

			<div>
				<label for="num">
					Nombre de {unitLabel} : <strong>{numBlanks}</strong>
				</label>
				<input id="num" type="range" min={minCount} max={maxCount} bind:value={numBlanks} />
			</div>

			<button type="submit" disabled={submitting || (needsTheme && !theme.trim())}>
				{submitting ? 'Le prof prépare ton exercice…' : 'Générer'}
			</button>

			{#if submitting && needsTheme}
				<p class="muted">
					Cela prend en général 30 secondes à 1 minute (parfois 2 ou 3 pour un long texte) : l'IA écrit ton texte sur mesure et le serveur le vérifie. Tu peux laisser la page ouverte et revenir plus tard : l'exercice sera aussi dans ta liste.
				</p>
			{/if}

			{#if errorMsg}
				<p class="error">{errorMsg}</p>
			{/if}
		</form>
	{/if}

	<div class="card stack">
		<h2>Refaire un exercice existant</h2>
		<p class="muted">
			Tes textes générés précédemment sont gardés en mémoire. Tu peux les rejouer (le score d'une
			nouvelle tentative est enregistré séparément) et choisir d'en faire moins de trous que
			l'original.
		</p>

		{#if pastLoading}
			<p class="muted">Chargement…</p>
		{:else if pastExercises.length === 0}
			<p class="muted">Aucun exercice généré pour l'instant.</p>
		{:else}
			<ul class="past-list">
				{#each pastExercises as ex (ex.id)}
					{@const selected = pastSelectedBlanks[ex.id] ?? ex.num_blanks}
					{@const minBlanks = Math.min(3, ex.num_blanks)}
					<li class="past-item">
						<div class="past-meta">
							<div class="past-title">
								<strong>{ex.rule?.display_name ?? ex.rule_id}</strong>
								<span class="muted">· {ex.theme}</span>
								{#if ex.verified}
									<span class="verified-pill" title="Vérifié par un professeur ou administrateur">
										✓ vérifié
									</span>
								{/if}
							</div>
							<div class="muted past-sub">
								{ex.num_blanks}
								{pastUnit(ex.rule)} · {ex.grade_level} ·
								{formatDate(ex.created_at)}
							</div>
						</div>
						<div class="past-controls">
							{#if ex.num_blanks > minBlanks && !fixedLength(ex.rule)}
								<label class="trous-picker">
									<span
										>Faire <strong>{selected}</strong>/{ex.num_blanks}
										{pastUnit(ex.rule)}</span
									>
									<input
										type="range"
										min={minBlanks}
										max={ex.num_blanks}
										bind:value={pastSelectedBlanks[ex.id]}
									/>
								</label>
							{/if}
							<button type="button" onclick={() => launchExisting(ex)}>Lancer</button>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	.rule-desc {
		font-size: 0.9em;
		margin: 6px 0 0;
	}
	.disclaimer {
		background: rgba(201, 122, 29, 0.08);
		border-left: 3px solid var(--color-warning);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-sm);
		font-size: 0.95em;
		line-height: 1.5;
	}
	.past-list {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.past-item {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-4);
		align-items: center;
		padding: var(--space-3) 0;
		border-bottom: 1px solid var(--color-border);
	}
	.past-item:last-child {
		border-bottom: none;
	}
	.past-title strong {
		font-weight: 600;
	}
	.verified-pill {
		display: inline-block;
		margin-left: var(--space-2);
		padding: 2px 8px;
		background: rgba(46, 139, 87, 0.15);
		color: var(--color-success);
		border-radius: 999px;
		font-size: 0.8em;
		font-weight: 500;
	}
	.past-sub {
		font-size: 0.9em;
	}
	.past-controls {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		flex-wrap: wrap;
		justify-content: flex-end;
	}
	.trous-picker {
		display: flex;
		flex-direction: column;
		font-size: 0.85em;
		min-width: 180px;
	}
	.trous-picker input[type='range'] {
		margin-top: 2px;
	}
	@media (max-width: 600px) {
		.past-item {
			grid-template-columns: 1fr;
		}
		.past-controls {
			justify-content: flex-start;
		}
	}
</style>
