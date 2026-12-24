// The weather icons core ships (scripts/weather-icons.mjs): each one generated and up to date, every
// Meteocons loop bounded so a play is three cycles and never loops, each part ending on its own
// loop, every id an instance placeholder, the still twin still, and nothing fetched from outside.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CYCLES, ID_TOKEN, generate } from '../scripts/weather-icons.mjs';

const files: Map<string, string> = generate();
const icons = [...files].filter(([file]) => /weather[\\/]icons[\\/][^\\/]+\.ts$/.test(file));

/** The fields of a generated module, read back from its source. */
function read(source: string) {
	const field = (name: string) => {
		const match = new RegExp(`\\n\\t${name}: (.*?),?\\n`).exec(source);
		assert.ok(match, `has ${name}`);
		return JSON.parse(match[1]);
	};
	return {
		condition: field('condition') as string,
		cycle: field('cycle') as number,
		duration: field('duration') as number,
		animated: field('animated') as string,
		still: field('still') as string
	};
}

const animation = /<(animate|animateTransform|animateMotion|set)\b([^>]*?)(\/>|>)/g;
const attr = (attrs: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(attrs)?.[1];
const secs = (value = '0s') => Number(value.replace(/s$/, ''));

test('every generated file on disk matches what the script writes', () => {
	assert.ok(icons.length >= 100, `ships the condition categories (${icons.length} icons)`);
	for (const [file, content] of files) assert.equal(readFileSync(file, 'utf8'), content, file);
});

test('the rain, snow, thunderstorm, fog and clear conditions are all there', () => {
	const names = icons.map(([, source]) => read(source).condition);
	for (const name of ['clear-day', 'clear-night', 'partly-cloudy-day-rain', 'rain', 'snow', 'fog'])
		assert.ok(names.includes(name), name);
	assert.ok(names.some((name) => name.startsWith('thunderstorms')));
});

test('no icon loops: every animation repeats a whole number of times covering three cycles', () => {
	for (const [file, source] of icons) {
		const icon = read(source);
		assert.doesNotMatch(icon.animated, /indefinite/, file);
		let slowest = 0;
		let end = 0;
		const found = [...icon.animated.matchAll(animation)];
		assert.ok(found.length > 0, `${file} animates`);
		for (const [, , attrs] of found) slowest = Math.max(slowest, secs(attr(attrs, 'dur')));
		for (const [, tag, attrs] of found) {
			const dur = secs(attr(attrs, 'dur'));
			const count = Number(attr(attrs, 'repeatCount'));
			assert.ok(Number.isInteger(count) && count >= 1, `${file} ${tag} repeats a whole number`);
			assert.ok(count * dur >= CYCLES * slowest - 1e-9, `${file} ${tag} covers ${CYCLES} cycles`);
			assert.ok((count - 1) * dur < CYCLES * slowest, `${file} ${tag} stops after them`);
			end = Math.max(end, secs(attr(attrs, 'begin')) + count * dur);
		}
		assert.equal(icon.cycle, Math.round(slowest * 1000), `${file} cycle`);
		assert.equal(icon.duration, Math.round(end * 1000), `${file} duration`);
	}
});

test('the still twin never animates', () => {
	for (const [file, source] of icons) assert.doesNotMatch(read(source).still, animation, file);
});

test('every id and reference is an instance placeholder, so two icons never share a mask', () => {
	for (const [file, source] of icons) {
		const icon = read(source);
		for (const markup of [icon.animated, icon.still]) {
			for (const [, id] of markup.matchAll(/\sid="([^"]*)"/g))
				assert.ok(id.startsWith(ID_TOKEN), `${file}: id ${id}`);
			for (const [, ref] of markup.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g))
				assert.ok(ref.startsWith(ID_TOKEN), `${file}: reference #${ref}`);
		}
	}
});

test('nothing is fetched: no URL but the SVG namespace, no script, no external reference', () => {
	for (const [file, source] of icons) {
		const icon = read(source);
		for (const markup of [icon.animated, icon.still]) {
			const urls = [...markup.matchAll(/https?:\/\/[^"'\s)]+/g)].map((match) => match[0]);
			assert.deepEqual(
				urls.filter((url) => url !== 'http://www.w3.org/2000/svg'),
				[],
				file
			);
			assert.doesNotMatch(markup, /<script|<image|<foreignObject|\son\w+=/i, file);
		}
	}
});

test('the vendored entry lists every icon and keeps the MIT notice', () => {
	const [, json] = [...files].find(([file]) => file.endsWith('third-party.json'))!;
	const entry = JSON.parse(json).vendored.find(
		(item: { name: string }) => item.name === '@meteocons/svg'
	);
	assert.equal(entry.license, 'MIT');
	assert.equal(entry.files.length, icons.length);
	const [, license] = [...files].find(([file]) => file.endsWith('meteocons-LICENSE'))!;
	assert.match(license, /Copyright \(c\) 2020-present Bas Milius/);
});
