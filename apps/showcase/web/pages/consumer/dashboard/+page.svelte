<script lang="ts">
	// The Dashboard template against a stub host, from the built packages only. `?host=` picks the
	// stub, `?width=`, `?height=` and `?inset=` lay another recorded size over it; `none` is core's
	// plain-web default. `?fit=` is the template's own height.
	import { onMount, untrack } from 'svelte';
	import { ThemeProvider } from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import RoasteryDashboard from '../../../demo/RoasteryDashboard.svelte';

	let { url }: { url: URL } = $props();
	// Read once, as the page renders: every variant is a full page load.
	const query = untrack(() => url.searchParams);
	const asked = query.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const size = (name: string) => {
		const px = Number(query.get(name));
		return px > 0 ? { [name]: { kind: 'max' as const, px } } : {};
	};
	const inset = query.get('inset');
	const stub = known(asked)
		? createHostStub(asked, {
				report: {
					...size('width'),
					...size('height'),
					...(inset === null ? {} : { bottomInset: Number(inset) })
				}
			})
		: undefined;
	if (stub) setKneadHost(stub.port);
	const mode = query.get('mode') === 'dark' ? 'dark' : 'light';
	const asksMotion = query.get('motion');
	const motion = asksMotion === 'reduced' || asksMotion === 'none' ? asksMotion : 'system';
	const fit = query.get('fit');
	const height = fit === 'content' ? 'content' : Number(fit) > 0 ? Number(fit) : 'host';

	let ready = $state(false);
	let loading = $state(query.get('loading') === 'on');
	let extra = $state(0);
	// `?open=` names the tile whose detail is open at the start; the page can change it later.
	let openTile = $state<string | null>(query.get('open'));
	let without = $state<string>();
	const changes: (string | null)[] = [];

	onMount(() => {
		// Tests drive the app's data from the page.
		Object.assign(window, {
			kneadDashboard: { loaded: () => (loading = false), sell: () => (extra = 990) },
			kneadDashboardDetail: {
				open: (id: string | null) => (openTile = id),
				opened: () => openTile,
				drop: (id: string) => (without = id),
				changes
			}
		});
		ready = true;
		return () => {
			stub?.close();
			Reflect.deleteProperty(window, 'kneadDashboard');
			Reflect.deleteProperty(window, 'kneadDashboardDetail');
		};
	});
</script>

<svelte:head><title>Dashboard — Knead UI</title></svelte:head>

<ThemeProvider {mode} {motion} desk>
	<main data-ready={ready} dir={query.get('dir') === 'rtl' ? 'rtl' : undefined}>
		<RoasteryDashboard
			{height}
			{loading}
			{extra}
			{without}
			bind:openTile
			onOpenTileChange={(id) => changes.push(id)}
		/>
	</main>
</ThemeProvider>

<style>
	:global(html),
	:global(body) {
		margin: 0;
	}
	main {
		min-block-size: 100dvh;
	}
</style>
