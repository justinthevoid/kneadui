// A separate inline resource; the same host adapter and measurement exporter as the gallery.
import '@kneadui/core/structure.css';
import '@kneadui/theme-knead/theme.css';
import { mount } from 'svelte';
import { connectMcpAppsHost } from '@kneadui/host';
import { version } from '../package.json';
import Diagnostic from './Diagnostic.svelte';

const connection = connectMcpAppsHost({
	appInfo: { name: 'Knead host diagnostics', version },
	displayModes: ['inline']
});

mount(Diagnostic, { target: document.getElementById('app')!, props: { connection } });
