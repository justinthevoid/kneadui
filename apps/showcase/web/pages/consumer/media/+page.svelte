<script lang="ts">
	import { onMount } from 'svelte';
	import {
		ThemeProvider,
		Button,
		MediaIdentity,
		MediaArtwork,
		EmptyState,
		ResultReceipt,
		type ReceiptOutcome
	} from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let brand = $state<'linen' | 'iris'>('linen');
	let mode = $state<'light' | 'dark'>('light');
	let host = $state<'standalone' | 'chatgpt'>('standalone');
	let motion = $state<'system' | 'none'>('system');
	let selected = $state(false);
	let detailOpen = $state(false);
	let permission = $state(false);
	let outcome = $state<ReceiptOutcome>('unknown');
	let verifiedEvidence = $state<string | null>(null);
	let missingArtwork = $state(false);
	let expandedName = $state(false);

	const identity = {
		title: 'A small light on the landing',
		artist: 'Harbor Hours',
		edition: 'Original recording',
		source: 'Catalog · US storefront · exact edition'
	};
	const longTitle =
		'The long way home — a quiet rehearsal at the end of a very ordinary day / 風の中の手紙 / رسالة إلى ضوء المساء';
	function reset() {
		selected = false;
		detailOpen = false;
		permission = false;
		outcome = 'unknown';
		verifiedEvidence = null;
		missingArtwork = false;
		expandedName = false;
	}
</script>

