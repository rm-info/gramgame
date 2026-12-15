<script lang="ts">
	import { base } from '$app/paths';
	import { reportsApi } from '$lib/api/reports';
	import { reportsState } from '$lib/reports.svelte';

	/**
	 * « Signaler un problème » dans un exercice, pour qui ne peut pas le
	 * modifier. Le serveur choisit le destinataire (prof en charge, sinon admin).
	 */
	let {
		exerciseId,
		attemptId = '',
		questions = [],
		label = 'Signaler un problème dans cet exercice'
	}: {
		exerciseId: string;
		attemptId?: string;
		questions?: { position: number; label: string }[];
		label?: string;
	} = $props();

	let open = $state(false);
	let position = $state<string>('');
	let message = $state('');
	let sending = $state(false);
	let error = $state<string | null>(null);
	let sentTo = $state<string | null>(null);

	async function send(e: SubmitEvent) {
		e.preventDefault();
		sending = true;
		error = null;
		const q = questions.find((x) => String(x.position) === position);
		try {
			const r = await reportsApi.create({
				exercise: exerciseId,
				message,
				position: q ? q.position : null,
				context: q ? q.label : "Tout l'exercice",
				attempt: attemptId || undefined
			});
			sentTo = r.recipients_label;
			message = '';
			position = '';
			open = false;
			void reportsState.refresh(true);
		} catch (err) {
			error = (err as Error).message;
		} finally {
			sending = false;
		}
	}
</script>

<div class="report">
	{#if sentTo && !open}
		<p class="sent">
			✓ Merci ! Ton signalement a été envoyé à <strong>{sentTo}</strong>.
			<a href={`${base}/signalements?boite=envoyes`}>Suivre mes signalements</a>
			· <button type="button" class="linklike" onclick={() => ((open = true), (sentTo = null))}>Signaler autre chose</button>
		</p>
	{:else if !open}
		<button type="button" class="linklike trigger" onclick={() => (open = true)}>
			<span aria-hidden="true">⚑</span> {label}
		</button>
	{:else}
		<form class="card stack form" onsubmit={send}>
			<h3>Signaler un problème</h3>
			<p class="muted small">
				Une erreur dans le texte, une bonne réponse fausse, une question pas claire ? Ton
				professeur (ou l'administrateur) sera prévenu et pourra corriger l'exercice.
			</p>
			{#if questions.length}
				<div>
					<label for="report-q-{exerciseId}">Où ?</label>
					<select id="report-q-{exerciseId}" bind:value={position}>
						<option value="">Tout l'exercice</option>
						{#each questions as q (q.position)}
							<option value={String(q.position)}>{q.label}</option>
						{/each}
					</select>
				</div>
			{/if}
			<div>
				<label for="report-m-{exerciseId}">Quel est le problème ?</label>
				<textarea
					id="report-m-{exerciseId}"
					bind:value={message}
					rows="3"
					maxlength="1000"
					required
					minlength="3"
					placeholder="Ex : la bonne réponse devrait être « a » et pas « à »."
				></textarea>
			</div>
			{#if error}<p class="error">{error}</p>{/if}
			<div class="actions">
				<button type="submit" disabled={sending || message.trim().length < 3}>
					{sending ? 'Envoi…' : 'Envoyer'}
				</button>
				<button type="button" class="secondary" onclick={() => ((open = false), (error = null))}>Annuler</button>
			</div>
		</form>
	{/if}
</div>

<style>
	.linklike {
		width: auto;
		padding: 0;
		background: none;
		border: none;
		color: var(--color-primary);
		text-decoration: underline;
		font: inherit;
		cursor: pointer;
	}
	.trigger {
		color: var(--color-text-muted, #556);
		font-size: 0.92em;
	}
	.sent {
		margin: 0;
		font-size: 0.95em;
		color: var(--color-success, #1f8a4c);
	}
	.form h3 {
		margin: 0;
	}
	.small {
		font-size: 0.9em;
		margin: 0;
	}
	textarea {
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
</style>
