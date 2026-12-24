<script lang="ts">
	import { PlayerQueue, type PlayerIntent, type PlayerQueueState } from '@kneadui/core';

	const track = (id: string, title: string, artist: string, durationSeconds: number) => ({
		id,
		trackId: `track-${id}`,
		title,
		artist,
		durationSeconds
	});
	let player = $state.raw<PlayerQueueState>({
		entries: [
			track('a', 'Slow harbour', 'The Night Ferries', 248),
			track('b', 'Paper boats', 'Low Tide', 201),
			track('c', 'Lamp by lamp', 'June Alder', 186)
		],
		currentEntryId: 'a',
		playback: 'paused',
		positionSeconds: 42,
		pending: null,
		error: null
	});

	// Stands in for a real player: it answers each request at once.
	function handle(intent: PlayerIntent) {
		const at = player.entries.findIndex((entry) => entry.id === player.currentEntryId);
		const go = (index: number) => {
			const entry = player.entries[index];
			if (entry) player = { ...player, currentEntryId: entry.id, positionSeconds: 0 };
		};
		if (intent.type === 'play') player = { ...player, playback: 'playing' };
		if (intent.type === 'pause') player = { ...player, playback: 'paused' };
		if (intent.type === 'next') go(at + 1);
		if (intent.type === 'previous') go(at - 1);
		if (intent.type === 'select') go(player.entries.findIndex(({ id }) => id === intent.entryId));
		if (intent.type === 'seek') player = { ...player, positionSeconds: intent.positionSeconds };
	}
</script>

<PlayerQueue state={player} onintent={handle} />
