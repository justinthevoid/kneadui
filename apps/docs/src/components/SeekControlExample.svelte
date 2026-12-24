<script lang="ts">
	import { SeekControl } from '@kneadui/core';

	let position = $state(64);
	let requested = $state<number>();

	// Ask the player to move. The time changes when the player says it did.
	async function seek(seconds: number) {
		requested = seconds;
		await new Promise((done) => setTimeout(done, 700));
		position = seconds;
		requested = undefined;
	}
</script>

<SeekControl
	observedPosition={position}
	duration={248}
	resetKey="slow-harbour"
	requestedPosition={requested}
	busy={requested !== undefined}
	oncommit={seek}
/>
