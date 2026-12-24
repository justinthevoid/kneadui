<script lang="ts">
	// One synthetic widget's designed content at each size (DESIGN.md's Layout table).
	import { Widget, type WidgetSize } from '@kneadui/core/widget-board';
	import { earlier, events, hours, machines, projects } from './widget-board-home';

	// Four lines fit the smallest S only while none of them wraps, so its statuses are short.
	const brief = ['1 now', '1 call', '1 watch', 'Quiet'];

	let { id, size, note }: { id: string; size: WidgetSize; note?: string } = $props();
</script>

{#snippet lines(rows: readonly (readonly string[])[])}
	<span class="lines">
		{#each rows as row (row[0])}
			<span class="line"
				>{#each row as cell, index (index)}<span>{cell}</span>{/each}</span
			>
		{/each}
	</span>
{/snippet}

{#if id === 'weather'}
	<Widget {size}>
		{#snippet small()}<span class="number">52°</span><span class="meta">Rain from 1 PM</span
			>{/snippet}
		{#snippet medium()}
			<span class="number">52°</span><span>Cloudy, rain from 1 PM</span>
			<span class="meta">High 56°, low 43°</span>
		{/snippet}
		{#snippet large()}
			<span class="number xl">52°</span><span class="title">Cloudy, rain from 1 PM</span>
			<span class="meta">High 56°, low 43°</span>
			<span class="hours">
				{#each hours as [hour, degrees] (hour)}
					<span><span class="meta">{hour}</span><span>{degrees}</span></span>
				{/each}
			</span>
		{/snippet}
		{#snippet strip()}52°{/snippet}
	</Widget>
{:else if id === 'projects'}
	<Widget {size}>
		{#snippet small()}{@render lines(
				projects.map(([name], index) => [name, brief[index]])
			)}{/snippet}
		{#snippet medium()}
			<span class="wells">
				{#each projects as [name, value] (name)}
					<span class="well"
						><span class="meta">{name}</span><span class="value">{value}</span></span
					>
				{/each}
			</span>
		{/snippet}
		{#snippet large()}
			<span class="wells two">
				{#each projects as [name, value, status] (name)}
					<span class="well"
						><span class="meta">{name}</span><span class="value">{value}</span><span class="meta"
							>{status}</span
						></span
					>
				{/each}
			</span>
		{/snippet}
		{#snippet strip()}4 projects{/snippet}
	</Widget>
{:else if id === 'today'}
	<Widget {size}>
		{#snippet small()}{@render lines(events.slice(0, 1))}<span class="meta">3 more today</span
			>{/snippet}
		{#snippet medium()}{@render lines(events.slice(0, 3))}{/snippet}
		{#snippet large()}<span class="well">All day: Recycling day</span>{@render lines(
				events
			)}{/snippet}
		{#snippet strip()}4 events{/snippet}
	</Widget>
{:else if id === 'machines'}
	<Widget {size}>
		{#snippet small()}<span class="title">3 online</span><span class="meta">Laptop is asleep</span
			>{/snippet}
		{#snippet medium()}
			<span class="wells">
				{#each machines as [name, status] (name)}
					<span class="well"><span>{name}</span><span class="meta">{status}</span></span>
				{/each}
			</span>
		{/snippet}
		{#snippet large()}{@render lines(machines)}{/snippet}
		{#snippet strip()}3 online{/snippet}
	</Widget>
{:else}
	<Widget {size}>
		{#snippet small()}<span class="title">{earlier[0][1]}</span><span class="meta"
				>8:40, handled</span
			>{/snippet}
		{#snippet medium()}{@render lines(earlier)}{/snippet}
		{#snippet strip()}4{/snippet}
	</Widget>
{/if}
{#if note && size !== 'H'}<span class="meta">{note}</span>{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.meta {
		color: var(--knead-text-secondary, inherit);
		font-size: var(--knead-type-meta-size, 0.8rem);
	}
	.title {
		font-size: var(--knead-type-section-size, 1.2rem);
		font-weight: 600;
		line-height: 1.2;
	}
	.number {
		font-size: var(--knead-type-number-l-size, 2rem);
		font-weight: 600;
		line-height: 1.1;
	}
	.xl {
		font-size: var(--knead-type-number-xl-size, 4rem);
		font-weight: 300;
		line-height: 1;
	}
	.lines {
		display: grid;
		gap: 0.25rem;
	}
	.line {
		display: flex;
		gap: 0.75rem;
		min-inline-size: 0;
		font-size: var(--knead-type-meta-size, 0.8rem);
	}
	.line > :last-child:not(:first-child) {
		margin-inline-start: auto;
		color: var(--knead-text-secondary, inherit);
		text-align: end;
	}
	.hours {
		display: flex;
		justify-content: space-between;
		margin-block-start: auto;
		padding-block-start: 0.75rem;
		border-block-start: 1px solid var(--knead-border, GrayText);
	}
	.hours > span,
	.well {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		min-inline-size: 0;
	}
	.wells {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(auto-fit, minmax(4.5rem, 1fr));
		gap: 0.5rem;
		min-block-size: 0;
	}
	.two {
		grid-template-columns: 1fr 1fr;
	}
	.well {
		padding: 0.75rem 0.5rem;
		border-radius: var(--knead-radius-inner, 8px);
		background: var(--knead-surface-sunk, transparent);
	}
	.value {
		font-size: var(--knead-type-number-m-size, 1.5rem);
		font-weight: 600;
		line-height: 1.2;
	}
</style>
