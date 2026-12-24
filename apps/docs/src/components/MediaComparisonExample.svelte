<script lang="ts">
	import { MediaComparison } from '@kneadui/core/media-comparison';
</script>

{#snippet scene(sky: string, name: string)}
	<svg viewBox="0 0 160 90" role="img" aria-label={name}>
		<rect width="160" height="90" fill={sky} />
		<rect y="58" width="160" height="32" fill="#2f4858" />
		<circle cx="112" cy="40" r="14" fill="#f2b880" />
	</svg>
{/snippet}
{#snippet before()}{@render scene('#9fb8c4', 'The scene with a grey sky')}{/snippet}
{#snippet after()}{@render scene('#e3c9b0', 'The scene with a warm sky')}{/snippet}

<!-- `aligned` is your promise that the two pictures line up. -->
<MediaComparison
	reference={before}
	candidate={after}
	label="Colour fix"
	referenceLabel="Before"
	candidateLabel="After"
	aligned
/>
