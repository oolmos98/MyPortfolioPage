import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const wiki = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/wiki" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    order: z.number().int(),
    featured: z.boolean().default(false),
    featuredOrder: z.number().int().optional(),
    featuredTitle: z.string().optional(),
    featuredSummary: z.string().optional(),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { wiki };
