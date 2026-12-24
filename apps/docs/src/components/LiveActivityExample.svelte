<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { LiveActivity, type ActivityRecord } from '@kneadui/core/live-activity';

	let done = $state(10);
	let failed = $state(false);

	// 40 of 40 still waits: only the app's `confirmed` would show the check.
	const record = $derived<ActivityRecord>({
		id: 'catalogue',
		who: 'Press 2',
		what: 'Printing the catalogue',
		startedAt: 1,
		outcome: failed ? { status: 'failed', reason: 'The tray is empty.' } : { status: 'pending' },
		progress: { done, total: 40 },
		estimate: done < 40 ? 'About two minutes left' : undefined
	});
</script>

<LiveActivity records={[record]} inline />
<Button size="sm" onclick={() => (done < 40 ? (done += 10) : (failed = true))}>
	Next report from the press
</Button>
