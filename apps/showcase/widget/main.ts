// The showcase widget's entry: connect to the host (one App per frame, through @kneadui/host),
// then mount the showcase with the connection. Opened with no host around it, the page still
// renders with the plain-web defaults.
import '@kneadui/core/structure.css';
import '@kneadui/theme-knead/theme.css';
import { mount } from 'svelte';
import { connectMcpAppsHost } from '@kneadui/host';
import { version } from '../package.json';
import Showcase from './Showcase.svelte';

const connection = connectMcpAppsHost({
	appInfo: { name: 'Knead showcase', version },
	displayModes: ['fullscreen']
});

mount(Showcase, { target: document.getElementById('app')!, props: { connection } });
