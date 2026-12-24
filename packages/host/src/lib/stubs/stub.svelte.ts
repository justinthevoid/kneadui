// A stub host: a profile's context and offers behind core's factory, with every action recorded
// instead of carried out. Tests (browser tests now, consumers' tests later) drive it: change the
// context, change the offers, send tool events, and tell an action what to answer or to fail. It
// imports no host SDK: a stub stands for a host, it doesn't speak to one.
import {
	createKneadHost,
	type KneadHostAdapter,
	type KneadHostCapability,
	type KneadHostPort,
	type KneadHostReport,
	type KneadToolResult
} from '@kneadui/core/host';
import {
	kneadHostStubProfiles,
	type KneadHostStubName,
	type KneadHostStubProfile
} from './profiles.js';

/** The adapter methods a stub records, by name. */
export type KneadHostStubAction = Exclude<keyof KneadHostAdapter, 'report' | 'capabilities'>;

/** One action the port carried out through the stub, with the arguments it passed. */
export interface KneadHostStubCall {
	readonly action: KneadHostStubAction;
	readonly args: readonly unknown[];
}

export interface KneadHostStubOptions {
	/** Report fields laid over the profile's. */
	readonly report?: Partial<KneadHostReport>;
	/** Offers laid over the profile's: `true` adds one, `false` takes it away. */
	readonly capabilities?: Readonly<Partial<Record<KneadHostCapability, boolean>>>;
}

export interface KneadHostStub {
	readonly name: KneadHostStubName;
	readonly profile: KneadHostStubProfile;
	/** The port to hand to `setKneadHost()`. */
	readonly port: KneadHostPort;
	/** Changes what the stub reports, as a host would, live; `undefined` drops a field. */
	update(patch: Readonly<Partial<Record<keyof KneadHostReport, unknown>>>): void;
	/** Changes what the stub offers: `true` adds a capability, `false` takes it away. */
	setCapabilities(patch: Readonly<Partial<Record<KneadHostCapability, boolean>>>): void;
	/** Sends tool input, as a host does before or while a tool runs. */
	toolInput(args: Readonly<Record<string, unknown>>, partial?: boolean): void;
	/** Sends a tool result. */
	toolResult(result: KneadToolResult): void;
	/** Sends a tool cancellation. */
	toolCancelled(reason?: string): void;
	/** Presses the host's Back button: the port's latest `onBack` handler hears it. */
	back(): void;
	/** Every action carried out, in order. Actions the stub doesn't offer never reach it. */
	readonly calls: readonly KneadHostStubCall[];
	/**
	 * What an action answers from now on: a value (a tool result, a granted display mode), or an
	 * Error to fail with. `undefined` restores the default answer.
	 */
	respond(action: KneadHostStubAction, answer: unknown): void;
	/** Stops the port's events. */
	close(): void;
}

const isProfileName = (name: unknown): name is KneadHostStubName =>
	typeof name === 'string' && Object.hasOwn(kneadHostStubProfiles, name);

/** Makes a stub of one host, from its profile and any overrides. */
export function createHostStub(
	name: KneadHostStubName,
	overrides: KneadHostStubOptions = {}
): KneadHostStub {
	if (!isProfileName(name))
		throw new Error(`Knead: there is no stub host named '${String(name)}'.`);
	const profile = kneadHostStubProfiles[name];

	let report = $state.raw<KneadHostReport>({ ...profile.report, ...overrides.report });
	let offers = $state.raw<Partial<Record<KneadHostCapability, boolean>>>({
		...Object.fromEntries(profile.capabilities.map((capability) => [capability, true])),
		...overrides.capabilities
	});
	const calls: KneadHostStubCall[] = [];
	const answers = new Map<KneadHostStubAction, unknown>();

	function update(patch: Readonly<Partial<Record<keyof KneadHostReport, unknown>>>) {
		const next: Record<string, unknown> = { ...report };
		for (const [key, value] of Object.entries(patch)) {
			if (value === undefined) delete next[key];
			else next[key] = value;
		}
		report = next as KneadHostReport;
	}

	/** Records a call, then throws the Error it was told to fail with, or returns its answer. */
	function answer(action: KneadHostStubAction, args: unknown[]): unknown {
		calls.push(Object.freeze({ action, args: Object.freeze(args) }));
		const given = answers.get(action);
		if (given instanceof Error) throw given;
		return given;
	}

	const adapter: KneadHostAdapter = {
		report: () => report,
		capabilities: () => offers,
		async callTool(tool, args) {
			const given = answer('callTool', [tool, args]);
			return (
				(given as KneadToolResult | undefined) ?? {
					content: [{ type: 'text', text: `${name} stub ran ${tool}` }],
					structuredContent: { tool, arguments: args },
					isError: false
				}
			);
		},
		async sendMessage(text, options) {
			answer('sendMessage', [text, options]);
		},
		async openLink(url) {
			answer('openLink', [url]);
		},
		async requestDisplayMode(mode) {
			const granted = answer('requestDisplayMode', [mode]) ?? mode;
			update({ displayMode: granted });
			return granted as typeof mode;
		},
		async updateModelContext(context) {
			answer('updateModelContext', [context]);
		},
		async downloadFile(file) {
			answer('downloadFile', [file]);
		},
		reportSize(size) {
			answer('reportSize', [size]);
		},
		async saveViewState(state) {
			answer('saveViewState', [state]);
			update({ viewState: state });
		},
		haptic(kind) {
			answer('haptic', [kind]);
		},
		backButton(shown) {
			answer('backButton', [shown]);
		},
		holdSwipes(held) {
			answer('holdSwipes', [held]);
		}
	};

	const host = createKneadHost(adapter);

	return {
		name,
		profile,
		port: host.port,
		update,
		setCapabilities(patch) {
			offers = { ...offers, ...patch };
		},
		toolInput(args, partial = false) {
			host.toolInput({ arguments: args, partial });
		},
		toolResult(result) {
			host.toolResult(result);
		},
		toolCancelled(reason) {
			host.toolCancelled(reason);
		},
		back() {
			host.back();
		},
		calls,
		respond(action, given) {
			if (given === undefined) answers.delete(action);
			else answers.set(action, given);
		},
		close() {
			host.close();
		}
	};
}
