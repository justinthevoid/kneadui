// The parts the showcase can show as a card (R3), and how a name someone asked for maps to one.
// Pure, with no Node imports: the server's show_part tool and the part frame both read it, so the
// tool's answer and what the card shows never disagree.

/** The parts the part card shows, in the order the list names them. */
export const partNames = ['button', 'card', 'popover'] as const;

export type PartName = (typeof partNames)[number];

/** Each part's name as a title. */
export const partTitles: Readonly<Record<PartName, string>> = {
	button: 'Button',
	card: 'Card',
	popover: 'Popover'
};

const isPartName = (name: string): name is PartName =>
	(partNames as readonly string[]).includes(name);

/**
 * The part a name asks for, read loosely: trimmed, any case, a leading "the " and "knead " and a
 * trailing " component" or " part" and plural "s" dropped. `undefined` when Knead has no such part.
 */
export function findPart(asked: string): PartName | undefined {
	const name = asked
		.trim()
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.replace(/^the /, '')
		.replace(/^knead('s)? /, '')
		.replace(/ (component|part)s?$/, '')
		.replace(/s$/, '');
	return isPartName(name) ? name : undefined;
}
