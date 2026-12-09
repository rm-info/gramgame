<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { auth } from '$lib/auth.svelte';
	import { historyApi, noteOf, type HistoryItem, type HistoryPage } from '$lib/api/history';

	/**
	 * Historique des exercices d'entraînement : les siens (élève), ou ceux
	 * d'un enfant / élève suivi (?eleve=id). Filtres dans l'URL (?notion, ?jours)
	 * pour que le suivi puisse pointer sur une notion.
	 */
	const PERIODS = [
		{ days: 7, label: '7 jours' },
		{ days: 30, label: '30 jours' },
		{ days: 0, label: 'Tout' }
	];
	const CATEGORIES: Record<string, string> = {
		orthographe: 'Orthographe',
		grammaire: 'Grammaire',
		conjugaison: 'Conjugaison',
		vocabulaire: 'Vocabulaire'
	};

	const studentId = $derived(page.url.searchParams.get('eleve') ?? '');
	const ruleFilter = $derived(page.url.searchParams.get('notion') ?? '');
	const days = $derived(Number(page.url.searchParams.get('jours') ?? 0) || 0);
	const self = $derived(!studentId || studentId === auth.user?.id);

	let items = $state<HistoryItem[]>([]);
	let student = $state<HistoryPage['student'] | null>(null);
	let rules = $state<NonNullable<HistoryPage['rules']>>([]);
	let pageNo = $state(1);
	let hasMore = $state(false);
	let loading = $state(true);
	let loadingMore = $state(false);
	let error = $state<string | null>(null);

	$effect(() => {
		if (!auth.user) return;
		const params = { student: studentId || undefined, rule: ruleFilter || undefined, days: days || undefined };
		loading = true;
		error = null;
		historyApi
			.list(params)
			.then((r) => {
				items = r.items;
				student = r.student;
				rules = r.rules ?? [];
				pageNo = 1;
				hasMore = r.has_more;
			})
			.catch((e) => (error = (e as Error).message))
			.finally(() => (loading = false));
	});

	async function more() {
		loadingMore = true;
		try {
			const r = await historyApi.list({
				student: studentId || undefined,
				rule: ruleFilter || undefined,
				days: days || undefined,
				page: pageNo + 1
			});
			items = [...items, ...r.items];
			pageNo = r.page;
			hasMore = r.has_more;
		} catch (e) {
			error = (e as Error).message;
		}
		loadingMore = false;
	}

	function setFilter(key: 'notion' | 'jours', value: string) {
		const q = new URLSearchParams(page.url.searchParams);
		if (value && value !== '0') q.set(key, value);
		else q.delete(key);
		goto(`${base}/historique${q.toString() ? `?${q}` : ''}`, { replaceState: true, keepFocus: true, noScroll: true });
	}

	const byCategory = $derived.by(() => {
		const m = new Map<string, { id: string; name: string }[]>();
		for (const r of rules) {
			if (!m.has(r.category)) m.set(r.category, []);
			m.get(r.category)!.push(r);
		}
		return [...m.entries()];
	});

	function day(iso: string): string {
		return new Date(iso.replace(' ', 'T')).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
	}
	function hour(iso: string): string {
		return new Date(iso.replace(' ', 'T')).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
	}
	// Regroupement par jour.
	const groups = $derived.by(() => {
		const out: { day: string; items: HistoryItem[] }[] = [];
		for (const it of items) {
			const d = day(it.date);
			if (!out.length || out[out.length - 1].day !== d) out.push({ day: d, items: [] });
			out[out.length - 1].items.push(it);
		}
		return out;
	});
	const level = (it: HistoryItem) => {
		const r = it.score_total ? it.score / it.score_total : 0;
		return r >= 0.8 ? 'good' : r >= 0.5 ? 'mid' : 'low';
	};
	const detailHref = (id: string) => `${base}/historique/${id}`;
</script>

