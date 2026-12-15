<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { auth } from '$lib/auth.svelte';
	import { profileState } from '$lib/profile.svelte';
	import { programmeApi, COVERAGE_LABELS, type Coverage, type Programme } from '$lib/api/programme';

	/**
	 * Correspondance entre le programme officiel (cycle 3) et les notions
	 * GramGame, niveau par niveau. Niveau et filtre dans l'URL (?niveau, ?voir).
	 */
	const LEVELS = ['CM1', 'CM2', '6e'];
	const FILTERS: { id: '' | Coverage; label: string }[] = [
		{ id: '', label: 'Tout' },
		{ id: 'full', label: 'Couvert' },
		{ id: 'partial', label: 'En partie' },
		{ id: 'none', label: 'Pas encore' }
	];

	const level = $derived.by(() => {
		const q = page.url.searchParams.get('niveau');
		if (q && LEVELS.includes(q)) return q;
		const g = profileState.gradeLevel;
		return g && LEVELS.includes(g) ? g : 'CM2';
	});
	const filter = $derived((page.url.searchParams.get('voir') ?? '') as '' | Coverage);

	// Sur téléphone, domaines repliés au départ : la page complète est très longue.
	const compact = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
	let data = $state<Programme | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);

	$effect(() => {
		if (!auth.user) return;
		const l = level;
		loading = true;
		error = null;
		programmeApi
			.get(l)
			.then((r) => (data = r))
			.catch((e) => (error = (e as Error).message))
			.finally(() => (loading = false));
	});

	function setParam(key: string, value: string) {
		const u = new URL(page.url);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		goto(u.pathname + u.search, { replaceState: true, keepFocus: true, noScroll: true });
	}

	const total = $derived(data ? data.counts.full + data.counts.partial + data.counts.none : 0);
	const domains = $derived(
		(data?.domains ?? [])
			.map((d) => ({
				...d,
				chapters: d.chapters
					.map((c) => ({ ...c, objectives: c.objectives.filter((x) => !filter || x.coverage === filter) }))
					.filter((c) => c.objectives.length)
			}))
			.filter((d) => d.chapters.length)
	);
	function domainCounts(d: Programme['domains'][number]) {
		const c = { full: 0, partial: 0, none: 0 };
		for (const ch of d.chapters) for (const x of ch.objectives) if (x.coverage !== 'na') c[x.coverage]++;
		return c;
	}
	const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
</script>

<svelte:head><title>Programme officiel · GramGame</title></svelte:head>

