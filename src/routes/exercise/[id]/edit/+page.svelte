<script lang="ts">
	import { onMount } from 'svelte';
	import VocabExercise from '$lib/components/VocabExercise.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { pb, errorMessage } from '$lib/pb';
	import { mapExercise, PERSON_LABELS, type ExerciseRow, type BlankRow, type RuleInfo } from '$lib/data';
	import { activeUsername } from '$lib/active-username.svelte';
	import { ruleGroups, groupLabel } from '$lib/confusion';

	/** Ligne éditable : pour la saisie au clavier, les réponses acceptées en texte. */
	type EditRow = BlankRow & {
		accepted_text?: string;
		/** transform : une réponse / une proposition par ligne. */
		references_text?: string;
		options_text?: string;
	};

	const TARGET_OPTIONS: [string, string][] = [
		['negative', 'forme négative'],
		['interrogative', 'interrogative'],
		['exclamative', 'exclamative'],
		['imperative', 'impérative']
	];
	const lines = (t: string | undefined) =>
		(t ?? '')
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);

	interface ExerciseData {
		id: string;
		rule_id: string;
		theme: string;
		grade_level: string;
		num_blanks: number;
		text: string;
		blanks: BlankRow[];
		verified: boolean;
		verified_at: string | null;
		verified_by_username: string | null;
		extra: ExerciseRow['extra'];
		owner: string;
		evaluation: string | null;
	}

	let exerciseId = $derived(page.params.id);

	let exercise = $state<ExerciseData | null>(null);
	// Exercice d'évaluation : son auteur (même parent) peut le corriger avant de la donner.
	const canEdit = $derived(
		activeUsername.canEditExercises ||
			(!!exercise?.evaluation && exercise.owner === pb.authStore.record?.id)
	);
	let rule = $state<RuleInfo | null>(null);
	const ruleType = $derived(rule?.rule_type ?? 'multiple_choice');
	let loading = $state(true);
	let loadError = $state<string | null>(null);

	let editText = $state('');
	let editBlanks = $state<EditRow[]>([]);
	let editVerified = $state(false);
	let saving = $state(false);
	let saveMsg = $state<string | null>(null);
	let saveError = $state<string | null>(null);

	// Ponctuation : noms propres (gardent leur majuscule en début de phrase).
	let properNounsText = $state('');
	const isList = $derived(ruleType === 'qcm' || ruleType === 'span' || ruleType === 'transform');

	const validation = $derived.by(() => {
		if (ruleType === 'punctuation') {
			return {
				markerCount: 0,
				blankCount: 0,
				markersWithoutBlank: [] as number[],
				blanksWithoutMarker: [] as number[],
				incomplete: [] as number[],
				ok: editText.trim().length > 0
			};
		}
		if (ruleType === 'transform') {
			const incomplete = editBlanks
				.filter(
					(b) =>
						!(b.source ?? '').trim() ||
						lines(b.references_text).length === 0 ||
						lines(b.options_text).length !== 3
				)
				.map((b) => b.position);
			return {
				markerCount: 0,
				blankCount: editBlanks.length,
				markersWithoutBlank: [] as number[],
				blanksWithoutMarker: [] as number[],
				incomplete,
				ok: editBlanks.length > 0 && incomplete.length === 0
			};
		}
		if (ruleType === 'span') {
			const incomplete = editBlanks
				.filter((b) => !/\[\[[^\]]+\]\]/.test(b.prompt ?? ''))
				.map((b) => b.position);
			return {
				markerCount: 0,
				blankCount: editBlanks.length,
				markersWithoutBlank: [] as number[],
				blanksWithoutMarker: [] as number[],
				incomplete,
				ok: editBlanks.length > 0 && incomplete.length === 0
			};
		}
		if (ruleType === 'qcm') {
			const incomplete = editBlanks
				.filter((b) => !(b.prompt ?? '').trim() || !(rule?.candidates ?? []).includes(b.correct))
				.map((b) => b.position);
			return {
				markerCount: 0,
				blankCount: editBlanks.length,
				markersWithoutBlank: [] as number[],
				blanksWithoutMarker: [] as number[],
				incomplete,
				ok: editBlanks.length > 0 && incomplete.length === 0
			};
		}
		const incomplete =
			ruleType === 'free_text'
				? editBlanks.filter((b) => parseAccepted(b.accepted_text).length === 0).map((b) => b.position)
				: [];
		const matches = [...editText.matchAll(/\{\{(\d+)\}\}/g)];
		const markerPositions = new Set(matches.map((m) => Number(m[1])));
		const blankPositions = new Set(editBlanks.map((b) => b.position));
		const markersWithoutBlank = [...markerPositions].filter((p) => !blankPositions.has(p));
		const blanksWithoutMarker = [...blankPositions].filter((p) => !markerPositions.has(p));
		return {
			markerCount: markerPositions.size,
			blankCount: blankPositions.size,
			markersWithoutBlank,
			blanksWithoutMarker,
			incomplete,
			ok:
				markersWithoutBlank.length === 0 &&
				blanksWithoutMarker.length === 0 &&
				incomplete.length === 0 &&
				editBlanks.length > 0
		};
	});

	onMount(async () => {
		let ex: ExerciseRow;
		try {
			ex = mapExercise(
				await pb.collection('exercises').getOne(exerciseId ?? '', { expand: 'rule' })
			);
		} catch (e) {
			loadError =
				(e as { status?: number })?.status === 404 ? 'Exercice introuvable.' : errorMessage(e);
			loading = false;
			return;
		}
		exercise = ex as ExerciseData;
		editText = exercise.text;
		const type = ex.rule?.rule_type ?? 'multiple_choice';
		editBlanks = exercise.blanks
			.map((b): EditRow => {
				if (type === 'free_text') {
					return { ...b, accepted_text: (b.accepted?.length ? b.accepted : [b.correct]).join(', ') };
				}
				if (type === 'qcm' || type === 'span') return { ...b };
				if (type === 'transform') {
					return {
						...b,
						references_text: (b.references ?? []).join('\n'),
						options_text: (b.options ?? []).join('\n')
					};
				}
				// L'ancien champ distractor est abandonné : les options viennent des groupes.
				return { position: b.position, correct: b.correct };
			})
			.sort((a, b) => a.position - b.position);
		if (type === 'punctuation') editBlanks = [];
		properNounsText = (ex.extra?.proper_nouns ?? []).join(', ');
		editVerified = exercise.verified;

		if (!ex.rule) {
			loadError = 'Règle introuvable.';
			loading = false;
			return;
		}
		rule = ex.rule;
		loading = false;
	});

	function addBlank() {
		const usedPositions = new Set(editBlanks.map((b) => b.position));
		let pos = 1;
		while (usedPositions.has(pos)) pos++;
		const cands = rule?.candidates ?? [];
		let row: EditRow = { position: pos, correct: cands[0] ?? '' };
		if (ruleType === 'free_text') row = { position: pos, correct: '', verb: '', person: '3s', accepted_text: '' };
		if (ruleType === 'qcm') {
			const next = Math.max(0, ...editBlanks.map((b) => b.position)) + 1;
			row = { position: next, prompt: '', correct: cands[0] ?? '', explanation: '' };
		}
		if (ruleType === 'span') {
			const next = Math.max(0, ...editBlanks.map((b) => b.position)) + 1;
			row = { position: next, prompt: '', correct: '', explanation: '', kind: 'simple' };
		}
		if (ruleType === 'transform') {
			const next = Math.max(0, ...editBlanks.map((b) => b.position)) + 1;
			row = {
				position: next,
				source: '',
				target: rule?.config?.targets?.[0] ?? 'negative',
				correct: '',
				references_text: '',
				options_text: '',
				explanation: ''
			};
		}
		editBlanks = [...editBlanks, row].sort((a, b) => a.position - b.position);
	}

	function parseAccepted(text: string | undefined): string[] {
		return (text ?? '')
			.split(',')
			.map((w) => w.trim())
			.filter(Boolean);
	}

	/** Lignes éditées → format stocké. */
	function blanksForSave(): BlankRow[] {
		if (ruleType === 'free_text') {
			return editBlanks.map(({ accepted_text, ...b }) => {
				const accepted = parseAccepted(accepted_text);
				return { ...b, accepted, correct: accepted[0] ?? '' };
			});
		}
		if (ruleType === 'qcm') {
			// Questions renumérotées dans l'ordre affiché.
			return editBlanks.map((b, i) => ({
				...b,
				position: i + 1,
				prompt: (b.prompt ?? '').trim(),
				explanation: (b.explanation ?? '').trim(),
				category: b.correct
			}));
		}
		if (ruleType === 'transform') {
			// Revalidé côté serveur (références correctes, 3 propositions, la bonne en 1er).
			return editBlanks.map((b, i) => {
				const options = lines(b.options_text);
				return {
					position: i + 1,
					source: (b.source ?? '').trim(),
					target: b.target,
					references: lines(b.references_text),
					options,
					correct: options[0] ?? '',
					explanation: (b.explanation ?? '').trim()
				};
			});
		}
		if (ruleType === 'span') {
			// Mots, réponse attendue et catégorie recalculés par le serveur.
			return editBlanks.map((b, i) => ({
				position: i + 1,
				prompt: (b.prompt ?? '').trim(),
				explanation: (b.explanation ?? '').trim(),
				kind: b.kind ?? 'simple',
				correct: ''
			}));
		}
		// Ponctuation : signes attendus recalculés par le serveur à partir du texte.
		if (ruleType === 'punctuation') return exercise?.blanks ?? [];
		return editBlanks.map((b) => ({ position: b.position, correct: b.correct }));
	}

	function removeBlank(position: number) {
		editBlanks = editBlanks.filter((b) => b.position !== position);
	}

	async function handleSave() {
		if (!exercise) return;
		saving = true;
		saveError = null;
		saveMsg = null;

		// On n'envoie le flag que s'il a basculé : le serveur pose alors
		// verified_at / verified_by_username (et les préserve sinon).
		const verificationFields =
			editVerified !== exercise.verified ? { verified: editVerified } : {};

		// Les méta de vérification (date, auteur) sont posées côté serveur.
		let updated: ExerciseRow;
		try {
			updated = mapExercise(
				await pb.collection('exercises').update(exercise.id, {
					text: editText,
					blanks: blanksForSave(),
					num_blanks: editBlanks.length,
					...(ruleType === 'punctuation'
						? {
								extra: {
									...(exercise.extra ?? {}),
									proper_nouns: properNounsText
										.split(',')
										.map((w) => w.trim())
										.filter(Boolean)
								}
							}
						: {}),
					...verificationFields
				})
			);
		} catch (e) {
			saving = false;
			saveError = errorMessage(e);
			return;
		}
		saving = false;
		// Synchronise l'état local pour que les prochains saves comparent
		// correctement.
		exercise.blanks = updated.blanks;
		exercise.extra = updated.extra;
		exercise.verified = updated.verified;
		exercise.verified_at = updated.verified_at;
		exercise.verified_by_username = updated.verified_by_username;
		saveMsg = 'Modifications enregistrées.';
	}
