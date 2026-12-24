// The adapter's test frame: connects to the stub host through @kneadui/host, as the widget does,
// and hands the connection and its port to the browser tests on `window.probe`. It renders
// nothing of Knead's; the tests drive the port and read what the stub host recorded.
import type { KneadHostEvents } from '@kneadui/core/host';
import { connectMcpAppsHost } from '@kneadui/host';

const options = {
	appInfo: { name: 'Knead adapter probe', version: '1.0.0' },
	displayModes: ['inline', 'fullscreen'] as const
};
const connection = connectMcpAppsHost(options);
const port = connection.port;

type Inbound = Exclude<keyof KneadHostEvents, 'change'>;
/** Every inbound event a listener added by `listen()` got, in order. */
const events: { event: Inbound; detail: unknown }[] = [];
let stop: (() => void)[] = [];

Object.assign(window, {
	probe: {
		connection,
		port,
		events,
		/** Listens for the inbound tool events from now on (again: listeners are replaced). */
		listen() {
			for (const off of stop) off();
			stop = (['toolinput', 'toolresult', 'toolcancelled'] as const).map((event) =>
				port.on(event, (detail) => events.push({ event, detail }))
			);
		},
		/** Connects a second time; true when that gave the same connection back. */
		again() {
			return connectMcpAppsHost(options) === connection;
		}
	}
});
