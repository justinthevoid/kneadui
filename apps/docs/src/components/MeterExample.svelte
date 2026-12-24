<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Meter } from '@kneadui/core/meter';

	let pages = $state(12);
</script>

<Meter label="Ink left" value={18} low={25} high={80} optimum={100} valueText="18%" />
<Meter kind="progress" label="Pages printed" value={pages} max={24} valueText={`${pages} of 24`} />
<Button size="sm" disabled={pages === 24} onclick={() => (pages += 4)}>Print four more</Button>
