// The words the board's live region says in edit mode, from EXPERIENCE.md's Accessibility Floor.
// Plain functions, so node tests read them.
import { shownName, sizeNames, type BoardDirection } from './widget-board-edit.js';
import { visibleIds, type BoardSize } from './widget-board-plan.js';
import type { Outcome } from '../types.js';
import type { WidgetBoardLayout } from './widget-board-layout.js';

type Name = (id: string) => string;

const stays = (lead: string | undefined) => (lead ? ` ${lead} stays first.` : '');

/** "2 of 5". */
function placeOf(layout: WidgetBoardLayout, id: string): string {
	const visible = visibleIds(layout);
	return `${visible.indexOf(id) + 1} of ${visible.length}`;
}

export const editingWords = (lead: string | undefined) =>
	'Editing home. Drag a widget, or focus one and press Space to pick it up.' + stays(lead);

export const pickedUpWords = (layout: WidgetBoardLayout, id: string, name: Name) =>
	`${name(id)} picked up, ${placeOf(layout, id)}. Arrow keys move it, Space drops it, Escape cancels.`;

export function movedWords(
	layout: WidgetBoardLayout,
	id: string,
	name: Name,
	how: BoardDirection | 'earlier' | 'later'
): string {
	const visible = visibleIds(layout);
	const at = visible.indexOf(id);
	const beside = [
		at > 0 && `, after ${name(visible[at - 1])}`,
		at < visible.length - 1 && `, before ${name(visible[at + 1])}`
	];
	return `${name(id)} moved ${how}. Now ${placeOf(layout, id)}${beside.filter(Boolean).join('')}.`;
}

/** `lead` is the pinned region's name, when that is what is in the way. */
export const edgeWords = (name: string, direction: BoardDirection, lead: string | undefined) =>
	`${name} can't go further ${direction}.${stays(lead)}`;

export const droppedWords = (layout: WidgetBoardLayout, id: string, name: Name) =>
	`${name(id)} dropped. Now ${placeOf(layout, id)}.`;

export const resizedWords = (name: string, size: BoardSize, shrunk: boolean) =>
	`${name} is now ${shownName(size)}${shrunk ? ', shrunk to fit' : ''}.`;

const list = (names: readonly string[]) =>
	names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * Which other widgets gave up room between two fits, or nothing. A widget made smaller asked for no
 * room: what shrank then did so because the board packed again.
 */
export function shrankWords(
	before: ReadonlyMap<string, BoardSize>,
	after: ReadonlyMap<string, BoardSize>,
	except: string,
	name: Name
): string {
	const order: readonly BoardSize[] = ['H', 'S', 'M', 'L'];
	const smaller = (now: BoardSize | undefined, was: BoardSize | undefined) =>
		!!now && !!was && order.indexOf(now) < order.indexOf(was);
	const made = !smaller(after.get(except), before.get(except));
	const shrunk = [...after].filter(([id, size]) => id !== except && smaller(size, before.get(id)));
	if (!shrunk.length) return '';
	const sizes = new Set(shrunk.map(([, size]) => size));
	const [size] = sizes;
	const to = sizes.size > 1 ? '' : size === 'H' ? ' to a header strip' : ` to ${sizeNames[size]}`;
	return ` ${list(shrunk.map(([id]) => name(id)))} shrank${to} ${made ? 'to make room' : 'to fit'}.`;
}

export const alreadyWords = (name: string, size: BoardSize) =>
	`${name} is already ${shownName(size)}.`;
export const cancelledWords = (name: string) => `Move cancelled. ${name} is back.`;
/** A new layout or another form of the board ended the move, so "is back" may not be true. */
export const overtakenWords = 'Move cancelled. The layout changed.';
export const hiddenWords = (name: string) => `${name} hidden. Add it back with Add widget.`;
export const addedWords = (name: string) => `${name} added at the end.`;
export const resetWords = 'Home reset to the default layout.';
export const undoneWords = 'Reset undone.';
/** Heads the toast of a change the app couldn't save. */
export const notSavedTitle = 'Layout not saved';
/** Where the app says the last change is, or nothing when it hasn't said. */
export function savedWords(outcome: Outcome | undefined): string {
	if (!outcome) return '';
	if (outcome.status === 'failed') return `${notSavedTitle}. Failed: ${outcome.reason}`;
	const words = outcome.status === 'pending' ? 'Layout not saved yet.' : 'Layout saved.';
	return outcome.message ? `${words} ${outcome.message}` : words;
}
/** What happened on screen, then what the app says of it. */
export const withSaved = (words: string, outcome: Outcome | undefined) =>
	[words, savedWords(outcome)].filter(Boolean).join(' ');
export const doneWords = 'Done editing.';