<section class="container stack">
	<header class="stack">
		{#if !self}<a class="back" href={`${base}/suivi`}>← Suivi</a>{/if}
		<h1>{self ? 'Mes exercices' : `Exercices de ${student?.username ?? '…'}`}</h1>
		<p class="muted">
			{self
				? 'Tous tes exercices d’entraînement. Touche un exercice pour revoir ta copie corrigée.'
				: 'Touche un exercice pour voir sa copie corrigée : ses réponses, les bonnes réponses et les explications.'}
		</p>
	</header>

	<div class="filters stack">
		<div class="chips" role="group" aria-label="Période">
			{#each PERIODS as p (p.days)}
				<button type="button" class:active={days === p.days} onclick={() => setFilter('jours', String(p.days))}
					>{p.label}</button
				>
			{/each}
		</div>
		{#if rules.length > 1 || ruleFilter}
			<label class="notion">
				<span class="muted">Notion</span>
				<select value={ruleFilter} onchange={(e) => setFilter('notion', (e.currentTarget as HTMLSelectElement).value)}>
					<option value="">Toutes les notions</option>
					{#each byCategory as [cat, list] (cat)}
						<optgroup label={CATEGORIES[cat] ?? cat}>
							{#each list as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
						</optgroup>
					{/each}
				</select>
			</label>
		{/if}
	</div>

	{#if loading}
		<p class="muted">Chargement…</p>
	{:else if error}
		<p class="error">{error}</p>
	{:else if items.length === 0}
		<p class="muted">
			{ruleFilter || days ? 'Aucun exercice avec ces filtres.' : self ? "Tu n'as pas encore fait d'exercice." : "Pas encore d'exercice fait."}
		</p>
	{:else}
		{#each groups as gr (gr.day)}
			<div class="day stack">
				<h2 class="day-title">{gr.day}</h2>
				<ul class="list">
					{#each gr.items as it (it.id)}
						<li>
							<a href={detailHref(it.id)} class="row">
								<span class="main">
									<span class="name">{it.rule_name}{#if it.hard_mode} <span class="tag">difficile</span>{/if}</span>
									<span class="muted small">{hour(it.date)}{it.theme ? ` · ${it.theme}` : ''}</span>
								</span>
								<span class="note note-{level(it)}">{noteOf(it.score, it.score_total)}<span class="muted">/20</span></span>
								<span class="chev" aria-hidden="true">›</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
		{#if hasMore}
			<button type="button" class="secondary" disabled={loadingMore} onclick={more}
				>{loadingMore ? 'Chargement…' : 'Voir plus'}</button
			>
		{/if}
	{/if}
</section>

<style>
	.back {
		font-size: 0.95em;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chips button {
		width: auto;
		padding: 4px 12px;
		border-radius: 999px;
		background: transparent;
		color: var(--color-primary);
		border: 1px solid var(--color-primary);
		font-size: 0.9em;
	}
	.chips button.active {
		background: var(--color-primary);
		color: white;
	}
	.notion {
		display: flex;
		flex-direction: column;
		gap: 4px;
		max-width: 420px;
	}
	.day-title {
		font-size: 1rem;
		margin: 0;
		color: var(--color-text-muted, #556);
		text-transform: capitalize;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md, 10px);
		background: var(--color-surface);
	}
	.list li + li {
		border-top: 1px solid var(--color-border);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3, 12px);
		padding: 10px 12px;
		color: inherit;
		text-decoration: none;
	}
	.row:hover {
		background: rgba(47, 93, 177, 0.05);
	}
	.main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.name {
		font-weight: 500;
	}
	.small {
		font-size: 0.88em;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.note {
		font-weight: 700;
		white-space: nowrap;
	}
	.note-good {
		color: var(--color-success);
	}
	.note-mid {
		color: var(--color-warning, #a46a00);
	}
	.note-low {
		color: var(--color-error);
	}
	.chev {
		color: var(--color-text-muted, #889);
		font-size: 1.3em;
	}
	.tag {
		font-size: 0.75em;
		padding: 1px 6px;
		border-radius: 999px;
		border: 1px solid currentColor;
		font-weight: 400;
	}
</style>