<svelte:head><title>Media &amp; result patterns — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<nav><a href="/">← Interaction lab</a><a href="/consumer">Built-package player</a></nav>
	<p class="overline">KNEAD UI / PACKAGED CONSUMER / MEDIA &amp; RESULTS</p>
	<h1>Music identities and truthful results.</h1>
	<p class="intro">
		The source is the same package used by other apps. The metadata and operations below are
		fictional. No media SDK, account, or network write is connected.
	</p>
	<div class="controls" aria-label="Presentation options">
		<Button onclick={() => (brand = brand === 'linen' ? 'iris' : 'linen')}>Switch palette</Button>
		<Button onclick={() => (mode = mode === 'light' ? 'dark' : 'light')}>Switch color mode</Button>
		<Button onclick={() => (host = host === 'chatgpt' ? 'standalone' : 'chatgpt')}
			>Switch host profile</Button
		>
		<Button onclick={() => (motion = motion === 'system' ? 'none' : 'system')}
			>Toggle no motion</Button
		>
	</div>
	<div class="layout">
		<ThemeProvider {brand} {mode} {host} {motion} density="comfortable">
			<section class="canvas" aria-label="Media identity examples">
				<h2>Recognize the recording</h2>
				<p class="subheading">
					Artwork and metadata share an identity, but only a named action changes a selection.
				</p>
				<div class="specimen" data-example="media-primary">
					<MediaIdentity
						title={identity.title}
						subtitle={identity.artist}
						supporting={identity.edition + ' · ' + identity.source}
						artworkSize="md"
						artworkFallback="No authorized album artwork"
						heading={3}
						current={true}
						currentLabel="Current fixture"
						{selected}
						onopen={() => (detailOpen = !detailOpen)}
					>
						{#snippet actions()}
							<Button aria-pressed={selected} onclick={() => (selected = !selected)}
								>{selected ? 'Remove selection' : 'Select'}</Button
							>
						{/snippet}
					</MediaIdentity>
					{#if detailOpen}<p class="detail" role="status">
							Exact recording reference: catalog:fixture-03. This link opened a detail state;
							playback did not start.
						</p>{/if}
				</div>
				<div class="specimen" data-example="media-long">
					<MediaIdentity
						artworkSize="sm"
						title={expandedName ? longTitle : 'Windows after the rain'}
						subtitle="June Atlas / مير ا فالي"
						supporting="Original library import · no catalog substitution"
						current={false}
						selected={false}
					>
						{#snippet actions()}
							<Button onclick={() => (expandedName = !expandedName)}>Toggle long title</Button>
						{/snippet}
					</MediaIdentity>
				</div>
				<div class="specimen" data-example="artwork-fallback">
					<p class="subheading">
						Missing artwork must not collapse its space or become an unrelated album.
					</p>
					<MediaArtwork
						src={missingArtwork ? '/artwork-does-not-exist-for-knead-fixture.png' : null}
						decorative={false}
						fallbackLabel="Artwork unavailable"
						size="lg"
					/>
					<Button onclick={() => (missingArtwork = !missingArtwork)}>Toggle missing image</Button>
				</div>
			</section>
		</ThemeProvider>
		<ThemeProvider brand="iris" mode="dark" host="chatgpt" motion="none" density="touch">
			<section class="canvas" aria-label="Receipt and recovery examples">
				<h2>Never guess the result</h2>
				<p class="subheading">
					A provider acceptance is not a verified write. Actions come from the application, not the
					presentational component.
				</p>
				<div class="specimen" data-example="receipt">
					<ResultReceipt
						{outcome}
						operationLabel="Fixture plan · exact revision 7"
						summary="Save an ordered three-song collection."
						verification={verifiedEvidence}
						compact={false}
					>
						{#snippet actions()}
							<Button onclick={() => (outcome = 'accepted')}>Simulate accepted</Button>
							<Button
								onclick={() => {
									outcome = 'verified';
									verifiedEvidence = null;
								}}>Unverified claim</Button
							>
							<Button
								onclick={() => {
									outcome = 'verified';
									verifiedEvidence =
										'Fixture readback confirms three exact recording references in order.';
								}}>Simulate readback</Button
							>
						{/snippet}
					</ResultReceipt>
				</div>
				<div class="specimen" data-example="empty-state">
					<EmptyState
						kind={permission ? 'permission' : 'unavailable'}
						title={permission ? 'Permission required' : 'Lyrics unavailable'}
						description={permission
							? 'This host has not granted access. Do not reuse credentials from another backend.'
							: 'No permitted lyric source is connected for this recording. Playback metadata alone does not provide text.'}
					>
						{#snippet actions()}
							<Button variant="secondary" onclick={() => (permission = !permission)}
								>Switch missing state</Button
							>
						{/snippet}
					</EmptyState>
				</div>
				<Button variant="quiet" onclick={reset}>Reset fictional states</Button>
			</section>
		</ThemeProvider>
	</div>
</main>

<style>
	main {
		max-inline-size: 85rem;
		padding: clamp(1rem, 3.5vw, 3rem);
		margin-inline: auto;
		font-family: system-ui;
		color: #292620;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		margin-block-end: 2rem;
		font-size: 0.9rem;
	}
	nav a {
		color: inherit;
		text-underline-offset: 0.2em;
	}
	.overline {
		font-size: 0.7rem;
		letter-spacing: 0.12em;
		font-weight: 700;
		color: #625d5a;
	}
	h1 {
		font-size: clamp(1.8rem, 4vw, 2.6rem);
		line-height: 1.15;
		letter-spacing: -0.035em;
		margin: 0.6rem 0 0;
		overflow-wrap: anywhere;
	}
	.intro {
		color: #625d5a;
		max-inline-size: 70ch;
		line-height: 1.7;
		margin-block: 0.8rem 1.8rem;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		margin-block-end: 1.5rem;
	}
	.layout {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
	}
	.canvas {
		container-type: inline-size;
		min-inline-size: 0;
		background: var(--knead-surface-desk);
		color: var(--knead-text);
		border-radius: var(--knead-radius-page);
		padding: clamp(0.8rem, 3cqi, 1.5rem);
		min-block-size: 100%;
	}
	.canvas h2 {
		font-size: 1.2rem;
		letter-spacing: -0.025em;
		margin: 0 0 0.4rem;
	}
	.subheading {
		color: var(--knead-text-secondary);
		font-size: 0.84rem;
		line-height: 1.6;
		margin: 0 0 1rem;
	}
	.specimen {
		min-inline-size: 0;
		border-radius: var(--knead-radius-container);
		background: var(--knead-surface-resting);
		border: 1px solid var(--knead-border);
		padding: 1.1rem;
		margin-block-end: 1rem;
	}
	.detail {
		background: var(--knead-surface-muted);
		color: var(--knead-text-secondary);
		padding: 0.7rem;
		border-radius: var(--knead-radius-element);
		font-size: 0.8rem;
		line-height: 1.5;
	}
	@media (max-width: 420px) {
		.canvas {
			padding: 0.5rem;
		}
		.specimen {
			padding: 0.5rem;
		}
	}
	@media (max-width: 800px) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (forced-colors: active) {
		main {
			color: CanvasText;
		}
		.intro {
			color: CanvasText;
		}
		.specimen {
			border-color: CanvasText;
		}
	}
</style>
