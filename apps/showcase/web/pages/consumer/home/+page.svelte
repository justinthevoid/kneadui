<script lang="ts">
	// The Home template against a stub host, from the built packages only. `?host=` picks the stub,
	// `?width=`, `?height=` and `?inset=` lay another recorded size over it; `none` is core's
	// plain-web default. `?display=inline` puts it in a card as tall as its content, whose host gives
	// no height unless `?height=` does. `?needs=`, `?more=`, `?running=`, `?loading=` and `?edit=`
	// pick the fixture app's state, and `?open=` what is open from the start.
	import { onMount, untrack } from 'svelte';
	import { ThemeProvider, type Outcome } from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import StudioHome from '../../../demo/StudioHome.svelte';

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
	const inCard = query.get('display') === 'inline';
	const stub = known(asked)
		? createHostStub(asked, {
				capabilities: inCard ? { requestDisplayMode: true } : undefined,
				report: {
					...(inCard
						? {
								displayMode: 'inline' as const,
								displayModes: ['inline', 'fullscreen'] as const,
								height: undefined
							}
						: {}),
					...size('width'),
					...size('height'),
					...(inset === null ? {} : { bottomInset: Number(inset) })
				}
			})
		: undefined;
	if (stub) setKneadHost(stub.port);
	const oneOf = <T extends string>(name: string, values: readonly T[], fallback: T): T =>
		values.find((value) => value === query.get(name)) ?? fallback;
	const mode = oneOf('mode', ['light', 'dark'], 'light');
	const motion = oneOf('motion', ['system', 'reduced', 'none'], 'system');

	let ready = $state(false);
	const heard: (string | null)[] = [];
	let home: StudioHome;

	onMount(() => {
		// Tests answer for the app and the host, and read what the template asked for.
		Object.assign(window, {
			kneadHostStub: stub,
			kneadHome: {
				refresh: () => home.refresh(),
				load: () => home.load(),
				open: (id: string | null) => home.open(id),
				opened: () => home.opened(),
				edit: (on: boolean) => home.edit(on),
				outcome: (next?: Outcome) => home.outcome(next),
				drop: (id: string) => home.drop(id),
				heard
			}
		});
		ready = true;
		return () => {
			stub?.close();
			Reflect.deleteProperty(window, 'kneadHostStub');
			Reflect.deleteProperty(window, 'kneadHome');
		};
	});
</script>

<svelte:head><title>Home template — Knead UI</title></svelte:head>

<ThemeProvider {mode} {motion} desk>
	<main data-ready={ready} class:card={inCard}>
		<StudioHome
			bind:this={home}
			more={query.get('more') === 'on'}
			pressing={oneOf<'none' | 'some' | 'many'>('needs', ['none', 'some', 'many'], 'some')}
			running={query.get('running') !== 'off'}
			waiting={query.get('loading') === 'on'}
			editable={query.get('edit') !== 'off'}
			start={query.get('open')}
			onheard={(id) => heard.push(id)}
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
	.card {
		min-block-size: 0;
	}
</style>
