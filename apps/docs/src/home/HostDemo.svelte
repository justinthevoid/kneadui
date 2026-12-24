<script lang="ts">
	// One card on each host's stand-in (@kneadui/host/stubs), so it takes the path it would there.
	import { SegmentedControl } from '@kneadui/core/segmented-control';
	import type { KneadHostStubName } from '@kneadui/host/stubs';
	import HostCard from './HostCard.svelte';

	const hosts: { value: KneadHostStubName; label: string }[] = [
		{ value: 'plain-web', label: 'Web' },
		{ value: 'chatgpt', label: 'ChatGPT' },
		{ value: 'claude-fullscreen', label: 'Claude' },
		{ value: 'telegram', label: 'Telegram' }
	];
	let name = $state<KneadHostStubName>('plain-web');
</script>

<div class="demo">
	<SegmentedControl
		label="Host"
		options={hosts}
		bind:value={() => name, (next) => (name = next as KneadHostStubName)}
	/>
	{#key name}<HostCard {name} />{/key}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	.demo {
		display: grid;
		justify-items: start;
		gap: 1.25rem;
	}
	.demo > :global(:last-child) {
		inline-size: 100%;
	}
</style>
