<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { StatusBadge, type StatusState } from '@kneadui/core/status-badge';

	const reports: { state: StatusState; label: string }[] = [
		{ state: 'pending', label: 'Saving review' },
		{ state: 'saved', label: 'Review saved' },
		{ state: 'offline', label: 'Offline' },
		{ state: 'error', label: 'Upload failed' }
	];
	let at = $state(0);
	const report = $derived(reports[at % reports.length]);
</script>

<StatusBadge label={report.label} state={report.state} />
<StatusBadge label="Needs a look" tone="warning" />
<Button size="sm" onclick={() => at++}>Next report</Button>
