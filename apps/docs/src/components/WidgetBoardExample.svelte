<script lang="ts">
	import { Widget, WidgetBoard, type WidgetBoardLayout } from '@kneadui/core/widget-board';

	const widgets = [
		{ id: 'today', label: 'Today' },
		{ id: 'sales', label: 'Sales' },
		{ id: 'parcels', label: 'Parcels', shrinkFirst: true }
	];
	const words: Record<string, { small: string; medium: string }> = {
		today: { small: '3 things', medium: 'Call the printer at 10:00, then two more' },
		sales: { small: '$1,896', medium: '$1,896 this week, most of it from the web shop' },
		parcels: { small: '2 due', medium: 'Paper is out for delivery. Ink comes Thursday.' }
	};
	const start = {
		version: 1,
		order: ['today', 'sales', 'parcels'],
		preferredSizes: { today: 'M', sales: 'S', parcels: 'S' },
		hidden: []
	} as const;
	const defaults = {
		wide: { ...start, formFactor: 'wide' },
		narrow: { ...start, formFactor: 'narrow' }
	} as const;

	// Read the saved layouts here, and save each new one in `onlayout`.
	let layouts = $state.raw<{ wide?: WidgetBoardLayout; narrow?: WidgetBoardLayout }>({});
	let changed = $state<string>();
	let opened = $state('nothing yet');
</script>

<WidgetBoard
	label="Press room"
	{widgets}
	{defaults}
	{layouts}
	{changed}
	height={420}
	onopen={(intent) => (opened = intent.kind === 'widget' ? intent.id : intent.ids.join(', '))}
	onlayout={({ id, layout }) => {
		layouts = { ...layouts, [layout.formFactor]: layout };
		changed = id;
	}}
>
	{#snippet widget(item, size)}
		<Widget {size}>
			{#snippet small()}{words[item.id].small}{/snippet}
			{#snippet medium()}{words[item.id].medium}{/snippet}
		</Widget>
	{/snippet}
</WidgetBoard>
<p>Asked to open: {opened}</p>
