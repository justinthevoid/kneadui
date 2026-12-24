// @kneadui/host/stubs: a stub of each host Knead targets (ChatGPT, Claude inline, Claude
// fullscreen, Codex, Telegram, plain web) behind core's host port, for tests that run a part
// against each host without one, and a stub of Telegram itself for an app on the Telegram adapter.
// No host SDK is imported here.
export { createHostStub } from './stub.svelte.js';
export type {
	KneadHostStub,
	KneadHostStubAction,
	KneadHostStubCall,
	KneadHostStubOptions
} from './stub.svelte.js';
export { kneadHostStubNames, kneadHostStubProfiles } from './profiles.js';
export type { KneadHostStubName, KneadHostStubProfile } from './profiles.js';
export { createTelegramStub } from './telegram.js';
export type { TelegramStub, TelegramStubCall, TelegramStubOptions } from './telegram.js';
