// What the stub host and the probe frame put on `window` for the browser tests, and the fake of
// ChatGPT's `window.openai` the tests install in framed pages.
import type { KneadHostPort } from '@kneadui/core/host';
import type { McpAppsConnection } from '@kneadui/host';

export interface HarnessCall {
	readonly method: string;
	readonly params: any;
}

declare global {
	interface Window {
		/** The stub host page (tests/harness). */
		harness: {
			initialized: Promise<void>;
			readonly initializations: number;
			readonly context: Record<string, any>;
			readonly calls: HarnessCall[];
			respond(method: string, answer: unknown): void;
			update(partial: Record<string, unknown>): void;
			toolInput(args: Record<string, unknown>): Promise<void>;
			toolInputPartial(args: Record<string, unknown>): Promise<void>;
			toolResult(result: Record<string, unknown>): Promise<void>;
			toolCancelled(reason?: string): Promise<void>;
		};
		/** The adapter's test frame (tests/probe). */
		probe: {
			connection: McpAppsConnection;
			port: KneadHostPort;
			events: { event: string; detail: unknown }[];
			listen(): void;
			again(): boolean;
		};
		/** The tests' fake of ChatGPT's globals: what was written through setWidgetState. */
		openaiFake?: { writes: unknown[] };
	}
}