</script>

<section class="container stack editor-container">
	{#if loading}
		<p class="muted">Chargement…</p>
	{:else if loadError}
		<div class="card stack">
			<h1>Oups</h1>
			<p class="error">{loadError}</p>
		</div>
	{:else if exercise && rule && ruleType === 'vocab'}
		<header class="stack">
			{#if exercise.evaluation}
				<a href={`${base}/evaluations/${exercise.evaluation}`} class="back">← Retour à l'évaluation</a>
			{:else}
				<a href={`${base}/exercise/${exercise.id}`} class="back">← Retour à l'exercice</a>
			{/if}
			<h1>{rule.display_name}</h1>
			<p class="muted">Niveau : {exercise.grade_level}</p>
		</header>
		<aside class="card">
			Les exercices de vocabulaire sont tirés d'un lexique écrit et vérifié à la main : ils ne se
			modifient pas ici. Pour un autre tirage, {exercise.evaluation
				? 'utilise « Regénérer » dans l’évaluation'
				: 'génère un nouvel exercice'}.
		</aside>
		<div class="card stack">
			<h2>Corrigé</h2>
			<p class="consigne">{exercise.text}</p>
			<VocabExercise items={exercise.blanks} responses={{}} readonly writing={rule.config?.hard_mode === 'writing'} extra={exercise.extra} />
		</div>
	{:else if exercise && rule}
		<header class="stack">
			{#if exercise.evaluation}
				<a href={`${base}/evaluations/${exercise.evaluation}`} class="back">← Retour à l'évaluation</a>
			{:else}
				<a href={`${base}/exercise/${exercise.id}`} class="back">← Retour à l'exercice</a>
			{/if}
			<h1>Édition d'un exercice</h1>
			<p class="muted">
				<strong>{rule.display_name}</strong> · Thème : <em>{exercise.theme}</em> · Niveau :
				{exercise.grade_level}
			</p>
			{#if !canEdit}
				<p class="error">Tu n'as pas les droits pour éditer cet exercice.</p>
			{/if}
		</header>

		<div class="editor-grid">
			<div class="card stack editor-pane editor-pane-text">
				{#if ruleType === 'punctuation'}
				<label for="text">Texte ponctué (l'élève le verra sans ponctuation, en minuscules en début de phrase) :</label>
				<textarea id="text" bind:value={editText}></textarea>
				<label for="proper">Noms propres (gardent leur majuscule), séparés par des virgules :</label>
				<input id="proper" type="text" bind:value={properNounsText} placeholder="Léa, Paris" />
				<p class="muted small">
					Ponctuation autorisée : <code>.</code> <code>,</code> <code>?</code> <code>!</code>. Les
					signes attendus sont recalculés à l'enregistrement. Un <code>.</code> attendu accepte aussi
					<code>!</code> ; un <code>!</code> accepte <code>.</code> sauf dans une phrase exclamative
					(« Quel… », « Comme… »).
				</p>
				{:else if ruleType === 'transform'}
				<label for="text">Consigne (non affichée : l'écran donne sa propre consigne selon le mode) :</label>
				<textarea id="text" bind:value={editText} rows="2" class="consigne-input"></textarea>
				<p class="muted small">
					Pour chaque phrase : les <strong>réponses acceptées</strong> (une par ligne, toutes les
					bonnes formulations) servent au QCM et guident la correction de l'IA en mode écriture ; les
					<strong>3 propositions du QCM</strong> : la bonne en premier (elle doit être parmi les
					réponses acceptées), puis deux erreurs typiques. L'ordre est mélangé à l'affichage.
				</p>
				{:else if ruleType === 'span'}
				<label for="text">Consigne affichée à l'élève :</label>
				<textarea id="text" bind:value={editText} rows="3" class="consigne-input"></textarea>
				<p class="muted small">
					Dans chaque phrase, mets le groupe nominal sujet complet entre <code>[[ ]]</code> (ex. :
					<code>Ce matin, [[le facteur de Léa]] passe.</code>). Les mots à cliquer et la bonne
					réponse sont recalculés à l'enregistrement.
				</p>
				{:else if ruleType === 'qcm'}
				<label for="text">Consigne affichée à l'élève :</label>
				<textarea id="text" bind:value={editText} rows="3" class="consigne-input"></textarea>
				<p class="muted small">
					Dans chaque question, le passage entre <code>[[ ]]</code> est mis en surbrillance (ex. :
					<code>[[Le chien des voisins]] aboie.</code>). Réponses possibles :
					{rule.candidates.join(', ')}.
				</p>
				{:else}
				<label for="text">
					Texte (les marqueurs <code>{'{{1}}'}</code>, <code>{'{{2}}'}</code>, … indiquent les
					trous) :
				</label>
				<textarea id="text" bind:value={editText}></textarea>

				<div class="stats">
					<span
						>Marqueurs détectés dans le texte :
						<strong>{validation.markerCount}</strong></span
					>
					<span>Trous définis : <strong>{validation.blankCount}</strong></span>
				</div>

				{#if validation.markersWithoutBlank.length > 0}
					<p class="warning">
						Marqueurs présents dans le texte sans trou défini :
						{validation.markersWithoutBlank.map((p) => `{{${p}}}`).join(', ')}
					</p>
				{/if}
				{#if validation.blanksWithoutMarker.length > 0}
					<p class="warning">
						Trous définis sans marqueur dans le texte :
						{validation.blanksWithoutMarker.map((p) => `{{${p}}}`).join(', ')}
					</p>
				{/if}
				{/if}
				{#if validation.incomplete.length > 0}
					<p class="warning">
						{isList ? 'Questions incomplètes' : 'Trous sans réponse acceptée'} :
						{validation.incomplete.join(', ')}
					</p>
				{/if}
			</div>

			{#if ruleType !== 'punctuation'}
			<div class="card stack editor-pane editor-pane-blanks">
				<div class="row-between">
					<h2>{isList ? (ruleType === 'qcm' ? 'Questions' : 'Phrases') : 'Trous'}</h2>
					<button type="button" class="secondary" onclick={addBlank}>
						+ Ajouter {isList ? (ruleType === 'qcm' ? 'une question' : 'une phrase') : 'un trou'}
					</button>
				</div>

				<div class="blanks-scroll">
					{#if editBlanks.length === 0}
						<p class="muted">Rien pour l'instant. Ajoute-en avec le bouton ci-dessus.</p>
					{:else if ruleType === 'transform'}
						<ol class="qcm-edit">
							{#each editBlanks as b (b.position)}
								<li class="stack">
									<div class="qcm-row">
										<input type="text" bind:value={b.source} placeholder="Phrase de départ" />
										<select bind:value={b.target} aria-label="Transformation">
											{#each TARGET_OPTIONS as [value, label] (value)}
												<option {value}>{label}</option>
											{/each}
										</select>
										<button
											type="button"
											class="link danger"
											title="Supprimer cette phrase"
											onclick={() => removeBlank(b.position)}
										>
											✕
										</button>
									</div>
									<label class="small"
										>Réponses acceptées (une par ligne)
										<textarea rows="2" bind:value={b.references_text}></textarea>
									</label>
									<label class="small"
										>Propositions du QCM : la bonne d'abord, puis 2 erreurs
										<textarea rows="3" bind:value={b.options_text}></textarea>
									</label>
									<input
										type="text"
										bind:value={b.explanation}
										placeholder="Explication (montrée après correction)"
									/>
								</li>
							{/each}
						</ol>
					{:else if ruleType === 'span'}
						<ol class="qcm-edit">
							{#each editBlanks as b (b.position)}
								<li class="stack">
									<input
										type="text"
										bind:value={b.prompt}
										placeholder="Ce matin, [[le facteur]] passe."
									/>
									<div class="qcm-row">
										<select bind:value={b.kind} aria-label="Type de sujet">
											<option value="simple">sujet court</option>
											<option value="long">sujet long</option>
											<option value="eloigne">après un complément</option>
											<option value="compose">sujet composé</option>
											<option value="inverse">sujet inversé</option>
										</select>
										<input
											type="text"
											bind:value={b.explanation}
											placeholder="Explication (montrée après correction)"
										/>
										<button
											type="button"
											class="link danger"
											title="Supprimer cette phrase"
											onclick={() => removeBlank(b.position)}
										>
											✕
										</button>
									</div>
								</li>
							{/each}
						</ol>
					{:else if ruleType === 'qcm'}
						<ol class="qcm-edit">
							{#each editBlanks as b (b.position)}
								<li class="stack">
									<input type="text" bind:value={b.prompt} placeholder="[[Le chien des voisins]] aboie." />
									<div class="qcm-row">
										<select bind:value={b.correct} aria-label="Bonne réponse">
											{#each rule.candidates as c (c)}
												<option value={c}>{c}</option>
											{/each}
										</select>
										<input
											type="text"
											bind:value={b.explanation}
											placeholder="Explication (montrée après correction)"
										/>
										<button
											type="button"
											class="link danger"
											title="Supprimer cette question"
											onclick={() => removeBlank(b.position)}
										>
											✕
										</button>
									</div>
								</li>
							{/each}
						</ol>
					{:else if ruleType === 'free_text'}
						<p class="muted small">
							Réponses acceptées séparées par des virgules ; la première est celle montrée en
							correction (ex. <code>étiquette, étiquète</code> pour accepter l'orthographe
							rectifiée).
						</p>
						<table class="blanks-table stack-table">
							<thead>
								<tr>
									<th>Trou</th>
									<th>Verbe</th>
									<th>Personne</th>
									<th>Réponses acceptées</th>
									<th></th>
								</tr>
							</thead>
							<tbody>
								{#each editBlanks as b (b.position)}
									<tr>
										<td data-label="Trou"><code>{`{{${b.position}}}`}</code></td>
										<td data-label="Verbe"><input type="text" class="cell-input" bind:value={b.verb} /></td>
										<td data-label="Personne">
											<select bind:value={b.person}>
												{#each Object.entries(PERSON_LABELS) as [code, label] (code)}
													<option value={code}>{label}</option>
												{/each}
											</select>
										</td>
										<td data-label="Réponses"><input type="text" class="cell-input wide" bind:value={b.accepted_text} /></td>
										<td data-label="" class="actions">
											<button
												type="button"
												class="link danger"
												title="Supprimer ce trou"
												onclick={() => removeBlank(b.position)}
											>
												✕
											</button>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{:else}
						<table class="blanks-table">
							<thead>
								<tr>
									<th>Position</th>
									<th>Bonne réponse</th>
									<th></th>
								</tr>
							</thead>
							<tbody>
								{#each editBlanks as b (b.position)}
									<tr>
										<td><code>{`{{${b.position}}}`}</code></td>
										<td>
											<select bind:value={b.correct}>
												{#each ruleGroups(rule) as g (groupLabel(g))}
													<optgroup label={groupLabel(g)}>
														{#each g as c (c)}
															<option value={c}>{c}</option>
														{/each}
													</optgroup>
												{/each}
											</select>
										</td>
										<td class="actions">
											<button
												type="button"
												class="link danger"
												title="Supprimer ce trou"
												onclick={() => removeBlank(b.position)}
											>
												✕
											</button>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			</div>
			{/if}
		</div>

		{#if !exercise.evaluation}
		<div class="card stack">
			<label class="verify-row">
				<input type="checkbox" bind:checked={editVerified} />
				<span>
					<strong>Marquer cet exercice comme vérifié.</strong>
					{#if exercise.verified && exercise.verified_at}
						<span class="muted small">
							(actuellement vérifié{#if exercise.verified_by_username} par <strong>{exercise.verified_by_username}</strong>{/if} le {new Date(exercise.verified_at).toLocaleDateString('fr-FR')})
						</span>
					{/if}
				</span>
			</label>
			<p class="muted small">
				Le badge « Vérifié » apparaîtra à côté du titre quand un utilisateur ouvrira cet exercice.
				À cocher uniquement si le texte et les bonnes réponses sont conformes après relecture.
			</p>
		</div>
		{/if}

		<div class="actions">
			<button
				type="button"
				onclick={handleSave}
				disabled={saving || !validation.ok || !canEdit}
			>
				{saving ? 'Enregistrement…' : 'Enregistrer'}
			</button>
			{#if !validation.ok}
				<span class="muted">Résous les incohérences ci-dessus avant d'enregistrer.</span>
			{/if}
			{#if saveMsg}
				<span class="ok">{saveMsg}</span>
			{/if}
			{#if saveError}
				<span class="error">{saveError}</span>
			{/if}
		</div>
	{/if}
</section>

<style>
	.back {
		font-size: 0.9em;
	}
	textarea {
		width: 100%;
		min-height: 220px;
		font-family: var(--font-serif);
		font-size: 1rem;
		line-height: 1.6;
		padding: var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		resize: vertical;
	}
	.editor-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	@media (min-width: 900px) {
		/* Élargit le container pour laisser respirer les 2 colonnes ; uniquement
		   sur l'éditeur, pas sur les autres pages où la largeur 760px reste
		   le bon confort de lecture. */
		.editor-container {
			max-width: min(1400px, calc(100vw - 2 * var(--space-4)));
		}
		.editor-grid {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: stretch;
		}
		.editor-pane {
			height: calc(100vh - 280px);
			min-height: 450px;
			max-height: 800px;
			display: flex;
			flex-direction: column;
			overflow: hidden;
		}
		/* Le textarea prend toute la hauteur restante du panneau gauche */
		.editor-pane-text textarea {
			flex: 1;
			min-height: 0;
			resize: none;
		}
		/* La zone scrollable des trous prend toute la hauteur restante du panneau droit */
		.editor-pane-blanks .blanks-scroll {
			flex: 1;
			min-height: 0;
			overflow-y: auto;
			margin: 0 calc(-1 * var(--space-6));
			padding: 0 var(--space-6);
		}
	}
	.blanks-scroll {
		/* Sur mobile : pas de hauteur contrainte, scroll naturel de la page */
		overflow-y: auto;
	}
	.stats {
		display: flex;
		gap: var(--space-6);
		font-size: 0.95em;
		color: var(--color-text-muted);
	}
	.warning {
		color: var(--color-warning);
		font-size: 0.95em;
	}
	.row-between {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.row-between h2 {
		margin: 0;
	}
	.blanks-table {
		width: 100%;
		border-collapse: collapse;
	}
	.blanks-table th,
	.blanks-table td {
		text-align: left;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--color-border);
	}
	.blanks-table th {
		font-size: 0.85em;
		text-transform: uppercase;
		color: var(--color-text-muted);
	}
	.blanks-table select {
		padding: 4px 8px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		flex-wrap: wrap;
	}
	button.link {
		background: transparent;
		color: var(--color-primary);
		border: 1px solid transparent;
		padding: 4px 8px;
		font-size: 1.05em;
	}
	button.link:hover {
		background: rgba(47, 93, 177, 0.08);
	}
	button.link.danger {
		color: var(--color-error);
	}
	button.link.danger:hover {
		background: rgba(184, 51, 60, 0.1);
	}
	.ok {
		color: var(--color-success);
	}
	.actions .error {
		color: var(--color-error);
	}
	.verify-row {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
	}
	.verify-row input[type='checkbox'] {
		margin-top: 4px;
	}
	.small {
		font-size: 0.9em;
	}
	.consigne-input {
		min-height: 4em;
	}
	.cell-input {
		width: 8em;
		padding: 4px 6px;
	}
	.cell-input.wide {
		width: 12em;
	}
	.qcm-edit {
		margin: 0;
		padding-left: 1.4em;
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}
	.qcm-edit .stack {
		gap: 6px;
	}
	.qcm-row {
		display: flex;
		gap: 6px;
		align-items: center;
	}
	.qcm-row select {
		width: auto;
	}
	.qcm-row input {
		flex: 1;
	}
</style>
