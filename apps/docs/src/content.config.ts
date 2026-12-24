import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({
			extend: z.object({
				// A part's group in the sidebar (scripts/knead-docs-pages.mjs lists them).
				group: z.string().optional(),
				// A guide's place among the guides.
				order: z.number().optional(),
				// What a prop is for, where the package has no comment on it: `size`, or `MenuItem.size`
				// on a page with several components.
				notes: z.record(z.string(), z.string()).optional()
			})
		})
	})
};
