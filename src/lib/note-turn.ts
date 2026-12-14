import { resolveToolResult } from "@/lib/chat-bridge";
import type { Notification } from "@/lib/chat-bridge";
import type { NotesContext } from "@/lib/notes-context";
import type { NotePatch } from "@/lib/notes-store";
import { useNotesStore } from "@/lib/notes-store";
import type { MessageStreamEvent } from "@/lib/tool-stream";
import {
  actionSchema,
  findPassage,
  librarySchema,
  replacePassage,
  replacementSchema,
  selectSchema,
  themeSchema,
} from "@/lib/workspace-action";

const problem = (message: string): Notification => ({ message, tone: "error" });
const success = (message: string): Notification => ({ message, tone: "success" });
const stale = () => problem("The note changed during this request. Review it and try again.");

const showWorkspace = (
  result: Extract<MessageStreamEvent, { type: "action.result" }>["data"]["result"],
  setTheme: (theme: string) => void,
): Notification | null => {
  const state = useNotesStore.getState();
  switch (result.toolName) {
    case "open_note": {
      const parsed = actionSchema.safeParse(result.output);
      if (!parsed.success) {
        return null;
      }
      const note = state.notes.find((item) => item.id === parsed.data.id);
      if (!note) {
        return problem("This note is no longer available.");
      }
      useNotesStore.setState({
        activeNoteId: note.id,
        libraryOpen: false,
        mode: parsed.data.mode,
        selection: null,
      });
      return success(`Opened “${note.title}”`);
    }
    case "select_passage": {
      const parsed = selectSchema.safeParse(result.output);
      if (!parsed.success) {
        return null;
      }
      const { id, passage, occurrence } = parsed.data;
      const note = state.notes.find((item) => item.id === id);
      const start = note ? findPassage(note.content, passage, occurrence) : null;
      if (start === null) {
        return problem("Couldn't find the passage in the current note.");
      }
      useNotesStore.setState({
        activeNoteId: id,
        libraryOpen: false,
        mode: "edit",
        selection: { id, start, text: passage, focus: true },
      });
      return success("Selected passage");
    }
    case "filter_notes": {
      const parsed = librarySchema.safeParse(result.output);
      if (!parsed.success) {
        return null;
      }
      const { query, tag } = parsed.data;
      useNotesStore.setState({ query, tagFilter: tag, libraryOpen: true });
      return success(query || tag ? "Filtered notes" : "Cleared filters");
    }
    case "set_theme": {
      const parsed = themeSchema.safeParse(result.output);
      if (!parsed.success) {
        return null;
      }
      setTheme(parsed.data.theme);
      return success("Changed theme");
    }
    default: {
      return null;
    }
  }
};

/** Capture immutable snapshots for one accepted turn. Store identity changes on
 * edits, so a slow response cannot overwrite a user's newer version. */
export const createNoteTurn = (context: NotesContext, setTheme: (theme: string) => void) => {
  const snapshot = useNotesStore.getState();
  const expected = new Map(snapshot.notes.map((note) => [note.id, note]));
  const applyPatch = (id: string, patch: NotePatch) => {
    useNotesStore.getState().updateNote(id, patch);
    const updated = useNotesStore.getState().notes.find((item) => item.id === id);
    if (updated) {
      expected.set(id, updated);
    }
  };
  const readable = new Set(
    context.notes.flatMap((note) => (note.content === undefined ? [] : [note.id])),
  );
  const selection = snapshot.selection?.id === context.activeNoteId ? snapshot.selection : null;
  let replaced = false;
  const replace = (event: Extract<MessageStreamEvent, { type: "action.result" }>) => {
    const parsed = replacementSchema.safeParse(event.data.result.output);
    if (!selection || replaced || !parsed.success) {
      return null;
    }
    const state = useNotesStore.getState();
    const note = state.notes.find((item) => item.id === selection.id);
    if (!note || note !== expected.get(selection.id)) {
      return stale();
    }
    const content = replacePassage(note.content, selection, parsed.data.replacement);
    if (content === null) {
      return stale();
    }
    replaced = true;
    applyPatch(note.id, { content });
    return success("Updated selection");
  };
  const apply = (event: MessageStreamEvent): Notification | null => {
    if (
      event.type !== "action.result" ||
      event.data.status !== "completed" ||
      event.data.result.isError
    ) {
      return null;
    }
    const { result } = event.data;
    if (result.toolName === "replace_passage") {
      return replace(event);
    }
    const state = useNotesStore.getState();
    const outcome = resolveToolResult(event, state.notes);
    switch (outcome.kind) {
      case "none": {
        return showWorkspace(result, setTheme);
      }
      case "error": {
        return problem(outcome.message);
      }
      case "insert": {
        if (state.notes.some((item) => item.id === outcome.note.id)) {
          return null;
        }
        state.insertNote(outcome.note);
        expected.set(outcome.note.id, outcome.note);
        readable.add(outcome.note.id);
        return success(outcome.message);
      }
      case "delete": {
        const note = expected.get(outcome.id);
        if (!note || !state.notes.includes(note)) {
          return stale();
        }
        if (!state.reviewDeletes.includes(note)) {
          useNotesStore.setState({ reviewDeletes: [...state.reviewDeletes, note] });
        }
        return null;
      }
      case "update": {
        if (outcome.patch.content !== undefined) {
          if (selection) {
            return problem(
              "Only the selected passage can be rewritten. Clear the selection to edit a whole note.",
            );
          }
          if (!readable.has(outcome.id)) {
            return problem("Open the note or include the full library to edit its text.");
          }
        }
        const note = expected.get(outcome.id);
        if (!note || !state.notes.includes(note)) {
          return stale();
        }
        applyPatch(outcome.id, outcome.patch);
        return success(outcome.message);
      }
      default: {
        return null;
      }
    }
  };
  return apply;
};
