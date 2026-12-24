// Reads the reference for every public name from the built packages: each part's props, events,
// snippets, methods, tokens and data-part values, and every other export with its types and comments.
// The docs site renders this, so nothing in its reference is typed by hand. What counts as public is
// each package's public-surface.json; this fails when the built package and that record disagree.
//
//   node scripts/knead-reference.mjs --check   needs built packages (bun run build)
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attributeValues, componentTokenNames } from '../packages/core/scripts/public-surface.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(root, 'packages', ...parts);
/** @type {typeof import('typescript')} */
const ts = createRequire(at('core/package.json'))('typescript');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const unique = (names) => [...new Set(names)].sort();
const posix = (file) => path.resolve(file).replaceAll('\\', '/');

/** The recorded public surfaces: what must have a page. */
export function readSurfaces() {
	return {
		core: json(at('core/public-surface.json')),
		host: json(at('host/public-surface.json')),
		theme: json(at('theme-knead/public-surface.json'))
	};
}

/** Names kept only until 1.0, each with what to use instead. */
export const readOldNames = () => json(at('core/old-names.json'));

/** The script part of a built component, which svelte-package leaves in TypeScript. */
const scriptsOf = (source) =>
	[...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((match) => match[1]);

/** What a component does with $props(): each prop's default, and whether the rest is passed on. */
function destructured(source) {
	const defaults = new Map();
	let rest = false;
	for (const script of scriptsOf(source)) {
		const file = ts.createSourceFile('part.ts', script, ts.ScriptTarget.Latest, true);
		const visit = (node) => {
			if (
				ts.isVariableDeclaration(node) &&
				ts.isObjectBindingPattern(node.name) &&
				node.initializer?.getText(file) === '$props()'
			) {
				for (const item of node.name.elements) {
					if (item.dotDotDotToken) {
						rest = true;
						continue;
					}
					const key = (item.propertyName ?? item.name).getText(file).replace(/^['"]|['"]$/g, '');
					const text = item.initializer?.getText(file);
					const fallback = text?.replace(/^\$bindable\(([\s\S]*)\)$/, '$1');
					defaults.set(key, fallback && fallback !== 'undefined' ? fallback : undefined);
				}
			}
			ts.forEachChild(node, visit);
		};
		visit(file);
	}
	return { defaults, rest };
}

/** The tokens and data values a component draws, its private helpers' included. */
function drawn(file, publicFiles, seen = new Set()) {
	if (seen.has(file)) return { tokens: [], dataKnead: [], dataPart: [], parts: [] };
	seen.add(file);
	const source = readFileSync(file, 'utf8');
	const found = {
		tokens: componentTokenNames(source),
		dataKnead: attributeValues(source, 'data-knead'),
		dataPart: attributeValues(source, 'data-part'),
		parts: []
	};
	for (const [, target] of source.matchAll(/from\s+'(\.[^']+\.svelte)'/g)) {
		const next = path.resolve(path.dirname(file), target);
		const name = publicFiles.get(posix(next));
		if (name) {
			found.parts.push(name);
			continue;
		}
		const inner = drawn(next, publicFiles, seen);
		for (const key of Object.keys(found)) found[key].push(...inner[key]);
	}
	return found;
}

const tidy = (text) =>
	text
		.replace(/\r\n/g, '\n')
		.replace(/^export (declare )?/, '')
		.replace(/^ {4,}/gm, (space) => '\t'.repeat(space.length / 4));

/** Reads the whole reference. Throws, naming it, when a recorded name isn't in the built packages. */
export function readReference(surfaces = readSurfaces()) {
	const entry = (folder, condition) =>
		at(folder, typeof condition === 'string' ? condition : condition.types);
	/** @type {{ specifier: string, file: string, package: string }[]} */
	const entries = [];
	for (const [folder, name] of [
		['core', '@kneadui/core'],
		['host', '@kneadui/host']
	])
		for (const [subpath, condition] of Object.entries(json(at(folder, 'package.json')).exports)) {
			if (subpath.includes('*') || typeof condition === 'string') continue;
			const file = entry(folder, condition);
			if (!existsSync(file))
				throw new Error(`${name} isn't built (${path.relative(root, file)}). Run bun run build.`);
			entries.push({ specifier: name + subpath.slice(1), file: posix(file), package: name });
		}

	const program = ts.createProgram(
		entries.map(({ file }) => file),
		{
			module: ts.ModuleKind.ESNext,
			moduleResolution: ts.ModuleResolutionKind.Bundler,
			target: ts.ScriptTarget.ESNext,
			lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
			strict: true,
			skipLibCheck: true,
			noEmit: true,
			types: []
		}
	);
	const checker = program.getTypeChecker();
	const old = readOldNames();
	const comment = (symbol) =>
		ts.displayPartsToString(symbol.getDocumentationComment(checker)).replace(/\s*\n\s*/g, ' ');
	const ours = (node) =>
		/\/packages\/(core|host)\/dist\//.test(posix(node.getSourceFile().fileName));

	/** Every public name, once, with each entry it can be imported from. */
	const names = new Map();
	for (const { specifier, file, package: owner } of entries) {
		const module = checker.getSymbolAtLocation(program.getSourceFile(file));
		for (const exported of checker.getExportsOfModule(module)) {
			const target =
				exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
			const key = `${owner} ${exported.name}`;
			const known = names.get(key);
			if (known) known.from.push(specifier);
			else names.set(key, { name: exported.name, package: owner, from: [specifier], target });
		}
	}

	const isComponent = (target) =>
		target.declarations?.some(
			(node) =>
				ts.isVariableDeclaration(node) &&
				node.getSourceFile().fileName.endsWith('.svelte.d.ts') &&
				/^((import\("svelte"\)\.)?Component<|\$\$IsomorphicComponent$)/.test(
					node.type?.getText() ?? ''
				)
		);
	const componentFile = (target) =>
		posix(target.declarations[0].getSourceFile().fileName.replace(/\.d\.ts$/, ''));
	const publicFiles = new Map();
	for (const { name, target } of names.values())
		if (isComponent(target)) publicFiles.set(componentFile(target), name);

	const components = {};
	const exports = [];
	for (const { name, package: owner, from, target } of names.values()) {
		if (isComponent(target)) {
			components[name] = readComponent(name, from, target);
			continue;
		}
		const nodes = target.declarations ?? [];
		const text = nodes
			.map((node) =>
				ts.isVariableDeclaration(node) ? `const ${node.getText()};` : tidy(node.getText())
			)
			.join('\n');
		exports.push({
			name,
			package: owner,
			from: from.sort((a, b) => a.length - b.length),
			kind: nodes.some((node) => ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node))
				? 'type'
				: nodes.some((node) => ts.isFunctionDeclaration(node))
					? 'function'
					: 'value',
			text,
			about: comment(target),
			replacement: old.exports[name],
			declaredIn: publicFiles.get(
				posix(nodes[0]?.getSourceFile().fileName.replace(/\.d\.ts$/, '') ?? '')
			)
		});
	}

	function readComponent(name, from, target) {
		const file = componentFile(target);
		const source = readFileSync(file, 'utf8');
		const { defaults, rest } = destructured(source);
		const dts = target.declarations[0].getSourceFile();
		let propsType, methodsType, bindings;
		const render = dts.statements.find(
			(node) => ts.isFunctionDeclaration(node) && node.name?.text === '$$render'
		);
		if (render) {
			const members = Object.fromEntries(
				render.type.members.map((member) => [member.name.getText(), member.type])
			);
			propsType = checker.getTypeFromTypeNode(members.props);
			methodsType = checker.getTypeFromTypeNode(members.exports);
			bindings = members.bindings.getText();
		} else {
			const declared = dts.statements
				.filter(ts.isVariableStatement)
				.flatMap((node) => [...node.declarationList.declarations])
				.find((node) => /^(import\("svelte"\)\.)?Component</.test(node.type?.getText() ?? ''));
			if (!declared) throw new Error(`Can't read ${name}'s props in ${dts.fileName}.`);
			const [props, methods, bound] = declared.type.typeArguments;
			propsType = checker.getTypeFromTypeNode(props);
			methodsType = checker.getTypeFromTypeNode(methods);
			bindings = bound?.getText() ?? '';
		}
		const bindable = new Set([...bindings.matchAll(/["']([^"']+)["']/g)].map((match) => match[1]));
		const branches = propsType.isUnion() ? propsType.types : [propsType];
		const symbols = new Map();
		for (const branch of branches)
			for (const symbol of checker.getPropertiesOfType(branch)) {
				if (!symbols.has(symbol.name)) symbols.set(symbol.name, []);
				symbols.get(symbol.name).push(symbol);
			}
		// A component outside the parts and templates, such as motion's NumberFlow, has no props record.
		const recorded = surfaces.core.props[name] ?? surfaces.core.templates.props[name] ?? [];
		const props = [];
		for (const [prop, found] of symbols) {
			const declarations = [...new Set(found.flatMap((symbol) => symbol.declarations ?? []))];
			const own = declarations.filter(ours);
			// Native attributes come from svelte/elements: only those the part itself reads are listed.
			if (!own.length && !recorded.includes(prop)) continue;
			// A wide declaration in an interface wins over a narrower one in a union beside it.
			const declared = own.filter((node) => ts.isInterfaceDeclaration(node.parent));
			const nodes = declared.length ? declared.slice(0, 1) : own.length ? own : declarations;
			const text = unique(
				nodes.map((node) =>
					tidy(
						node.type && !ts.isMethodSignature(node)
							? node.type.getText()
							: checker.typeToString(checker.getTypeOfSymbolAtLocation(found[0], node))
					)
				)
			).join(' | ');
			const type = checker.getNonNullableType(checker.getTypeOfSymbol(found[0]));
			const callable =
				type.getCallSignatures().length > 0 ||
				(type.isUnion() && type.types.some((one) => one.getCallSignatures().length > 0));
			const kind = /\bSnippet\b/.test(text)
				? 'snippet'
				: callable && /^on[A-Za-z]/.test(prop)
					? 'event'
					: 'prop';
			const olds = old.values[`${name}.${prop}`] ?? old.values[text] ?? {};
			props.push({
				name: prop,
				kind,
				type: text.replace(/ \| undefined$/, ''),
				fallback: defaults.get(prop),
				required:
					found.length === branches.length &&
					found.every((symbol) => !(symbol.flags & ts.SymbolFlags.Optional)),
				bindable: bindable.has(prop),
				native: !own.length,
				about: own.length
					? (unique(found.map(comment).filter(Boolean)).sort((a, b) => b.length - a.length)[0] ??
						'')
					: '',
				old: olds
			});
		}
		const read = new Set(props.map((prop) => prop.name));
		const lost = recorded.filter((prop) => !read.has(prop));
		if (lost.length) throw new Error(`The built ${name} has no ${lost.join(', ')}.`);
		const native = rest
			? [...new Set([...dts.text.matchAll(/HTML(\w*)Attributes/g)].map((match) => match[1]))]
			: [];
		const shown = drawn(path.normalize(file), publicFiles);
		return {
			name,
			template: name in surfaces.core.templates.props,
			part: name in surfaces.core.props,
			from: from.sort((a, b) => b.length - a.length),
			types: `node_modules/@kneadui/core/dist/components/${path.basename(dts.fileName)}`,
			props: props.sort(
				(a, b) => Number(b.required) - Number(a.required) || a.name.localeCompare(b.name)
			),
			methods: checker.getPropertiesOfType(methodsType).map((symbol) => ({
				name: symbol.name,
				type: checker.typeToString(checker.getTypeOfSymbol(symbol)),
				about: comment(symbol)
			})),
			native,
			tokens: unique(shown.tokens),
			dataKnead: unique(shown.dataKnead),
			dataPart: unique(shown.dataPart),
			parts: unique(shown.parts).filter((part) => part !== name),
			replacement: old.exports[name]
		};
	}

	placeExports(exports, components);
	const reference = {
		version: json(at('core/package.json')).version,
		components,
		exports: exports.sort((a, b) => a.name.localeCompare(b.name)),
		tokens: readTokens(surfaces, components, old),
		subpaths: [
			...surfaces.core.subpaths.map((subpath) => `@kneadui/core${subpath.slice(1)}`),
			...surfaces.host.subpaths.map((subpath) => `@kneadui/host${subpath.slice(1)}`),
			...surfaces.theme.subpaths.map((subpath) => `@kneadui/theme-knead${subpath.slice(1)}`)
		].map((specifier) => ({
			specifier,
			replacement:
				specifier === '@kneadui/core/theme.css' ? '@kneadui/core/structure.css' : undefined
		}))
	};
	const missing = missingFrom(reference, surfaces, old);
	if (missing.length)
		throw new Error(`The built packages lack recorded names:\n  ${missing.join('\n  ')}`);
	return reference;
}

/**
 * Gives each export that isn't a component the page it belongs on: a component's, or one of
 * `host-port`, `host-adapters`, `motion` and, for what several parts share, `types`.
 */
function placeExports(exports, components) {
	const names = Object.keys(components);
	const mentions = (text, name) => new RegExp(`\\b${name}\\b`).test(text);
	for (const one of exports) {
		const paths = one.from.filter((specifier) => /^@kneadui\/core\/./.test(specifier));
		// A type several parts' entries export, such as Outcome, belongs to none of them.
		const path = paths.length === 1 ? paths[0] : undefined;
		if (one.package === '@kneadui/host') one.page = 'host-adapters';
		else if (paths.includes('@kneadui/core/host')) one.page = 'host-port';
		else if (paths.some((specifier) => specifier.startsWith('@kneadui/core/motion')))
			one.page = 'motion';
		else if (one.declaredIn) one.page = one.declaredIn;
		else if (path) {
			const near = names.filter((name) => components[name].from.includes(path));
			const lower = one.name.toLowerCase();
			one.page =
				near
					.filter((name) => lower.includes(name.toLowerCase()))
					.sort((a, b) => b.length - a.length)[0] ?? near[0];
		}
	}
	// A type the root alone exports goes with the one part whose props lead to it.
	const usedOn = (one) => {
		const pages = new Set(
			names.filter((name) => components[name].props.some((prop) => mentions(prop.type, one.name)))
		);
		for (const other of exports)
			if (other !== one && other.page && mentions(other.text, one.name)) pages.add(other.page);
		return pages;
	};
	for (let placed = true; placed;) {
		placed = false;
		for (const one of exports) {
			if (one.page) continue;
			const pages = usedOn(one);
			const waiting = exports.some(
				(other) => other !== one && !other.page && mentions(other.text, one.name)
			);
			if (pages.size !== 1 || waiting) continue;
			[one.page] = pages;
			placed = true;
		}
	}
	for (const one of exports) {
		one.page ??= 'types';
		delete one.declaredIn;
	}
}

/** The custom properties each rule of a stylesheet declares, with their values. */
function declaredTokens(css) {
	const rules = [];
	const stack = [];
	let from = 0;
	const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
	const take = (end) => {
		for (const [, name, value] of text
			.slice(from, end)
			.matchAll(/(--knead-[\w-]+)\s*:\s*([^;]+);/g))
			rules.push({ name, value: value.replace(/\s+/g, ' ').trim(), where: stack.join(' ') });
	};
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '{') {
			const start =
				Math.max(text.lastIndexOf(';', i), text.lastIndexOf('{', i - 1), text.lastIndexOf('}', i)) +
				1;
			take(start);
			stack.push(text.slice(start, i).replace(/\s+/g, ' ').trim());
			from = i + 1;
		} else if (text[i] === '}') {
			take(i);
			stack.pop();
			from = i + 1;
		}
	}
	return rules;
}