<main class="container stack">
	<header class="stack">
		<h1>Programme officiel</h1>
		<p class="muted">
			Ce que GramGame fait travailler, objectif par objectif, dans le programme de français
			(grammaire, orthographe, vocabulaire). La lecture, l'écriture et l'oral se travaillent
			en dehors de l'appli.
		</p>
	</header>

	<div class="tabs" role="tablist" aria-label="Niveau">
		{#each LEVELS as l (l)}
			<button
				role="tab"
				aria-selected={l === level}
				class:active={l === level}
				onclick={() => setParam('niveau', l)}>{l}</button
			>
		{/each}
	</div>

	{#if error}
		<p class="error">{error}</p>
	{:else if loading && !data}
		<p class="muted">Chargement…</p>
	{:else if data}
		<section class="summary card stack" aria-label="Couverture">
			<div class="bar" aria-hidden="true">
				<span class="seg full" style:width="{pct(data.counts.full)}%"></span>
				<span class="seg partial" style:width="{pct(data.counts.partial)}%"></span>
				<span class="seg none" style:width="{pct(data.counts.none)}%"></span>
			</div>
			<p class="legend">
				<span><i class="dot full"></i><strong>{data.counts.full}</strong> couverts</span>
				<span><i class="dot partial"></i><strong>{data.counts.partial}</strong> en partie</span>
				<span><i class="dot none"></i><strong>{data.counts.none}</strong> pas encore</span>
				<span class="muted">sur {total} objectifs en {level}</span>
			</p>
		</section>

		<div class="chips" aria-label="Filtrer">
			{#each FILTERS as f (f.id)}
				<button class:active={filter === f.id} onclick={() => setParam('voir', f.id)}>{f.label}</button>
			{/each}
		</div>

		{#each domains as d (d.id)}
			{@const c = domainCounts(data.domains.find((x) => x.id === d.id) ?? d)}
			<details class="domain" open={!compact || !!filter}>
				<summary>
					<span class="d-title">{d.label}</span>
					<span class="d-count">
						{#if c.full}<span class="mini full">{c.full}</span>{/if}
						{#if c.partial}<span class="mini partial">{c.partial}</span>{/if}
						{#if c.none}<span class="mini none">{c.none}</span>{/if}
					</span>
				</summary>
				{#each d.chapters as ch (ch.label)}
					<h3 class="chapter">{ch.label}</h3>
					<ul class="objectives">
						{#each ch.objectives as x (x.id)}
							<li class="obj {x.coverage}">
								<div class="obj-head">
									<span class="badge {x.coverage}">{COVERAGE_LABELS[x.coverage]}</span>
									{#if x.levels.length > 1}
										<span class="levels">{x.levels.join(' · ')}</span>
									{/if}
								</div>
								<p class="text">{x.text}</p>
								{#if x.note}<p class="note">{x.note}</p>{/if}
								{#if x.rules.length}
									<div class="rules">
										{#each x.rules as r (r.id)}
											<a class="rule" href="{base}/new?rule_id={encodeURIComponent(r.id)}">{r.display_name}</a>
										{/each}
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{/each}
			</details>
		{:else}
			<p class="muted">Aucun objectif dans cette catégorie.</p>
		{/each}

		{#if data.outside.length && !filter}
			<details class="domain">
				<summary><span class="d-title">En plus du programme</span></summary>
				<p class="muted small">
					Notions de GramGame rattachées à aucun objectif du cycle 3 (révisions des
					années précédentes, ou plus avancées).
				</p>
				<div class="rules">
					{#each data.outside as r (r.id)}
						<a class="rule" href="{base}/new?rule_id={encodeURIComponent(r.id)}">{r.display_name}</a>
					{/each}
				</div>
			</details>
		{/if}

		<p class="muted small source">
			Source : <a href={data.source.url} target="_blank" rel="noopener">{data.source.title}</a>,
			ministère de l'Éducation nationale, {data.source.date}.
		</p>
	{/if}
</main>

<style>
	.tabs {
		display: flex;
		gap: 4px;
		border-bottom: 1px solid var(--color-border);
	}
	.tabs button {
		width: auto;
		flex: 0 0 auto;
		padding: 8px 18px;
		background: transparent;
		color: var(--color-text-muted, #556);
		border: none;
		border-bottom: 3px solid transparent;
		border-radius: 0;
		font-weight: 600;
	}
	.tabs button.active {
		color: var(--color-primary);
		border-bottom-color: var(--color-primary);
	}
	.bar {
		display: flex;
		height: 12px;
		border-radius: 999px;
		overflow: hidden;
		background: var(--color-border);
	}
	.seg.full,
	.dot.full,
	.mini.full {
		background: var(--color-success, #1f8a4c);
	}
	.seg.partial,
	.dot.partial,
	.mini.partial {
		background: var(--color-warning, #d18b00);
	}
	.seg.none,
	.dot.none,
	.mini.none {
		background: #b8bfcc;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin: 0;
		font-size: 0.92em;
	}
	.dot {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		margin-right: 6px;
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
	.domain {
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md, 10px);
		background: var(--color-surface);
		padding: 0 14px 12px;
	}
	.domain summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 12px 0;
		cursor: pointer;
		list-style: none;
	}
	.domain summary::-webkit-details-marker {
		display: none;
	}
	.domain summary::before {
		content: '▸';
		color: var(--color-text-muted, #556);
		transition: transform 0.15s;
	}
	.domain[open] summary::before {
		transform: rotate(90deg);
	}
	.d-title {
		flex: 1;
		font-weight: 700;
		font-size: 1.08em;
	}
	.d-count {
		display: flex;
		gap: 4px;
	}
	.mini {
		min-width: 22px;
		padding: 1px 6px;
		border-radius: 999px;
		color: white;
		font-size: 0.8em;
		font-weight: 700;
		text-align: center;
	}
	.mini.none {
		color: #333;
	}
	.chapter {
		font-size: 0.95rem;
		margin: 12px 0 6px;
		color: var(--color-text-muted, #556);
	}
	.objectives {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	@media (min-width: 900px) {
		.objectives {
			grid-template-columns: 1fr 1fr;
		}
	}
	.obj {
		border: 1px solid var(--color-border);
		border-left: 4px solid #b8bfcc;
		border-radius: 8px;
		padding: 8px 10px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.obj.full {
		border-left-color: var(--color-success, #1f8a4c);
	}
	.obj.partial {
		border-left-color: var(--color-warning, #d18b00);
	}
	.obj.na {
		opacity: 0.7;
	}
	.obj-head {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.badge {
		font-size: 0.75em;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.03em;
		padding: 1px 8px;
		border-radius: 999px;
		background: #e7eaf0;
		color: #445;
	}
	.badge.full {
		background: #dff3e7;
		color: #13663a;
	}
	.badge.partial {
		background: #fbeccc;
		color: #7a5200;
	}
	.levels {
		font-size: 0.8em;
		color: var(--color-text-muted, #556);
	}
	.text {
		margin: 0;
	}
	.note {
		margin: 0;
		font-size: 0.88em;
		color: var(--color-text-muted, #556);
		font-style: italic;
	}
	.rules {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.rule {
		font-size: 0.85em;
		padding: 2px 8px;
		border-radius: 6px;
		background: rgba(47, 93, 177, 0.08);
		color: var(--color-primary);
		text-decoration: none;
	}
	.rule:hover {
		background: rgba(47, 93, 177, 0.16);
	}
	.small {
		font-size: 0.88em;
	}
	.source {
		overflow-wrap: anywhere;
	}
</style>
