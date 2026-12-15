<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { auth } from '$lib/auth.svelte';
	import { activeUsername } from '$lib/active-username.svelte';
	import { reportsState } from '$lib/reports.svelte';
	import { reportsApi, STATUS_LABELS, type Report, type ReportStatus } from '$lib/api/reports';
	import { dateTime } from '$lib/api/history';

	/**
	 * Signalements : « À traiter » (prof en charge, auteur d'une évaluation,
	 * admin) et « Mes signalements » (ceux qu'on a envoyés, avec la réponse).
	 */
	const canReceive = $derived(activeUsername.canEditExercises || activeUsername.isSupervisor);
	const box = $derived.by<'inbox' | 'sent'>(() => {
		const q = page.url.searchParams.get('boite');
		if (q === 'envoyes') return 'sent';
		if (q === 'recus') return 'inbox';
		return canReceive ? 'inbox' : 'sent';
	});
	const all = $derived(page.url.searchParams.get('voir') === 'tout');

	let items = $state<Report[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let replies = $state<Record<string, string>>({});
	let busy = $state<string | null>(null);

	$effect(() => {
		if (!auth.user) return;
		const b = box;
		const s = all ? 'all' : 'open';
		loading = true;
		error = null;
		reportsApi
			.list(b, s)
			.then((r) => {
				items = r.items;
				replies = Object.fromEntries(r.items.map((x) => [x.id, x.reply]));
			})
			.catch((e) => (error = (e as Error).message))
			.finally(() => (loading = false));
	});

	function setParam(key: string, value: string) {
		const u = new URL(page.url);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		goto(u.pathname + u.search, { replaceState: true, keepFocus: true, noScroll: true });
	}

	async function setStatus(r: Report, status: ReportStatus) {
		busy = r.id;
		try {
			const updated = await reportsApi.setStatus(r.id, status, replies[r.id] ?? '');
			// « En attente » : un signalement traité disparaît de la liste.
			items =
				all || status === 'open' ? items.map((x) => (x.id === r.id ? updated : x)) : items.filter((x) => x.id !== r.id);
			void reportsState.refresh(true);
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = null;
		}
	}

	const ROLE: Record<string, string> = { eleve: 'élève', parent: 'parent', prof: 'prof', admin: 'admin' };
</script>

<svelte:head><title>Signalements · GramGame</title></svelte:head>

<section class="container stack">
	<header class="stack">
		<h1>Signalements</h1>
		<p class="muted">
			{#if box === 'inbox'}
				Les problèmes signalés dans les exercices
				{activeUsername.isAdmin ? '(tous, dont ceux des élèves sans professeur)' : 'de tes élèves ou de tes évaluations'}.
				Corrige l'exercice si besoin, puis indique-le : la personne verra ta réponse.
			{:else}
				Les problèmes que tu as signalés et les réponses reçues.
			{/if}
		</p>
	</header>

	{#if canReceive}
		<div class="tabs" role="tablist">
			<button role="tab" aria-selected={box === 'inbox'} class:active={box === 'inbox'} onclick={() => setParam('boite', 'recus')}>
				À traiter {#if reportsState.open}<span class="count">{reportsState.open}</span>{/if}
			</button>
			<button role="tab" aria-selected={box === 'sent'} class:active={box === 'sent'} onclick={() => setParam('boite', 'envoyes')}>
				Mes signalements
			</button>
		</div>
	{/if}

	<div class="chips">
		<button class:active={!all} onclick={() => setParam('voir', '')}>{box === 'inbox' ? 'En attente' : 'En attente de réponse'}</button>
		<button class:active={all} onclick={() => setParam('voir', 'tout')}>Tous</button>
	</div>

	{#if error}<p class="error">{error}</p>{/if}

	{#if loading}
		<p class="muted">Chargement…</p>
	{:else if !items.length}
		<p class="muted empty">
			{box === 'inbox'
				? all
					? 'Aucun signalement pour le moment.'
					: 'Rien à traiter. 🎉'
				: all
					? "Tu n'as encore rien signalé. Le lien « Signaler un problème » est en bas de chaque exercice."
					: 'Aucun signalement en attente.'}
		</p>
	{:else}
		<ul class="list">
			{#each items as r (r.id)}
				<li class="card stack item {r.status}">
					<div class="head">
						<div class="what">
							<strong>{r.rule_name || 'Exercice'}</strong>
							<span class="muted">{r.context || "Tout l'exercice"}</span>
						</div>
						<span class="status {r.status}">{STATUS_LABELS[r.status]}</span>
					</div>
					<blockquote>{r.message}</blockquote>
					<p class="meta muted">
						{#if box === 'inbox'}
							{r.reporter_username} ({ROLE[r.reporter_role] ?? r.reporter_role}){#if r.student_username && r.student_username !== r.reporter_username}{' '}· exercice de {r.student_username}{/if}
							· {dateTime(r.created)}{#if r.to_admin} · <span class="tag">aucun prof : envoyé à l'admin</span>{/if}
						{:else}
							Envoyé à {r.recipients_label} · {dateTime(r.created)}
						{/if}
					</p>

					{#if box === 'inbox'}
						<div class="links">
							{#if r.evaluation}
								<a href={`${base}/evaluations/${r.evaluation}`}>Ouvrir l'évaluation</a>
							{:else}
								<a href={`${base}/exercise/${r.exercise}`}>Voir l'exercice</a>
								<a href={`${base}/exercise/${r.exercise}/edit`}>Modifier l'exercice</a>
							{/if}
							{#if r.attempt}<a href={`${base}/historique/${r.attempt}`}>Voir la copie</a>{/if}
						</div>
						{#if r.status === 'open'}
							<label class="reply">
								<span class="muted small">Réponse (facultative)</span>
								<textarea bind:value={replies[r.id]} rows="2" maxlength="1000" placeholder="Ex : merci, c'est corrigé !"></textarea>
							</label>
							<div class="actions">
								<button type="button" disabled={busy === r.id} onclick={() => setStatus(r, 'resolved')}>Corrigé</button>
								<button type="button" class="secondary" disabled={busy === r.id} onclick={() => setStatus(r, 'dismissed')}>Sans suite</button>
							</div>
						{:else}
							<p class="handled">
								{STATUS_LABELS[r.status]} par {r.handled_by_username || '—'}{#if r.handled_at} le {dateTime(r.handled_at)}{/if}{#if r.reply}
									: « {r.reply} »{/if}
							</p>
							<div class="actions">
								<button type="button" class="secondary" disabled={busy === r.id} onclick={() => setStatus(r, 'open')}>Rouvrir</button>
							</div>
						{/if}
					{:else if r.status !== 'open'}
						<p class="handled">
							<strong>{r.handled_by_username || 'Réponse'}</strong>{#if r.reply} : « {r.reply} »{:else} a traité ton signalement.{/if}
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.tabs {
		display: flex;
		gap: 4px;
		border-bottom: 1px solid var(--color-border);
	}
	.tabs button {
		width: auto;
		padding: 8px 14px;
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
	.count {
		display: inline-block;
		min-width: 20px;
		padding: 0 6px;
		border-radius: 999px;
		background: var(--color-error, #c0392b);
		color: white;
		font-size: 0.8em;
		text-align: center;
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
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 12px;
	}
	.item {
		border-left: 4px solid var(--color-warning, #d18b00);
	}
	.item.resolved {
		border-left-color: var(--color-success, #1f8a4c);
	}
	.item.dismissed {
		border-left-color: #b8bfcc;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 8px;
	}
	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.status {
		flex: 0 0 auto;
		font-size: 0.75em;
		font-weight: 700;
		text-transform: uppercase;
		padding: 2px 8px;
		border-radius: 999px;
		background: #fbeccc;
		color: #7a5200;
	}
	.status.resolved {
		background: #dff3e7;
		color: #13663a;
	}
	.status.dismissed {
		background: #e7eaf0;
		color: #445;
	}
	blockquote {
		margin: 0;
		padding: 6px 10px;
		border-left: 3px solid var(--color-border);
		background: rgba(0, 0, 0, 0.02);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.meta,
	.handled {
		margin: 0;
		font-size: 0.9em;
		overflow-wrap: anywhere;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		font-size: 0.95em;
	}
	.reply {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.reply textarea {
		width: 100%;
		box-sizing: border-box;
	}
	.actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
	.actions button {
		width: auto;
	}
	.tag {
		font-size: 0.9em;
		padding: 0 6px;
		border-radius: 6px;
		background: #e7eaf0;
	}
	.small {
		font-size: 0.88em;
	}
	.empty {
		padding: 12px 0;
	}
</style>
