// A synthetic review: invented walks, with pictures drawn by Landscape.svelte. No photos, no live
// data, no clock.
import type {
	ReviewFilter,
	ReviewGroup,
	ReviewPlace,
	ReviewShortcut
} from '@kneadui/core/templates';

export type Question = 'keep' | 'light' | 'horizon';
export type Answers = Readonly<Partial<Record<Question, string>>>;

export const questions: readonly {
	readonly id: Question;
	readonly label: string;
	readonly short: string;
	readonly options: { value: string; label: string }[];
}[] = [
	{
		id: 'keep',
		label: 'Keep this one?',
		short: 'Keep',
		options: [
			{ value: 'yes', label: 'Yes' },
			{ value: 'no', label: 'No' },
			{ value: 'unsure', label: 'Unsure' }
		]
	},
	{
		id: 'light',
		label: 'How good is the light?',
		short: 'Light',
		options: ['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }))
	},
	{
		id: 'horizon',
		label: 'Is the horizon level?',
		short: 'Horizon',
		options: [
			{ value: 'level', label: 'Level' },
			{ value: 'tilted', label: 'Tilted' }
		]
	}
];

export const places: readonly ReviewPlace[] = [
	{ id: 'inbox', label: 'Inbox' },
	{ id: 'library', label: 'Library' }
];

const walks = [
	{ id: 'harbor', title: 'Harbor loop', detail: '3 of 8 done, one hour ago', asks: true },
	{ id: 'ridge', title: 'Ridge at dawn', detail: '12 pictures, two hours ago', asks: true },
	{ id: 'orchard', title: 'Orchard path', detail: '24 pictures, yesterday', asks: true },
	{ id: 'quarry', title: 'Old quarry', detail: '3 pictures, yesterday', asks: false },
	{ id: 'dunes', title: 'North dunes', detail: '6 pictures, Friday', asks: true },
	{ id: 'lake', title: 'Upper lake', detail: '9 pictures, Thursday', asks: false },
	{ id: 'viaduct', title: 'Viaduct', detail: '4 pictures, Thursday', asks: true },
	{ id: 'meadow', title: 'Long meadow', detail: '16 pictures, Monday', asks: true }
];
const row = ({ id, title, detail, asks }: (typeof walks)[number]) => ({
	id,
	title,
	detail,
	note: asks ? 'Needs answers' : 'Just look'
});

export const filters: readonly ReviewFilter[] = [
	{ id: 'all', label: 'All', count: walks.length },
	{ id: 'asks', label: 'Needs answers', count: walks.filter((walk) => walk.asks).length },
	{ id: 'look', label: 'Just look', count: walks.filter((walk) => !walk.asks).length }
];

/** The app filters and groups; the template shows the result in this order. */
export function groupsFor(filter: string): ReviewGroup[] {
	const shown = walks.filter((walk) => filter === 'all' || walk.asks === (filter === 'asks'));
	return [
		{ id: 'started', title: 'Started', rows: shown.filter(({ id }) => id === 'harbor').map(row) },
		{ id: 'new', title: 'New', rows: shown.filter(({ id }) => id !== 'harbor').map(row) }
	].filter((group) => group.rows.length > 0);
}

export const library: ReviewGroup[] = [
	{
		id: 'finished',
		title: 'Finished',
		rows: [
			{ id: 'canal', title: 'Canal towpath', detail: '18 pictures, last week' },
			{ id: 'pines', title: 'Pine wood', detail: '7 pictures, last week' }
		]
	}
];

export const pictures = Array.from({ length: 8 }, (_, index) => ({
	id: `picture-${index + 1}`,
	label: `Picture ${index + 1}`
}));

export const startingAnswers: Readonly<Record<string, Answers>> = {
	'picture-1': { keep: 'yes', light: '4', horizon: 'level' },
	'picture-2': { keep: 'no', light: '2', horizon: 'tilted' },
	'picture-3': { keep: 'yes', light: '5', horizon: 'level' },
	'picture-4': { keep: 'yes', light: '4' }
};

export const shortcuts: readonly ReviewShortcut[] = [
	{ id: 'previous', key: '←', label: 'Previous picture' },
	{ id: 'next', key: '→', label: 'Next picture' },
	{ id: 'light', key: '1–5', label: 'Rate the light' },
	{ id: 'gallery', key: 'G', label: 'Open or close the gallery' },
	{ id: 'undo', key: 'Z', label: 'Undo the last answer' }
];
