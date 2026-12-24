// The part card's entry: connect to the host as an inline frame (one App per frame, through
// @kneadui/host), then mount the card with the connection. Opened with no host around it, the page
// lists Knead's parts.
import '@kneadui/core/structure.css';
import '@kneadui/theme-knead/theme.css';
import { mount } from 'svelte';
import { connectMcpAppsHost } from '@kneadui/host';
import { version } from '../package.json';
import PartCard from './PartCard.svelte';

const connection = connectMcpAppsHost({
	appInfo: { name: 'Knead part', version },
	displayModes: ['inline']
});

mount(PartCard, { target: document.getElementById('app')!, props: { connection } });
