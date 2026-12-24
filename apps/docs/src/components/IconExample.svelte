<script lang="ts">
	import Bell from '@jis3r/icons/icons/bell';
	import { Button } from '@kneadui/core/button';
	import { Icon } from '@kneadui/core/icon';
	import Pin from '@lucide/svelte/icons/pin';

	let alerts = $state(false);
</script>

<!-- Tab to the button, or point at it, and the bell rings once. -->
<Button aria-pressed={alerts} onclick={() => (alerts = !alerts)}>
	<Icon icon={Bell} animated />Alerts
</Button>
<Icon icon={Pin} label="Pinned" />
