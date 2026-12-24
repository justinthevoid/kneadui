// @kneadui/host: adapters from a host's protocol to @kneadui/core/host's port (AD-5). Two: MCP
// Apps (ext-apps 2), for ChatGPT and any host that speaks it, and Telegram Mini Apps, which
// @kneadui/host/telegram also gives on its own.
export { connectMcpAppsHost } from './mcp-apps.svelte.js';
export type { McpAppsConnection, McpAppsHostOptions } from './mcp-apps.svelte.js';
export { connectTelegramHost } from './telegram.svelte.js';
export type { TelegramConnection, TelegramHostOptions } from './telegram.svelte.js';
export type { TelegramInsets } from './telegram-map.js';
