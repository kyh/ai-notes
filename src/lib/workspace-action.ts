import { z } from "zod";

export const actionSchema = z.object({ id: z.string().min(1), mode: z.enum(["edit", "preview"]) });
export type WorkspaceAction = z.infer<typeof actionSchema>;

export const replacementSchema = z.object({ replacement: z.string() });
export const replacePassage = (
  body: string,
  range: { start: number; text: string },
  replacement: string,
) => {
  const end = range.start + range.text.length;
  if (!range.text || range.start < 0 || body.slice(range.start, end) !== range.text) {
    return null;
  }
  return body.slice(0, range.start) + replacement + body.slice(end);
};

export const librarySchema = z.object({
  query: z.string().describe("Text to search in titles and bodies. Empty clears the search."),
  tag: z.string().nullable().describe("Exact tag or null to remove the tag filter."),
});
export const themeSchema = z.object({ theme: z.enum(["light", "dark", "system"]) });
export const selectSchema = z.object({
  id: z.string(),
  passage: z.string().min(1).describe("Exact text to highlight in the note"),
  occurrence: z.number().int().min(1).describe("One-based occurrence of the passage"),
});

export const findPassage = (body: string, passage: string, occurrence: number) => {
  let start = 0;
  for (let n = 0; n < occurrence; n += 1) {
    const index = body.indexOf(passage, start);
    if (index === -1) {
      return null;
    }
    if (n === occurrence - 1) {
      return index;
    }
    start = index + passage.length;
  }
  return null;
};
