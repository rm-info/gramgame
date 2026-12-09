<script lang="ts">
	import type { BlankRow, ExerciseExtra } from '$lib/data';
	import type { PerBlank } from '$lib/api/correct';
	import { GROUP_COLORS, TARGET_LABELS } from '$lib/vocab';

	/**
	 * Exercices de vocabulaire (familles de mots, préfixes, suffixes).
	 * kind des questions : intrus | tri | tableau | derive | decoupe | choix.
	 *  - readonly + results : copie corrigée ;
	 *  - readonly sans results : corrigé (sujet avec les réponses, pour l'auteur).
	 */
	interface Props {
		items: BlankRow[];
		responses: Record<number, string | null>;
		/** Mode difficile : contraire / suffixe écrits ; découpage sans indice. */
		writing?: boolean;
		readonly?: boolean;
		results?: PerBlank[] | null;
		extra?: ExerciseExtra | null;
	}

	let { items, responses = $bindable(), writing = false, readonly = false, results = null, extra = null }: Props = $props();

	const kind = $derived(items[0]?.kind ?? '');
	const answerKey = $derived(readonly && !results);
	const resultFor = (pos: number) => results?.find((r) => r.position === pos) ?? null;
	const norm = (s: string | null | undefined) =>
		String(s ?? '')
			.toLowerCase()
			.replace(/[’]/g, "'")
			.trim();

	/** Ordre stable des propositions (le serveur met la bonne en premier). */
	function shuffled(item: BlankRow): string[] {
		const opts = [...(item.options ?? [])];
		let h = 2166136261;
		for (const c of `${item.position}|${item.base ?? ''}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
		const rand = () => {
			h = Math.imul(h ^ (h >>> 15), 2246822507);
			h = Math.imul(h ^ (h >>> 13), 3266489909);
			h ^= h >>> 16;
			return (h >>> 0) / 4294967296;
		};
		for (let i = opts.length - 1; i > 0; i--) {
			const j = Math.floor(rand() * (i + 1));
			[opts[i], opts[j]] = [opts[j], opts[i]];
		}
		return opts;
	}

	// ── Tri par familles ───────────────────────────────────────────────────
	const families = $derived([...new Set(items.map((b) => b.family).filter((f): f is string => !!f))]);
	const groupCount = $derived(Math.min(4, Math.max(2, extra?.groups ?? (families.length || 4))));
	const colors = $derived(GROUP_COLORS.slice(0, groupCount));
	let current = $state('A');
	const colorOf = (id: string | null | undefined) => GROUP_COLORS.find((c) => c.id === id) ?? null;
	// Corrigé : chaque famille prend une couleur.
	const familyColor = (f: string | undefined) => GROUP_COLORS[Math.max(0, families.indexOf(f ?? ''))] ?? null;
	const sorted = $derived(items.filter((b) => responses[b.position]).length);

	function tap(pos: number) {
		if (readonly) return;
		responses[pos] = responses[pos] === current ? null : current;
	}

	// ── Tableau ────────────────────────────────────────────────────────────
	const NATURE_ORDER = ['nom', 'verbe', 'adjectif', 'adverbe'];
	const columns = $derived(
		extra?.columns?.length
			? extra.columns
			: NATURE_ORDER.filter((n) => items.some((b) => b.nature === n || b.base_nature === n))
	);
	const rows = $derived.by(() => {
		const m = new Map<number, BlankRow[]>();
		for (const b of items) {
			const r = b.row ?? 0;
			if (!m.has(r)) m.set(r, []);
			m.get(r)!.push(b);
		}
		return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([row, cells]) => ({ row, cells }));
	});
	const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

	// ── Découpage ──────────────────────────────────────────────────────────
	// Réponse : les morceaux séparés par « | » (« in|vis|ible »).
	const letters = (w: string | undefined) => Array.from(w ?? '');
	/** Coupures (après la lettre i) d'un découpage « in|connu ». */
	function cutsOf(value: string | null | undefined): Set<number> {
		const out = new Set<number>();
		if (!value) return out;
		let n = 0;
		const parts = value.split('|');
		for (let i = 0; i < parts.length - 1; i++) {
			n += Array.from(parts[i]).length;
			out.add(n - 1);
		}
		return out;
	}
	function toggleCut(it: BlankRow, i: number) {
		if (readonly) return;
		const cuts = cutsOf(responses[it.position]);
		if (cuts.has(i)) cuts.delete(i);
		else cuts.add(i);
		const ls = letters(it.word);
		let cur = '';
		const parts: string[] = [];
		ls.forEach((l, k) => {
			cur += l;
			if (cuts.has(k) && k < ls.length - 1) {
				parts.push(cur);
				cur = '';
			}
		});
		parts.push(cur);
		responses[it.position] = parts.length > 1 ? parts.join('|') : null;
	}
	const pretty = (v: string | null | undefined) => (v ? v.split('|').join(' | ') : '—');

	// ── Préfixes possibles ─────────────────────────────────────────────────
	/** Cocher un préfixe : les autres de la ligne passent à « non » (réponse donnée). */
	function pick(it: BlankRow) {
		if (readonly) return;
		const next = responses[it.position] === 'oui' ? 'non' : 'oui';
		for (const b of items) if (b.row === it.row && !responses[b.position]) responses[b.position] = 'non';
		responses[it.position] = next;
	}
</script>

{#if kind === 'intrus'}
	<ol class="vlist">
		{#each items as it (it.position)}
			{@const r = resultFor(it.position)}
			{@const chosenW = readonly ? (r?.given ?? null) : responses[it.position]}
			<li class:ok={r?.ok === true} class:ko={r?.ok === false}>
				<div class="chips" role="radiogroup" aria-label={`Liste ${it.position}`}>
					{#each it.words ?? [] as w (w)}
						{@const chosen = norm(chosenW) === norm(w)}
						{@const isCorrect = !!it.correct && norm(w) === norm(it.correct)}
						<button
							type="button"
							role="radio"
							aria-checked={chosen}
							class="chip"
							class:chosen={!readonly && chosen}
							class:right={readonly && isCorrect}
							class:wrong={readonly && chosen && !isCorrect}
							disabled={readonly}
							onclick={() => (responses[it.position] = w)}>{w}</button
						>
					{/each}
				</div>
				{#if readonly && (r || answerKey) && (r?.explanation || it.explanation)}
					<p class="feedback">{r ? (r.ok ? '✓ ' : '✗ ') : ''}{r?.explanation || it.explanation}</p>
				{/if}
			</li>
		{/each}
	</ol>
{:else if kind === 'tri'}
	{#if !readonly}
		<div class="palette" role="radiogroup" aria-label="Couleur de la famille">
			{#each colors as c, i (c.id)}
				<button
					type="button"
					role="radio"
					aria-checked={current === c.id}
					class="swatch"
					class:active={current === c.id}
					style={`--bg:${c.bg};--bd:${c.border}`}
					onclick={() => (current = c.id)}>Famille {i + 1}</button
				>
			{/each}
		</div>
		<p class="muted small">{sorted} / {items.length} mots rangés. Touche un mot une 2e fois pour l'enlever.</p>
	{/if}
	<div class="chips tri">
		{#each items as it (it.position)}
			{@const r = resultFor(it.position)}
			{@const c = answerKey ? familyColor(it.family) : colorOf(readonly ? (r?.given ?? responses[it.position]) : responses[it.position])}
			<button
				type="button"
				class="chip word"
				class:colored={!!c}
				class:right={!!r && r.ok}
				class:wrong={!!r && !r.ok}
				style={c ? `--bg:${c.bg};--bd:${c.border}` : ''}
				disabled={readonly}
				aria-label={`${it.word}${c ? ` : famille ${GROUP_COLORS.indexOf(c) + 1}` : ''}`}
				onclick={() => tap(it.position)}
				>{it.word}{#if r}<span class="mark">{r.ok ? '✓' : '✗'}</span>{/if}</button
			>
		{/each}
	</div>
	{#if readonly && families.length}
		<div class="families">
			<p class="small"><strong>Les familles :</strong></p>
			<ul>
				{#each families as f, i (f)}
					{@const fc = answerKey ? GROUP_COLORS[i] : null}
					<li>
						{#if fc}<span class="dot" style={`--bg:${fc.bg};--bd:${fc.border}`}></span>{/if}
						{items
							.filter((b) => b.family === f)
							.map((b) => b.word)
							.join(', ')}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
{:else if kind === 'tableau'}
	<div class="table" style={`--cols:${columns.length}`}>
		<div class="thead" aria-hidden="true">
			{#each columns as c (c)}<span>{cap(c)}</span>{/each}
		</div>
		{#each rows as { row, cells } (row)}
			{@const base = cells[0]}
			<div class="trow">
				{#each columns as col (col)}
					{@const cell = cells.find((x) => x.nature === col)}
					{#if col === base.base_nature}
						<div class="tcell given">
							<span class="clabel">{cap(col)}</span>
							<strong>{base.base}</strong>
						</div>
					{:else if cell}
						{@const r = resultFor(cell.position)}
						<div class="tcell" class:ok={r?.ok === true} class:ko={r?.ok === false}>
							<label class="clabel" for={`v-${cell.position}`}>{cap(col)}</label>
							{#if readonly}
								{#if answerKey}
									<span class="given-answer right">{(cell.accepted ?? [cell.correct]).join(', ')}</span>
								{:else}
									<span class="given-answer" class:right={r?.ok} class:wrong={r && !r.ok}>{r?.given ?? '—'}</span>
									{#if r && !r.ok}
										<span class="hint">{r.feedback ?? ''} {r.explanation ?? ''}</span>
									{:else if r?.judged_by === 'ia'}
										<span class="hint">{r.feedback ?? ''}</span>
									{/if}
									{#if r?.judged_by === 'ia'}<span class="tag">corrigé par l'IA</span>{/if}
									{#if r?.uncertain}<span class="hint uncertain">⚠️ À vérifier par un adulte.</span>{/if}
								{/if}
							{:else}
								<input
									id={`v-${cell.position}`}
									type="text"
									bind:value={responses[cell.position]}
									autocomplete="off"
									autocapitalize="off"
									spellcheck="false"
									maxlength="40"
								/>
							{/if}
						</div>
					{:else}
						<div class="tcell empty"><span class="clabel">{cap(col)}</span>—</div>
					{/if}
				{/each}
			</div>
		{/each}
	</div>
{:else if kind === 'decoupe'}
	<ol class="vlist">
		{#each items as it (it.position)}
			{@const r = resultFor(it.position)}
			{@const value = answerKey ? it.correct : readonly ? (r?.given ?? null) : responses[it.position]}
			{@const cuts = cutsOf(value)}
			{@const ls = letters(it.word)}
			<li class:ok={r?.ok === true} class:ko={r?.ok === false}>
				{#if it.structure && (!writing || readonly)}
					<p class="muted small">{it.structure}</p>
				{/if}
				<div
					class="word-cut"
					class:right={readonly && (answerKey || r?.ok)}
					class:wrong={readonly && r && !r.ok}
					role="group"
					aria-label={`Mot ${it.position} : ${it.word}`}
				>
					{#each ls as l, i (i)}
						<span class="letter">{l}</span>
						{#if i < ls.length - 1}
							<button
								type="button"
								class="gap"
								class:cut={cuts.has(i)}
								disabled={readonly}
								aria-pressed={cuts.has(i)}
								aria-label={`Couper après « ${ls.slice(0, i + 1).join('')} »`}
								onclick={() => toggleCut(it, i)}
							></button>
						{/if}
					{/each}
				</div>
				{#if readonly && (r || answerKey)}
					<div class="feedback">
						{#if r}<span>{r.ok ? '✓' : '✗'}</span>{/if}
						{#if r && !r.ok}Réponse : <strong>{pretty(it.correct || r.correct)}</strong>.{/if}
						{r?.explanation || it.explanation || ''}
					</div>
				{/if}
			</li>
		{/each}
	</ol>
{:else if kind === 'choix'}
	<div class="choix">
		{#each rows as { row, cells } (row)}
			{@const base = cells[0]?.base ?? ''}
			<div class="choix-row">
				<p class="base"><strong>{base}</strong></p>
				<div class="chips" role="group" aria-label={`Préfixes pour « ${base} »`}>
					{#each cells as it (it.position)}
						{@const r = resultFor(it.position)}
						{@const v = answerKey ? it.correct : readonly ? (r?.given ?? null) : responses[it.position]}
						{@const isWord = it.correct === 'oui'}
						<button
							type="button"
							class="chip pchip"
							class:chosen={!readonly && v === 'oui'}
							class:right={readonly && isWord && (answerKey || v === 'oui')}
							class:missed={readonly && !answerKey && isWord && v !== 'oui'}
							class:wrong={readonly && !isWord && v === 'oui'}
							disabled={readonly}
							aria-pressed={v === 'oui'}
							onclick={() => pick(it)}
							><span class="check" aria-hidden="true">{v === 'oui' ? '☑' : '☐'}</span><b>{it.prefix}</b>{base}</button
						>
					{/each}
				</div>
				{#if readonly && (answerKey || cells.some((c) => resultFor(c.position)))}
					{@const good = cells.filter((c) => c.correct === 'oui')}
					{@const bad = cells.filter((c) => c.correct === 'non')}
					{@const allOk = !answerKey && cells.every((c) => resultFor(c.position)?.ok)}
					<p class="feedback" class:okc={allOk} class:koc={!answerKey && !allOk}>
						{#if !answerKey}{allOk ? '✓ ' : '✗ '}{/if}Vrais mots : {good.map((c) => c.word || `${c.prefix}${base}`).join(', ')}.
						{#if bad.length}N'existent pas : {bad.map((c) => c.word || `${c.prefix}${base}`).join(', ')}.{/if}
					</p>
				{/if}
			</div>
		{/each}
	</div>
{:else if kind === 'derive'}
	<ol class="vlist">
		{#each items as it (it.position)}
			{@const r = resultFor(it.position)}
			<li class:ok={r?.ok === true} class:ko={r?.ok === false}>
				<p class="base">
					<strong>{it.base}</strong>
					<span class="muted">{it.from_noun ? '(nom)' : ''} → {TARGET_LABELS[it.target ?? ''] ?? it.target}</span>
				</p>
				{#if writing}
					{#if readonly}
						{#if answerKey}
							<p class="given-answer right">{(it.accepted ?? [it.correct]).join(' ou ')}</p>
						{:else}
							<p class="given-answer" class:right={r?.ok} class:wrong={r && !r.ok}>{r?.given ?? '—'}</p>
						{/if}
					{:else}
						<input
							type="text"
							class="answer-input"
							bind:value={responses[it.position]}
							placeholder="Écris le mot"
							autocomplete="off"
							autocapitalize="off"
							spellcheck="false"
							maxlength="40"
							aria-label={`Mot ${it.position}`}
						/>
					{/if}
				{:else}
					<div class="chips" role="radiogroup" aria-label={`Mot ${it.position}`}>
						{#each shuffled(it) as opt (opt)}
							{@const chosen = norm(readonly ? (r?.given ?? null) : responses[it.position]) === norm(opt)}
							{@const isCorrect = !!it.correct && (it.accepted ?? [it.correct]).some((a) => norm(a) === norm(opt))}
							<button
								type="button"
								role="radio"
								aria-checked={chosen}
								class="chip"
								class:chosen={!readonly && chosen}
								class:right={readonly && isCorrect}
								class:wrong={readonly && chosen && !isCorrect}
								disabled={readonly}
								onclick={() => (responses[it.position] = opt)}>{opt}</button
							>
						{/each}
					</div>
				{/if}
				{#if readonly && (r || answerKey)}
					<div class="feedback">
						{#if r}<span>{r.ok ? '✓' : '✗'}</span>{/if}
						{#if r?.feedback}{r.feedback}{/if}
						{#if r && !r.ok && writing}Réponse : <strong>{(it.accepted ?? [r.correct]).join(' ou ')}</strong>.{/if}
						{r?.explanation || it.explanation || ''}
					</div>
				{/if}
			</li>
		{/each}
	</ol>
{/if}

<style>
	.vlist {
		margin: 0;
		padding-left: 1.6em;
		display: flex;
		flex-direction: column;
		gap: var(--space-4, 16px);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		width: auto;
		padding: 6px 12px;
		border-radius: 999px;
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-text);
		font-family: var(--font-serif);
		font-size: 1.05em;
		cursor: pointer;
		line-height: 1.3;
	}
	.chip:hover:not(:disabled) {
		border-color: var(--color-primary);
		background: rgba(47, 93, 177, 0.06);
		color: var(--color-text);
	}
	.chip.chosen,
	.chip.chosen:hover:not(:disabled) {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: white;
	}
	.chip:disabled {
		cursor: default;
		opacity: 1;
	}
	.chip.right {
		background: rgba(46, 139, 87, 0.18);
		border-color: var(--color-success);
		color: var(--color-success);
		font-weight: 600;
	}
	.chip.wrong {
		background: rgba(184, 51, 60, 0.15);
		border-color: var(--color-error);
		color: var(--color-error);
		text-decoration: line-through;
	}
	/* Tri : la couleur de la famille prime ; la correction s'affiche par un repère. */
	.chip.word.colored,
	.chip.word.colored:hover:not(:disabled) {
		background: var(--bg);
		border-color: var(--bd);
		color: #1d1d1d;
		text-decoration: none;
		font-weight: 500;
	}
	.chip.word.colored.wrong {
		outline: 2px solid var(--color-error);
		outline-offset: 1px;
	}
	.mark {
		margin-left: 6px;
		font-weight: 700;
	}
	.chip.word.right .mark {
		color: var(--color-success);
	}
	.chip.word.wrong .mark {
		color: var(--color-error);
	}
	.palette {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 6px;
	}
	.swatch {
		width: auto;
		padding: 6px 12px;
		border-radius: var(--radius-sm, 6px);
		border: 2px solid var(--bd);
		background: var(--bg);
		color: #1d1d1d;
		font-weight: 600;
		cursor: pointer;
	}
	.swatch:hover {
		background: var(--bg);
		color: #1d1d1d;
	}
	.swatch.active {
		box-shadow: 0 0 0 3px var(--color-text);
	}
	.families ul {
		margin: 4px 0 0;
		padding-left: 1.2em;
	}
	.dot {
		display: inline-block;
		width: 0.9em;
		height: 0.9em;
		border-radius: 50%;
		background: var(--bg);
		border: 1px solid var(--bd);
		vertical-align: -0.1em;
		margin-right: 4px;
	}
	.feedback {
		margin: 6px 0 0;
		font-size: 0.92em;
	}
	li.ok .feedback,
	li.ok > .feedback {
		color: var(--color-success);
	}
	li.ko .feedback {
		color: var(--color-error);
	}
	.base {
		margin: 0 0 6px;
		font-family: var(--font-serif);
		font-size: 1.1em;
	}
	.answer-input {
		max-width: 320px;
		font-family: var(--font-serif);
		font-size: 1.05em;
	}
	.given-answer {
		margin: 0;
		font-family: var(--font-serif);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
		display: inline-block;
	}
	.given-answer.right {
		background: rgba(46, 139, 87, 0.15);
	}
	.given-answer.wrong {
		background: rgba(184, 51, 60, 0.12);
	}
	/* Tableau : vrai tableau sur ordinateur, une carte par ligne sur téléphone. */
	.table {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.thead,
	.trow {
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		gap: 8px;
	}
	.thead span {
		font-weight: 700;
		font-size: 0.9em;
		color: var(--color-text-muted, #556);
	}
	.trow {
		padding: 8px 0;
		border-top: 1px solid var(--color-border);
	}
	.tcell {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.tcell input {
		width: 100%;
		font-family: var(--font-serif);
	}
	.tcell.given strong {
		font-family: var(--font-serif);
		font-size: 1.05em;
		padding: 6px 0;
	}
	.tcell.empty {
		color: var(--color-text-muted, #889);
	}
	.clabel {
		display: none;
		font-size: 0.8em;
		color: var(--color-text-muted, #556);
		font-weight: 600;
	}
	.hint {
		font-size: 0.82em;
	}
	.uncertain {
		color: var(--color-warning, #a46a00);
	}
	.tag {
		align-self: flex-start;
		font-size: 0.75em;
		padding: 1px 6px;
		border-radius: 999px;
		border: 1px solid currentColor;
		white-space: nowrap;
	}
	.small {
		font-size: 0.9em;
		margin: 0 0 6px;
	}
	/* Découpage : on touche entre deux lettres pour couper. */
	.word-cut {
		display: inline-flex;
		align-items: stretch;
		flex-wrap: nowrap;
		font-family: var(--font-serif);
		font-size: 1.6em;
		line-height: 1.6;
		padding: 2px 10px;
		border-radius: var(--radius-sm, 6px);
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		max-width: 100%;
	}
	.word-cut.right {
		border-color: var(--color-success);
		background: rgba(46, 139, 87, 0.1);
	}
	.word-cut.wrong {
		border-color: var(--color-error);
		background: rgba(184, 51, 60, 0.08);
	}
	.letter {
		pointer-events: none;
	}
	.gap {
		width: 16px;
		margin: 0 -6px;
		padding: 0;
		border: 0;
		background: transparent;
		position: relative;
		z-index: 1;
		cursor: pointer;
		min-height: 0;
	}
	.gap:hover:not(:disabled)::after {
		content: '';
		position: absolute;
		left: 7px;
		top: 20%;
		bottom: 20%;
		border-left: 2px dashed var(--color-primary);
	}
	.gap.cut {
		margin: 0 2px;
	}
	.gap.cut::after,
	.gap.cut:hover:not(:disabled)::after {
		content: '';
		position: absolute;
		left: 6px;
		top: 8%;
		bottom: 8%;
		border-left: 3px solid var(--color-error);
	}
	.word-cut.right .gap.cut::after {
		border-left-color: var(--color-success);
	}
	.gap:disabled {
		cursor: default;
		background: transparent;
	}
	/* Préfixes : une ligne par mot de base. */
	.choix {
		display: flex;
		flex-direction: column;
		gap: var(--space-4, 16px);
	}
	.pchip b {
		color: var(--color-primary);
	}
	.pchip.chosen b,
	.pchip.right b,
	.pchip.wrong b {
		color: inherit;
	}
	.check {
		margin-right: 4px;
		font-family: var(--font-sans, sans-serif);
	}
	.chip.missed {
		border: 2px dashed var(--color-success);
	}
	.feedback.okc {
		color: var(--color-success);
	}
	.feedback.koc {
		color: var(--color-error);
	}
	@media (max-width: 640px) {
		.thead {
			display: none;
		}
		.trow {
			grid-template-columns: 1fr 1fr;
		}
		.clabel {
			display: block;
		}
	}
</style>
