<script lang="ts">
	import { MediaFrame } from '@kneadui/core/media-frame';
	import { SegmentedControl } from '@kneadui/core/segmented-control';

	const shapes = [
		{ value: 'wide', label: 'Wide' },
		{ value: 'square', label: 'Square' }
	];
	let shape = $state('wide');
</script>

<SegmentedControl label="Frame" options={shapes} bind:value={shape} />
<MediaFrame ratio={shape === 'wide' ? 16 / 9 : 1}>
	<svg viewBox="0 0 160 90" role="img" aria-label="A sun over the sea">
		<rect width="160" height="90" fill="#9fb8c4" />
		<rect y="58" width="160" height="32" fill="#2f4858" />
		<circle cx="112" cy="40" r="14" fill="#f2b880" />
	</svg>
</MediaFrame>
