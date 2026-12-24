<script lang="ts">
	// A drawn stand-in for a photo: a sky, a sun and three hills, tinted by its seed.
	let { seed, label, tall = false }: { seed: string; label?: string; tall?: boolean } = $props();

	const hue = $derived(
		[...seed].reduce((sum, letter) => (sum * 53 + letter.charCodeAt(0) * 47) % 360, 7)
	);
	const paint = (saturation: number, lightness: number) =>
		`hsl(${hue} ${saturation}% ${lightness}%)`;
	const size = $derived(tall ? { w: 200, h: 300 } : { w: 300, h: 200 });
</script>

<svg
	viewBox={`0 0 ${size.w} ${size.h}`}
	preserveAspectRatio="xMidYMid slice"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	<rect width={size.w} height={size.h} fill={paint(26, 78)} />
	<circle cx={size.w * 0.47} cy={size.h * 0.4} r="34" fill={paint(40, 92)} />
	<g transform={`translate(0 ${size.h - 200}) scale(${size.w / 300} 1)`}>
		<path d="M0 150 70 104l48 34 66-58 116 80v40H0z" fill={paint(24, 60)} />
		<path d="M0 172 96 138l84 34 60-22 60 20v30H0z" fill={paint(28, 46)} />
	</g>
</svg>
