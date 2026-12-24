<script lang="ts">
	interface Props {
		/** An application-approved image URL. The component does not fetch metadata or proxy images. */
		src?: string | null;
		/** Descriptive alternative text when the artwork is meaningful. */
		alt?: string;
		/** Default: decorative because the adjacent media title already names the item. */
		decorative?: boolean;
		fallbackLabel?: string;
		size?: 'sm' | 'md' | 'lg';
		shape?: 'rounded' | 'square';
		class?: string;
	}
	let {
		src = null,
		alt = '',
		decorative = true,
		fallbackLabel = 'Artwork unavailable',
		size = 'md',
		shape = 'rounded',
		class: className = ''
	}: Props = $props();

	// A failed request must not keep an old image visible after the identity changes.
	let failedSrc = $state<string | null>(null);
	let hasArtwork = $derived(typeof src === 'string' && src.trim().length > 0 && src !== failedSrc);
</script>

<div
	class={['artwork', className]}
	data-knead="media-artwork"
	data-size={size}
	data-shape={shape}
	data-has-artwork={hasArtwork}
	role={!hasArtwork && !decorative ? 'img' : undefined}
	aria-label={!hasArtwork && !decorative ? fallbackLabel : undefined}
>
	{#if hasArtwork}
		<img
			src={src ?? undefined}
			alt={decorative ? '' : alt || fallbackLabel}
			loading="lazy"
			decoding="async"
			onerror={() => (failedSrc = src)}
		/>
	{:else}
		<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
			<circle cx="32" cy="32" r="22" stroke="currentColor" stroke-width="2.2" />
			<circle cx="32" cy="32" r="11" stroke="currentColor" stroke-opacity=".6" stroke-width="1.5" />
			<circle cx="32" cy="32" r="3.5" fill="currentColor" />
			<path
				d="M16 27c2-7 8-12 16-12"
				stroke="currentColor"
				stroke-linecap="round"
				stroke-width="2.2"
			/>
		</svg>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.artwork {
			display: grid;
			place-items: center;
			inline-size: var(--knead-artwork-size, 5.25rem);
			aspect-ratio: 1;
			max-inline-size: 100%;
			min-inline-size: 0;
			flex: none;
			overflow: hidden;
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-md, 0.85rem);
			background: var(--knead-surface-muted, #eeebe4);
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
		}
		[data-size='sm'] {
			--knead-artwork-size: 3.25rem;
			border-radius: var(--knead-radius-sm, 0.5rem);
		}
		[data-size='lg'] {
			--knead-artwork-size: 8rem;
		}
		[data-shape='square'] {
			border-radius: var(--knead-radius-sm, 0.5rem);
		}
		img {
			inline-size: 100%;
			block-size: 100%;
			object-fit: cover;
		}
		svg {
			inline-size: 58%;
			block-size: 58%;
		}
		@media (forced-colors: active) {
			.artwork {
				border-color: CanvasText;
				background: Canvas;
				color: CanvasText;
			}
		}
	}
</style>
