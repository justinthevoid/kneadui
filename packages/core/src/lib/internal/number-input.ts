/** Native number input observation; an invalid lexical draft can be hidden by the browser. */
export interface NumberInputDraft {
	readonly raw: string;
	readonly number: number | null;
	readonly kind: 'empty' | 'bad-input' | 'number';
	readonly valid: boolean;
	readonly badInput: boolean;
	readonly valueMissing: boolean;
	readonly rangeUnderflow: boolean;
	readonly rangeOverflow: boolean;
	readonly stepMismatch: boolean;
	readonly customError: boolean;
}

export type NumberInputCommitReason = 'change' | 'enter' | 'blur' | 'step';

/** Snapshot, never a live ValidityState or a guessed textual value. */
export function readNumberDraft(input: HTMLInputElement): NumberInputDraft {
	const { value, valueAsNumber, validity } = input;
	const number = Number.isFinite(valueAsNumber) ? valueAsNumber : null;
	return {
		raw: value,
		number,
		kind: validity.badInput ? 'bad-input' : number === null ? 'empty' : 'number',
		valid: validity.valid,
		badInput: validity.badInput,
		valueMissing: validity.valueMissing,
		rangeUnderflow: validity.rangeUnderflow,
		rangeOverflow: validity.rangeOverflow,
		stepMismatch: validity.stepMismatch,
		customError: validity.customError
	};
}
