/** One caller-owned occurrence. File objects are never cloned or read by Knead. */
export interface FileInputEntry {
	readonly id: string;
	readonly file: File;
}

/** A local choice, not an accepted file, upload or stored asset. */
export interface FileInputSelection {
	readonly files: readonly File[];
	readonly origin: 'picker' | 'drop';
	/** Present only when the user chose to replace this occurrence. */
	readonly replaceId?: string;
}

export function fileSizeLabel(bytes: number): string {
	if (bytes < 1024) return bytes + (bytes === 1 ? ' byte' : ' bytes');
	const units = ['KiB', 'MiB', 'GiB', 'TiB'];
	let amount = bytes / 1024;
	let unit = 0;
	while (amount >= 1024 && unit < units.length - 1) {
		amount /= 1024;
		unit += 1;
	}
	return amount.toFixed(amount < 10 ? 1 : 0) + ' ' + units[unit];
}
