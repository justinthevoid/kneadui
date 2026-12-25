<script module lang="ts">
	export type StatusTone = 'neutral' | 'working' | 'success' | 'warning' | 'error';
	export type StatusState = 'saved' | 'pending' | 'offline' | 'error' | 'live';
	export interface StatusBadgeProps {
		label: string;
		tone?: StatusTone;
		/** Explicit caller-reported state, not a result inferred by the badge. */
		state?: StatusState | null;
		/** Leaves the spoken state out, because the label already says it in its own words. */
		hideState?: boolean;
		class?: string;
	}
	const stateTone: Record<StatusState, StatusTone> = {
		saved: 'success',
		pending: 'working',
		offline: 'neutral',
		error: 'error',
		live: 'success'
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	let {
		label,
		tone = 'neutral',
		state: report,
		hideState = false,
		class: className
	}: StatusBadgeProps = $props();
	const displayTone = $derived(report ? stateTone[report] : tone);
	// Explicit null means no report yet, with a live region ready for a future report.
	// An omitted/undefined report retains the plain tone-only badge.
	const reportsState = $derived(report !== undefined);
	// Explicit initial report (including null) keeps the SSR/legacy contract.
	// If reporting starts later, mount an empty region before its first message.
	let announcementReady = $state(untrack(() => report !== undefined));
	function prepareAnnouncement(element: HTMLElement) {
		const view = element.ownerDocument.defaultView;
		let frame: number | undefined;
		if (!untrack(() => announcementReady) && view) {
			frame = view.requestAnimationFrame(() => {
				frame = view.requestAnimationFrame(() => {
					announcementReady = true;
				});
			});
		}
		return () => {
			if (frame !== undefined) view?.cancelAnimationFrame(frame);
			announcementReady = false;
		};
	}
	const showAnnouncement = $derived(Boolean(report && announcementReady));
	// "Offline · on this device" states its condition; "Error log" only contains the word.
	const labelStates = $derived(
		label
			.toLowerCase()
			.split(/[·•—–|:;,.()]|\s-\s/)
			.some((part) => part.trim() === report)
	);
	const suffix = $derived(
		report && !hideState && !labelStates ? ' — ' + report[0].toUpperCase() + report.slice(1) : ''
	);
</script>

<span class={['badge', className]} data-knead="status" data-tone={displayTone} data-state={report}>
	<span aria-hidden="true" class="dot"></span>
	{#if !showAnnouncement}{label}{#if suffix}<span class="visually-hidden">{suffix}</span>{/if}{/if}
	{#if reportsState}
		<span
			class:visually-hidden={!showAnnouncement}
			{@attach prepareAnnouncement}
			data-part="announcement"
			role="status"
			aria-atomic="true"
		>
			{#if showAnnouncement}<span>{label}</span>{#if suffix}<span class="visually-hidden"
						>{suffix}</span
					>{/if}{/if}
		</span>
	{/if}
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.badge {
			display: inline-flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			max-inline-size: 100%;
			font: inherit;
			font-size: var(--knead-type-label-size, 0.8rem);
			font-weight: var(--knead-type-label-weight, 650);
			line-height: 1.5;
			color: var(--knead-text, #292825);
			overflow-wrap: anywhere;
		}
		.dot {
			box-sizing: border-box;
			inline-size: 0.5rem;
			block-size: 0.5rem;
			flex: none;
			border-radius: 50%;
			background: currentColor;
		}
		[data-tone='working'] .dot {
			background: var(--knead-accent, #745845);
			outline: 2px solid currentColor;
			outline-offset: 2px;
		}
		[data-tone='success'] .dot {
			border-radius: 1px;
		}
		[data-tone='warning'] .dot {
			transform: rotate(45deg);
			border-radius: 1px;
		}
		[data-tone='error'] .dot {
			color: var(--knead-tone-danger-text, #913d32);
		}
		[data-state='saved'] .dot,
		[data-state='live'] .dot {
			background: var(--knead-tone-success-edge, currentColor);
		}
		[data-state='live'] .dot {
			border-radius: 50%;
		}
		[data-state='offline'] .dot {
			background: transparent;
			border: 1px solid currentColor;
		}
		[data-state='error'] .dot {
			border-radius: 0;
			transform: rotate(45deg);
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		@media (forced-colors: active) {
			[data-state='saved'] .dot,
			[data-state='live'] .dot {
				background: CanvasText;
			}
		}
	}
</style>
