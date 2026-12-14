import { z } from "zod";

import type { NotesState } from "./notes-store";

type Library = Pick<NotesState, "notes" | "query" | "tagFilter">;

export const visibleNotes = ({ notes, query, tagFilter }: Library) => {
  const q = query.trim().toLowerCase();
  return notes
    .filter((note) => tagFilter === null || note.tags.includes(tagFilter))
    .filter(
      (note) =>
        !q || note.title.toLowerCase().includes(q) || note.content.toLowerCase().includes(q),
    )
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

export const notesContextSchema = z.object({
  activeNoteId: z.string().nullable(),
  mode: z.enum(["edit", "preview"]),
  theme: z.string(),
  query: z.string(),
  tagFilter: z.string().nullable(),
  visibleIds: z.array(z.string()),
  selection: z.string().nullable(),
  notes: z.array(
    z.object({
      content: z.string().optional(),
      id: z.string(),
      snippet: z.string(),
      tags: z.array(z.string()),
      title: z.string(),
      updatedAt: z.string(),
    }),
  ),
  now: z.string(),
  timeZone: z.string(),
});

export type NotesContext = z.infer<typeof notesContextSchema>;

/** Broader access is an explicit, non-persisted choice for the current request. */
export const buildNotesContext = (
  state: NotesState,
  includeLibrary: boolean,
  theme: string,
): NotesContext => ({
  activeNoteId: state.activeNoteId,
  mode: state.mode,
  theme,
  query: state.query,
  tagFilter: state.tagFilter,
  visibleIds: visibleNotes(state).map((note) => note.id),
  selection: state.selection?.id === state.activeNoteId ? state.selection.text : null,
  notes: state.notes.map((note) => {
    const item: NotesContext["notes"][number] = {
      id: note.id,
      snippet: note.content.slice(0, 200),
      tags: note.tags,
      title: note.title,
      updatedAt: note.updatedAt,
    };
    if (includeLibrary || note.id === state.activeNoteId) {
      item.content = note.content;
    }
    return item;
  }),
  now: new Date().toISOString(),
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});
