// The throwaway repos the eval's agents work in. None of them mentions Knead, except that a screen
// repo already depends on it, as a repo that has moved to it would.
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const svelteBase = {
	'.gitignore': 'node_modules\ndist\n',
	'index.html':
		'<!doctype html>\n<html lang="en">\n\t<head>\n\t\t<meta charset="utf-8" />\n\t\t<meta name="viewport" content="width=device-width, initial-scale=1" />\n\t\t<title>App</title>\n\t</head>\n\t<body>\n\t\t<div id="app"></div>\n\t\t<script type="module" src="/src/main.ts"></script>\n\t</body>\n</html>\n',
	'vite.config.ts':
		"import { svelte } from '@sveltejs/vite-plugin-svelte';\nimport { defineConfig } from 'vite';\n\nexport default defineConfig({ plugins: [svelte()] });\n",
	'svelte.config.js':
		"import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';\n\nexport default { preprocess: vitePreprocess() };\n",
	'tsconfig.json': json({
		compilerOptions: {
			target: 'ESNext',
			module: 'ESNext',
			moduleResolution: 'bundler',
			strict: true,
			skipLibCheck: true,
			noEmit: true,
			verbatimModuleSyntax: true,
			types: ['svelte', 'vite/client']
		},
		include: ['src']
	}),
	'src/main.ts':
		"import { mount } from 'svelte';\nimport App from './App.svelte';\n\nexport default mount(App, { target: document.getElementById('app')! });\n"
};
const manifest = (dependencies = {}) =>
	json({
		name: 'app',
		private: true,
		type: 'module',
		scripts: {
			dev: 'vite',
			build: 'vite build',
			check: 'svelte-check --tsconfig ./tsconfig.json'
		},
		dependencies,
		devDependencies: {
			'@sveltejs/vite-plugin-svelte': '^7.0.0',
			svelte: '^5.55.0',
			'svelte-check': '^4.4.0',
			typescript: '^6.0.0',
			vite: '^8.0.0'
		}
	});

const svelte = {
	...svelteBase,
	'package.json': manifest(),
	'README.md':
		'# Orders\n\nA small app for keeping track of orders.\n\n## Runing it\n\nInstall the dependancies, then start the dev server with `bun run dev`. The order list is the only page so far.\n',
	'src/App.svelte': `<script lang="ts">
	import { onMount } from 'svelte';
	import OrderList from './lib/OrderList.svelte';
	import type { Order } from './lib/totals';

	let orders = $state<Order[]>([]);
	onMount(async () => {
		orders = await (await fetch('/api/orders')).json();
	});
	const remove = (id: string) => (orders = orders.filter((order) => order.id !== id));
</script>

<main>
	<h1>Orders</h1>
	<OrderList {orders} onremove={remove} />
</main>
`,
	'src/lib/OrderList.svelte': `<script lang="ts">
	import type { Order } from './totals';

	let { orders, onremove }: { orders: Order[]; onremove: (id: string) => void } = $props();
</script>

<ul>
	{#each orders as order (order.id)}
		<li>
			<span>{order.customer}</span>
			<span>{order.total}</span>
			<button onclick={() => onremove(order.id)}>Delete</button>
		</li>
	{/each}
</ul>

<style>
	li {
		display: flex;
		gap: 4px;
	}
</style>
`,
	'src/lib/totals.ts': `export interface Order {
	id: string;
	customer: string;
	total: number;
	refunded: boolean;
}

export function monthTotal(orders: Order[]): number {
	return orders.reduce((sum, order) => sum + order.total, 0);
}
`,
	'src/server/orders.ts': `import type { Order } from '../lib/totals';

interface Database {
	query<T>(sql: string, values?: unknown[]): Promise<T[]>;
}

export function listOrders(db: Database): Promise<Order[]> {
	return db.query<Order>('select id, customer, total, refunded from orders order by created_at desc');
}
`
};

const react = {
	'package.json': json({
		name: 'members',
		private: true,
		type: 'module',
		scripts: { dev: 'vite', build: 'vite build', check: 'tsc --noEmit' },
		dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
		devDependencies: { '@vitejs/plugin-react': '^6.0.0', typescript: '^6.0.0', vite: '^8.0.0' }
	}),
	'README.md': '# Members\n\nScreens are built from the components in `src/ui`.\n',
	'src/ui/index.tsx': `import type { ButtonHTMLAttributes, InputHTMLAttributes } from 'react';

export function Button({ busy, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
	return <button className="ui-button" aria-busy={busy} {...rest} />;
}
export function TextInput({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
	return (
		<label className="ui-field">
			{label}
			<input {...rest} />
		</label>
	);
}
`,
	'src/ProfileForm.tsx': `import { Button, TextInput } from './ui';

export function ProfileForm({ save }: { save: (data: FormData) => Promise<void> }) {
	return (
		<form action={save}>
			<TextInput label="Name" name="name" />
			<Button type="submit">Save</Button>
		</form>
	);
}
`,
	'src/MemberList.tsx': `export function MemberList({ members }: { members: { id: string; name: string }[] }) {
	return (
		<ul className="ui-list">
			{members.map((member) => (
				<li key={member.id}>{member.name}</li>
			))}
		</ul>
	);
}
`
};

export const screenRelease = '0.1.0-next.9';

export const repos = {
	empty: { 'README.md': '# New project\n' },
	svelte,
	react,
	screen: {
		...svelteBase,
		'package.json': manifest({
			'@kneadui/core': screenRelease,
			'@kneadui/theme-knead': screenRelease,
			'bits-ui': '^2.21.0'
		}),
		'README.md':
			'# App\n\nA new Svelte app. `bun run check` type-checks it and `bun run build` builds it.\n',
		'src/App.svelte': '<h1>Hello</h1>\n'
	}
};
