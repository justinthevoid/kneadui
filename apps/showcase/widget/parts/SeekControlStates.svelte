<script lang="ts">
	import { SeekControl } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	let position = $state(64);
</script>

{#if preview}
	<SeekControl observedPosition={64} duration={248} resetKey="preview" />
{:else}
	<State name="default" wide>
		<SeekControl
			observedPosition={position}
			duration={248}
			resetKey="default"
			oncommit={(value) => (position = value)}
		/>
	</State>
	<State name="busy" wide>
		<SeekControl observedPosition={120} duration={248} resetKey="busy" busy />
	</State>
	<State name="unavailable" wide>
		<SeekControl
			observedPosition={null}
			duration={null}
			resetKey="unavailable"
			explanation="The player hasn't said where it is."
		/>
	</State>
	<State name="disabled" wide>
		<SeekControl observedPosition={30} duration={248} resetKey="disabled" disabled />
	</State>
{/if}
