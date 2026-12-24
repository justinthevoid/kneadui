// Node runs core's tests on its TypeScript sources as they are, and those import a sibling by the
// `.js` name it has once built. This resolves such an import to the `.ts` source beside it when no
// `.js` file is there. Loaded with `--import` by the test scripts of core and @kneadui/host.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
	resolve(specifier, context, nextResolve) {
		const parent = context.parentURL;
		if (/^\.\.?\//.test(specifier) && specifier.endsWith('.js') && parent?.endsWith('.ts')) {
			if (!existsSync(fileURLToPath(new URL(specifier, parent)))) {
				const source = new URL(`${specifier.slice(0, -3)}.ts`, parent);
				if (existsSync(fileURLToPath(source))) return nextResolve(source.href, context);
			}
		}
		return nextResolve(specifier, context);
	}
});
