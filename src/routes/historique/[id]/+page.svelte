<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { auth } from '$lib/auth.svelte';
	import { historyApi, dateTime, type AttemptDetail } from '$lib/api/history';
	import type { CorrectionResult } from '$lib/api/correct';
	import { reportQuestions, type BlankRow } from '$lib/data';
	import { truncateExercise } from '$lib/truncate-exercise';
	import ResultView from '$lib/components/ResultView.svelte';
	import ExercisePart from '$lib/components/ExercisePart.svelte';
	import ReportButton from '$lib/components/ReportButton.svelte';
	import { activeUsername } from '$lib/active-username.svelte';

	/** Copie corrigée d'un exercice d'entraînement (élève, parent, prof). */
	let detail = $state<AttemptDetail | null>(null);
	let error = $state<string | null>(null);
	let loading = $state(true);

	$effect(() => {
		const id = page.params.id;
		if (!auth.user || !id) return;
		loading = true;
		error = null;
		historyApi
			.get(id)
			.then((d) => (detail = d))
			.catch((e) => (error = (e as Error).message))
			.finally(() => (loading = false));
	});

	const self = $derived(!!detail && detail.student.id === auth.user?.id);
	const backHref = $derived(
		detail && !self ? `${base}/historique?eleve=${encodeURIComponent(detail.student.id)}` : `${base}/historique`
	);
	const ruleType = $derived(detail?.rule.rule_type ?? '');

	const result = $derived<CorrectionResult | null>(
		detail
			? {
					score: detail.score,
					score_total: detail.score_total,
					per_blank: detail.per_blank,
					per_rule_breakdown: detail.per_rule_breakdown,
					per_group_breakdown: detail.per_group_breakdown,
					hard_mode: detail.hard_mode,
					appreciation: detail.appreciation,
					suggested_next_rule_id: null
				}
			: null
	);

	/**
	 * Ce que l'élève a vu : un exercice peut avoir été fait en version courte
	 * (les N premiers trous). On ne montre que les questions corrigées.
	 */
	const view = $derived.by(() => {
		if (!detail) return null;
		const ex = detail.exercise;
		const done = new Set(detail.per_blank.map((b) => b.position));
		const all = ex.blanks;
		if (ruleType === 'punctuation' || all.every((b) => done.has(b.position))) return { text: ex.text, blanks: all };
		if (ruleType === 'multiple_choice' || ruleType === 'free_text') {
			const t = truncateExercise(ex.text, all, done.size);
			return { text: t.text, blanks: t.blanks };
		}
		return { text: ex.text, blanks: all.filter((b) => done.has(b.position)) as BlankRow[] };
	});

	const responses = $derived<Record<number, string | null>>(
		Object.fromEntries(Object.entries(detail?.responses ?? {}).map(([k, v]) => [Number(k), v]))
	);
	const uncertainCount = $derived(detail?.per_blank.filter((b) => b.uncertain).length ?? 0);
	const scoreChanged = $derived(
		!!detail && detail.recomputed && detail.per_blank.filter((b) => b.ok).length !== detail.score
	);
</script>

<section class="container stack">
	<a class="back" href={backHref}>← {self ? 'Mes exercices' : `Exercices de ${detail?.student.username ?? '…'}`}</a>

	{#if loading}
		<p class="muted">Chargement…</p>
	{:else if error || !detail || !result || !view}
		<p class="error">{error ?? 'Exercice introuvable.'}</p>
	{:else}
		<header class="stack head">
			<h1>{detail.rule.display_name}</h1>
			<p class="muted">
				{#if !self}<strong>{detail.student.username}</strong>{" · "}{/if}{dateTime(detail.date)} · Niveau {detail.exercise
					.grade_level}{#if ruleType !== 'vocab' && detail.exercise.theme}
					· Thème : <em>{detail.exercise.theme}</em>{/if}{#if detail.hard_mode}
					· <span class="tag">mode difficile</span>{/if}
			</p>
		</header>

		<ResultView
			{result}
			ruleId={detail.rule.id}
			ruleName={detail.rule.display_name}
			breakdownTitle={ruleType === 'multiple_choice' ? undefined : 'Détail'}
			theme={detail.exercise.theme}
			gradeLevel={detail.exercise.grade_level}
			numBlanks={view.blanks.length}
			actions={false}
		/>

		{#if detail.recomputed && (uncertainCount || scoreChanged)}
			<p class="notice">
				Exercice fait avant la mise en place de l'historique : la correction ci-dessous a été refaite sans l'IA.
				{#if uncertainCount}Les réponses « à vérifier » avaient été jugées par l'IA au moment de l'exercice.{/if}
				La note affichée est celle obtenue ce jour-là.
			</p>
		{/if}

		<div class="card stack copy">
			<h2>{self ? 'Ta copie corrigée' : 'Copie corrigée'}</h2>
			<ExercisePart
				rule={detail.rule}
				text={view.text}
				hardMode={detail.hard_mode}
				blanks={view.blanks}
				extra={detail.exercise.extra}
				responses={responses}
				readonly
				results={detail.per_blank}
			/>
		</div>

		<div class="actions">
			{#if self}
				<a href={`${base}/exercise/${detail.exercise.id}`}><button type="button">Refaire cet exercice</button></a>
				<a href={`${base}/new?rule_id=${encodeURIComponent(detail.rule.id)}`}
					><button type="button" class="secondary">Nouvel exercice sur cette notion</button></a
				>
			{:else}
				<a href={`${base}/historique?eleve=${encodeURIComponent(detail.student.id)}&notion=${encodeURIComponent(detail.rule.id)}`}
					><button type="button" class="secondary">Ses autres exercices sur cette notion</button></a
				>
			{/if}
		</div>

		{#if !activeUsername.canEditExercises}
			<ReportButton
				exerciseId={detail.exercise.id}
				attemptId={detail.id}
				questions={reportQuestions(ruleType, view.blanks)}
			/>
		{/if}
	{/if}
</section>

<style>
	.back {
		font-size: 0.95em;
	}
	.head h1 {
		margin: 0;
	}
	.head p {
		margin: 0;
	}
	.tag {
		font-size: 0.8em;
		padding: 1px 6px;
		border-radius: 999px;
		border: 1px solid currentColor;
	}
	.notice {
		margin: 0;
		padding: 10px 12px;
		border-left: 4px solid var(--color-warning, #a46a00);
		background: rgba(164, 106, 0, 0.08);
		border-radius: var(--radius-sm, 6px);
		font-size: 0.92em;
	}
	.copy h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3, 12px);
	}
	.actions a button {
		width: auto;
	}
</style>
