// Fictional data for the gallery's states: nothing here is fetched or real. Images are data: URIs,
// as the widget's CSP allows no other source.
import type { ContextSource, PlayerQueueState, QueueEntry, TaskStep } from '@kneadui/core';

const svg = (body: string) =>
	`data:image/svg+xml,${encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`
	)}`;

/** Cover art: a dusk gradient over a low hill. */
export const artwork = svg(
	'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e5ad76"/><stop offset="1" stop-color="#7a7183"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><path d="M0 48c16-10 40-10 64 0v16H0z" fill="#355d66"/>'
);

/** A week's history, oldest first. */
export const week = [12, 14, 13, 17, 16, 19, 22] as const;

const entries: readonly QueueEntry[] = [
	{
		id: 'entry-dusk',
		trackId: 'track-dusk',
		title: 'As the city slows',
		artist: 'June & the Satellites',
		album: 'Small hours',
		durationSeconds: 248,
		artwork: { from: '#e5ad76', to: '#7a7183', accent: '#f5d4a8' }
	},
	{
		id: 'entry-window',
		trackId: 'track-window',
		title: 'Open window',
		artist: 'Soft Current',
		album: 'A room of our own',
		durationSeconds: 216,
		artwork: { from: '#89aaa0', to: '#355d66', accent: '#e7d9b6' }
	},
	{
		id: 'entry-orbit',
		trackId: 'track-orbit',
		title: 'In a quiet orbit',
		artist: 'Mira Sol',
		album: 'Between places',
		durationSeconds: 192,
		artwork: { from: '#b0afd1', to: '#635986', accent: '#f2c4ae' }
	}
];

/** A small queue, playing its first track a minute in. */
export const playing: PlayerQueueState = {
	entries,
	currentEntryId: 'entry-dusk',
	selectedEntryId: null,
	playback: 'playing',
	positionSeconds: 64,
	pending: null,
	error: null
};

export const paused: PlayerQueueState = { ...playing, playback: 'paused' };

export const pendingNext: PlayerQueueState = {
	...playing,
	pending: { id: 'pending-next', intent: { type: 'next' }, label: 'Skipping to the next track' }
};

export const failed: PlayerQueueState = {
	...paused,
	error: {
		id: 'error-next',
		message: 'The player didn’t answer.',
		retryable: true,
		retryLabel: 'Try again',
		outcome: 'uncertain'
	}
};

export const sources: ContextSource[] = [
	{ id: 'brief', title: 'Collection brief', detail: 'Notes, 2 pages' },
	{ id: 'prints', title: 'Print list', detail: '12 prints' },
	{ id: 'voice', title: 'House voice', detail: 'Style guide' }
];

const steps = (current: number): TaskStep[] =>
	['Brief', 'Draft', 'Review'].map((label, index) => ({
		id: label.toLowerCase(),
		label,
		state: index < current ? 'done' : index === current ? 'current' : 'upcoming'
	}));

export const firstStep = steps(0);
export const midway = steps(1);
export const lastStep = steps(2);

export const brief = 'A short introduction for a fictional print collection, warm and concrete.';