function readTokens(surfaces, components, old) {
	const theme = declaredTokens(readFileSync(at('theme-knead/theme.css'), 'utf8'));
	const structure = declaredTokens(readFileSync(at('core/dist/styles/structure.css'), 'utf8'));
	const valueIn = (name, where) =>
		theme.find((rule) => rule.name === name && rule.where === `@layer knead.theme ${where}`)?.value;
	return unique([...surfaces.core.tokens, ...surfaces.theme.tokens]).map((name) => ({
		name,
		light: valueIn(name, '[data-knead-theme]'),
		dark: valueIn(name, "[data-knead-theme][data-mode='dark']"),
		theme: surfaces.theme.tokens.includes(name),
		structure: structure.some((rule) => rule.name === name),
		usedBy: Object.values(components)
			.filter((part) => part.tokens.includes(name))
			.map((part) => part.name)
			.sort(),
		old: name in old.tokens,
		replacement: old.tokens[name] ?? undefined
	}));
}

/** The recorded names a reference has nothing for, and old names nobody records. */
function missingFrom(reference, surfaces, old) {
	const missing = [];
	const has = (owner, name) =>
		reference.exports.some((one) => one.name === name && one.package === owner) ||
		(owner === '@kneadui/core' && name in reference.components);
	const { core, host } = surfaces;
	for (const name of [...core.exports, ...core.templates.exports])
		if (!has('@kneadui/core', name)) missing.push(`export ${name}`);
	for (const name of Object.values(host.exports).flat())
		if (!has('@kneadui/host', name)) missing.push(`export ${name} of @kneadui/host`);
	const parts = Object.values(reference.components);
	for (const key of ['dataKnead', 'dataPart'])
		for (const value of core[key])
			if (!parts.some((part) => part[key].includes(value))) missing.push(`${key} ${value}`);
	const tokens = new Set(reference.tokens.map((token) => token.name));
	for (const [name, next] of Object.entries(old.tokens)) {
		if (!tokens.has(name)) missing.push(`old token ${name}`);
		if (next && !tokens.has(next)) missing.push(`new token ${next}`);
	}
	for (const name of Object.keys(old.exports))
		if (!core.exports.includes(name)) missing.push(`old export ${name}`);
	return missing;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	if (process.argv[2] !== '--check')
		throw new Error('Usage: node scripts/knead-reference.mjs --check');
	const { version, components, exports, tokens } = readReference();
	console.log(
		`The built packages match their public surface: ${version}, ${Object.keys(components).length} components, ${exports.length} other exports, ${tokens.length} tokens.`
	);
}
