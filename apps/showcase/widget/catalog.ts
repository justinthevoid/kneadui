// The gallery's catalog: every part @kneadui/core exports (ThemeProvider aside), in the order the
// board shows them, with the states its panel shows. tests/catalog.test.ts fails when this and
// core's exports differ, and the gallery's browser test when a part's panel shows other states.

/** The board's groups, in order. */
export const partGroups = [
	'Actions and overlays',
	'Choosing and input',
	'Status and feedback',
	'Content and data',
	'Media',
	'Agent tasks'
] as const;

export type PartGroup = (typeof partGroups)[number];

export interface CatalogPart {
	/** Stable id, kebab-case: used in markup and to find the part's states component. */
	readonly id: string;
	/** The component's name as core exports it. */
	readonly name: string;
	readonly group: PartGroup;
	/** One line: what the part is for. */
	readonly summary: string;
	/** The states its panel shows, in order; each is a `figure[data-state]`. */
	readonly states: readonly string[];
}

const parts: readonly CatalogPart[] = [
	{
		id: 'button',
		name: 'Button',
		group: 'Actions and overlays',
		summary: 'Starts a named action, with quiet, danger and icon-only options.',
		states: [
			'primary',
			'secondary',
			'ghost',
			'small',
			'large',
			'disabled',
			'busy',
			'quiet',
			'danger',
			'icon only',
			'icon with hint'
		]
	},
	{
		id: 'toolbar',
		name: 'Toolbar',
		group: 'Actions and overlays',
		summary: 'Groups named actions and wraps them as space narrows.',
		states: ['inspection actions', 'mask tools']
	},
	{
		id: 'popover',
		name: 'Popover',
		group: 'Actions and overlays',
		summary: 'A short note or a few controls beside the button that opened it.',
		states: ['secondary trigger', 'primary trigger', 'small trigger', 'icon only']
	},
	{
		id: 'tooltip',
		name: 'Tooltip',
		group: 'Actions and overlays',
		summary: 'An accessible hint for an action on hover or focus.',
		states: ['icon action', 'text action', 'toggle', 'disabled hint', 'hidden disabled hint']
	},
	{
		id: 'menu',
		name: 'Menu',
		group: 'Actions and overlays',
		summary: 'A list of actions behind a button, chosen by pointer or keyboard.',
		states: ['actions', 'item disabled', 'small trigger']
	},
	{
		id: 'dialog',
		name: 'Dialog',
		group: 'Actions and overlays',
		summary: 'A decision panel with inline fallback and caller-owned confirmation.',
		states: ['medium', 'small', 'with actions', 'page from its opener', 'confirm outcome']
	},
	{
		id: 'drawer',
		name: 'Drawer',
		group: 'Actions and overlays',
		summary: 'A panel that slides in from an edge, and drags back to it to close.',
		states: ['bottom', 'right', 'left']
	},
	{
		id: 'bottom-sheet',
		name: 'BottomSheet',
		group: 'Actions and overlays',
		summary: 'A modal panel docked to the bottom edge.',
		states: ['dismissible', 'with actions']
	},
	{
		id: 'disclosure',
		name: 'Disclosure',
		group: 'Actions and overlays',
		summary: 'Shows or hides a section under its label.',
		states: ['closed', 'open']
	},
	{
		id: 'segmented-control',
		name: 'SegmentedControl',
		group: 'Choosing and input',
		summary: 'Picks one of a few options in a row.',
		states: ['medium', 'small', 'option disabled', 'disabled']
	},
	{
		id: 'radio-group',
		name: 'RadioGroup',
		group: 'Choosing and input',
		summary: 'Selects one labelled choice, including numbered review options.',
		states: ['vertical', 'numbered', 'boxes', 'stacked scale', 'disabled']
	},
	{
		id: 'tabs',
		name: 'Tabs',
		group: 'Choosing and input',
		summary: 'Switches between panels, one shown at a time.',
		states: ['pill', 'line', 'tab disabled']
	},
	{
		id: 'chip',
		name: 'Chip',
		group: 'Choosing and input',
		summary: 'A compact label, filter toggle or removable choice.',
		states: ['static', 'toggle', 'selected', 'without check', 'removable', 'small', 'disabled']
	},
	{
		id: 'text-field',
		name: 'TextField',
		group: 'Choosing and input',
		summary: 'A labelled text input, with a search variant.',
		states: ['text', 'with description', 'search', 'error', 'own label', 'disabled']
	},
	{
		id: 'text-area',
		name: 'TextArea',
		group: 'Choosing and input',
		summary: 'A multiline field that grows to a limit.',
		states: ['growing', 'error', 'read-only JSON', 'disabled']
	},
	{
		id: 'number-input',
		name: 'NumberInput',
		group: 'Choosing and input',
		summary: 'A native numeric field with draft and commit intents.',
		states: ['step', 'decimal', 'invalid', 'read-only', 'disabled']
	},
	{
		id: 'file-input',
		name: 'FileInput',
		group: 'Choosing and input',
		summary: 'Choose local files without implying an upload.',
		states: ['empty', 'multiple', 'error', 'read-only', 'disabled', 'app button']
	},
	{
		id: 'select',
		name: 'Select',
		group: 'Choosing and input',
		summary: 'Choose an exact option; the owner confirms it.',
		states: ['confirmed', 'pending', 'failed', 'disabled']
	},
	{
		id: 'switch',
		name: 'Switch',
		group: 'Choosing and input',
		summary: 'Request a setting without predicting its result.',
		states: ['confirmed', 'pending', 'failed', 'unknown', 'disabled']
	},
	{
		id: 'checkbox',
		name: 'Checkbox',
		group: 'Choosing and input',
		summary: 'A labelled controlled checkbox with mixed state.',
		states: ['confirmed', 'mixed', 'pending', 'failed', 'disabled', 'inline', 'inline pending']
	},
	{
		id: 'slider',
		name: 'Slider',
		group: 'Choosing and input',
		summary: 'Picks a number in a range by dragging or with the keys.',
		states: ['default', 'busy', 'disabled']
	},
	{
		id: 'status-badge',
		name: 'StatusBadge',
		group: 'Status and feedback',
		summary: 'A short label for where something stands.',
		states: [
			'neutral',
			'working',
			'success',
			'warning',
			'error',
			'saved',
			'pending',
			'offline',
			'reported error',
			'live'
		]
	},
	{
		id: 'live-activity',
		name: 'LiveActivity',
		group: 'Status and feedback',
		summary: 'Truthful progress and outcomes for adapter-owned operations.',
		states: ['running', 'awaiting confirmation', 'multiple', 'failed', 'confirmed']
	},
	{
		id: 'toast',
		name: 'Toast',
		group: 'Status and feedback',
		summary: 'Adapter-owned notifications with optional actions and explicit outcomes.',
		states: ['pending', 'confirmed', 'failed']
	},
	{
		id: 'action-notice',
		name: 'ActionNotice',
		group: 'Status and feedback',
		summary: 'A notice about an action, with what to do next.',
		states: ['neutral', 'warning', 'error', 'with actions']
	},
	{
		id: 'meter',
		name: 'Meter',
		group: 'Status and feedback',
		summary: 'A measurement in a known range, or a task’s progress.',
		states: ['meter', 'high', 'progress', 'indeterminate', 'small']
	},
	{
		id: 'skeleton',
		name: 'Skeleton',
		group: 'Status and feedback',
		summary: 'A placeholder while content loads.',
		states: ['line', 'block', 'circle']
	},
	{
		id: 'empty-state',
		name: 'EmptyState',
		group: 'Status and feedback',
		summary: 'Says why there is nothing to show, and what can be done.',
		states: ['empty', 'unavailable', 'permission', 'error']
	},
	{
		id: 'result-receipt',
		name: 'ResultReceipt',
		group: 'Status and feedback',
		summary: 'What became of an operation, as far as it is known.',
		states: [
			'pending',
			'accepted',
			'verified',
			'unknown',
			'needs review',
			'rejected',
			'held',
			'failed',
			'cancelled'
		]
	},
	{
		id: 'card',
		name: 'Card',
		group: 'Content and data',
		summary: 'Groups one thing’s content with its actions.',
		states: ['plain', 'tone', 'tinted', 'flat', 'floating']
	},
	{
		id: 'widget-board',
		name: 'WidgetBoard',
		group: 'Content and data',
		summary: 'A home of widgets that shrink to fit the host without scrolling.',
		states: ['ChatGPT sidebar', 'short container', 'phone', 'edit mode', 'loading']
	},
	{
		id: 'table',
		name: 'Table',
		group: 'Content and data',
		summary: 'A semantic table with caller-owned sort, loading and empty states.',
		states: ['sortable', 'loading', 'empty']
	},
	{
		id: 'scroll-area',
		name: 'ScrollArea',
		group: 'Content and data',
		summary: 'A bounded scroll region for detail panels and cards.',
		states: ['vertical', 'horizontal']
	},
	{
		id: 'metadata-list',
		name: 'MetadataList',
		group: 'Content and data',
		summary: 'Displays named facts, values and units in reading order.',
		states: ['facts', 'copy intent']
	},
	{
		id: 'code-block',
		name: 'CodeBlock',
		group: 'Content and data',
		summary: 'Shows literal text with keyboard scrolling and selection.',
		states: ['literal text', 'copy intent']
	},
	{
		id: 'number',
		name: 'Number',
		group: 'Content and data',
		summary: 'A confirmed value, with still pending and failed outcomes.',
		states: ['confirmed', 'pending', 'failed', 'unknown']
	},
	{
		id: 'trend-card',
		name: 'TrendCard',
		group: 'Content and data',
		summary: 'One number, how it moved, and its recent history.',
		states: ['row', 'tile', 'stale', 'empty', 'confirmed', 'pending', 'failed']
	},
	{
		id: 'sparkline',
		name: 'Sparkline',
		group: 'Content and data',
		summary: 'The shape of a short history, with no axes.',
		states: ['solid', 'dashed']
	},
	{
		id: 'icon',
		name: 'Icon',
		group: 'Content and data',
		summary: 'Lucide icons, still or animated with Moving Icons; silent unless labelled.',
		states: ['still', 'animated', 'labelled', 'in-a-button']
	},
	{
		id: 'weather-icon',
		name: 'WeatherIcon',
		group: 'Content and data',
		summary: 'Meteocons weather that plays three cycles, then rests; still under reduced motion.',
		states: ['playing', 'labelled', 'in-a-button']
	},
	{
		id: 'media-artwork',
		name: 'MediaArtwork',
		group: 'Media',
		summary: 'Cover art, with a fallback when there is none.',
		states: ['image', 'fallback', 'small', 'square']
	},
	{
		id: 'media-frame',
		name: 'MediaFrame',
		group: 'Media',
		summary: 'Contains media within a neutral aspect-ratio frame.',
		states: ['landscape', 'portrait', 'unavailable']
	},
	{
		id: 'media-comparison',
		name: 'MediaComparison',
		group: 'Media',
		summary: 'Neutral frames and an optional aligned reveal.',
		states: ['unaligned', 'aligned reveal', 'unavailable']
	},
	{
		id: 'media-identity',
		name: 'MediaIdentity',
		group: 'Media',
		summary: 'A track or item: its artwork, title and who made it.',
		states: ['default', 'current', 'selected', 'pending', 'no artwork']
	},
	{
		id: 'seek-control',
		name: 'SeekControl',
		group: 'Media',
		summary: 'Where playback is, and a way to move it.',
		states: ['default', 'busy', 'unavailable', 'disabled']
	},
	{
		id: 'player-queue',
		name: 'PlayerQueue',
		group: 'Media',
		summary: 'A player with its transport and its queue.',
		states: ['playing', 'paused', 'pending', 'error']
	},
	{
		id: 'task-panel',
		name: 'TaskPanel',
		group: 'Agent tasks',
		summary: 'Frames one agent task: its title, status and actions.',
		states: ['default', 'with status and actions']
	},
	{
		id: 'task-steps',
		name: 'TaskSteps',
		group: 'Agent tasks',
		summary: 'Where a task is among its steps.',
		states: ['first step', 'midway', 'last step', 'held', 'failed', 'cancelled']
	},
	{
		id: 'task-composer',
		name: 'TaskComposer',
		group: 'Agent tasks',
		summary: 'Writes the brief for a task before it is sent.',
		states: ['empty', 'with brief', 'busy', 'read only']
	},
	{
		id: 'context-sources',
		name: 'ContextSources',
		group: 'Agent tasks',
		summary: 'Chooses what a task may read.',
		states: ['none selected', 'some selected', 'disabled', 'empty']
	}
];

/** Every part, grouped in the groups' order. */
export const catalog: readonly CatalogPart[] = Object.freeze(
	partGroups.flatMap((group) => parts.filter((part) => part.group === group))
);

/** The part with this id, if there is one. */
export const partById = (id: string) => catalog.find((part) => part.id === id);
