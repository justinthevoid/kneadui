<script lang="ts">
	import { Slider } from '@kneadui/core/slider';
	let commits = $state(0);
	let cancelled = $state(0);
</script>

<section aria-label="Shadow range region" tabindex="-1">
	<Slider
		label="Shadow reveal"
		value={40}
		oncommit={() => commits++}
		oncancel={() => cancelled++}
	/>
</section>
<button type="button">Shadow sibling control</button>
<p data-testid="shadow-commits">Commits {commits}</p>
<p data-testid="shadow-cancels">Cancels {cancelled}</p>
