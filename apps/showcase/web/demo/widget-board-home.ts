// A synthetic home in the shape of EXPERIENCE.md's default board: invented projects, machines and
// events, no live data and no actions.
import type {
	WidgetBoardItem,
	WidgetBoardLayout,
	WidgetBoardLayouts
} from '@kneadui/core/widget-board';

export const homeWidgets: readonly WidgetBoardItem[] = [
	{ id: 'weather', label: 'Weather' },
	{ id: 'projects', label: 'Projects', level: 'pressing' },
	{ id: 'today', label: 'Today' },
	{ id: 'machines', label: 'Machines' },
	{ id: 'earlier', label: 'Earlier today', shrinkFirst: true }
];

export const homeDefaults: WidgetBoardLayouts = {
	wide: {
		version: 1,
		formFactor: 'wide',
		order: ['weather', 'projects', 'today', 'machines', 'earlier'],
		preferredSizes: { weather: 'L', projects: 'L', today: 'L', machines: 'M', earlier: 'M' },
		hidden: []
	},
	narrow: {
		version: 1,
		formFactor: 'narrow',
		order: ['weather', 'today', 'projects', 'machines', 'earlier'],
		preferredSizes: { weather: 'L', today: 'L', projects: 'L', machines: 'S', earlier: 'S' },
		hidden: []
	}
};

export const hours = [
	['Now', '52°'],
	['11', '53°'],
	['12', '54°'],
	['1', '53°'],
	['2', '52°'],
	['3', '51°']
] as const;

export const events = [
	['10:00', 'Dentist', 'in 18 min'],
	['1:30', 'Pick up prints', 'Frame shop'],
	['3:30', 'Call with Sam', '30 min'],
	['7:00', 'Dinner with Alex', '2 hours']
] as const;

export const projects = [
	['Harbor', '$1,284', '1 needs you now'],
	['Lantern', '$612', '1 your call'],
	['Orchard', '86', '1 worth watching'],
	['Studio', '23', 'All quiet']
] as const;

export const machines = [
	['Desktop', 'Online'],
	['Laptop', 'Asleep'],
	['Tablet', 'Online'],
	['Server', 'Online']
] as const;

export const earlier = [
	['8:40', 'Payout failed', 'Handled'],
	['7:12', 'Covers finished', 'Done'],
	['6:05', 'Domain renews soon', 'Snoozed']
] as const;

const extra = ['Notes', 'Music', 'Reading', 'Parcels', 'Garden'].map((label) => ({
	id: label.toLowerCase(),
	label
}));
const withExtra = (layout: WidgetBoardLayout): WidgetBoardLayout => ({
	...layout,
	order: [...layout.order, ...extra.map(({ id }) => id)],
	preferredSizes: {
		...layout.preferredSizes,
		...Object.fromEntries(extra.map(({ id }) => [id, 'S' as const]))
	}
});
/** Ten widgets: too many for the smallest board, even as header strips. */
export const crowded = {
	widgets: [...homeWidgets, ...extra] as readonly WidgetBoardItem[],
	defaults: { wide: withExtra(homeDefaults.wide), narrow: withExtra(homeDefaults.narrow) }
};
