import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import type { MessageStreamEvent } from "@/lib/tool-stream";

import { createNoteTurn } from "@/lib/note-turn";
import { buildNotesContext } from "@/lib/notes-context";
import type { Note } from "@/lib/note-schema";
import { useNotesStore } from "@/lib/notes-store";

const note = (overrides: Partial<Note> = {}): Note => ({
  content: "- shipped the bridge",
  createdAt: "2026-01-01T00:00:00.000Z",
  id: "note-1",
  tags: ["work"],
  title: "Standup",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const seedStore = (notes: Note[], activeNoteId: string | null = null) => {
  useNotesStore.setState({ ...useNotesStore.getInitialState(), activeNoteId, notes, seeded: true });
};

type ActionResultEvent = Extract<MessageStreamEvent, { type: "action.result" }>;
type ToolResult = Extract<ActionResultEvent["data"]["result"], { kind: "tool-result" }>;

const toolResult = (toolName: string, output: ToolResult["output"]): MessageStreamEvent => ({
  data: {
    result: { callId: "call-1", kind: "tool-result", output, toolName },
    sequence: 1,
    status: "completed",
    stepIndex: 0,
    turnId: "turn-1",
  },
  meta: { at: "2026-01-01T00:00:00.000Z", id: "event-1" },
  type: "action.result",
});

/** Mirrors the chat panel: the store is re-read for every streamed event. */
const context = (full = false) => buildNotesContext(useNotesStore.getState(), full, "light");
const start = () => createNoteTurn(context(), () => assert.fail("unexpected theme change"));
const stream = (...events: MessageStreamEvent[]) => events.map(start());

beforeEach(() => {
  seedStore([]);
});

describe("insertNote", () => {
  test("puts the new note first and makes it active", () => {
    seedStore([note({ id: "old" })], "old");

    useNotesStore.getState().insertNote(note({ id: "new", title: "New" }));

    const { notes, activeNoteId } = useNotesStore.getState();
    assert.deepEqual(
      notes.map((n) => n.id),
      ["new", "old"],
    );
    assert.equal(activeNoteId, "new");
  });

  test("replaces a note of the same id rather than duplicating it", () => {
    seedStore([note({ id: "note-1", title: "First draft" })]);

    useNotesStore.getState().insertNote(note({ id: "note-1", title: "Second draft" }));

    const { notes } = useNotesStore.getState();
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.title, "Second draft");
  });
});

describe("updateNote", () => {
  test("applies the patch, bumps updatedAt, and keeps everything else", () => {
    seedStore([note()]);

    useNotesStore.getState().updateNote("note-1", { tags: ["work", "urgent"] });

    const [updated] = useNotesStore.getState().notes;
    assert.deepEqual(updated?.tags, ["work", "urgent"]);
    assert.equal(updated?.title, "Standup");
    assert.equal(updated?.content, "- shipped the bridge");
    assert.equal(updated?.createdAt, "2026-01-01T00:00:00.000Z");
    assert.notEqual(updated?.updatedAt, "2026-01-01T00:00:00.000Z");
  });

  test("leaves every other note untouched", () => {
    const untouched = note({ id: "note-2", title: "Other" });
    seedStore([note(), untouched]);

    useNotesStore.getState().updateNote("note-1", { title: "Renamed" });

    assert.deepEqual(useNotesStore.getState().notes[1], untouched);
  });

  test("is a no-op for an id the store does not hold", () => {
    const before = [note()];
    seedStore(before);

    useNotesStore.getState().updateNote("missing", { title: "Renamed" });

    assert.deepEqual(useNotesStore.getState().notes, before);
  });
});

describe("deleteNote", () => {
  test("clears the active note when it is the one being deleted", () => {
    seedStore([note()], "note-1");

    useNotesStore.getState().deleteNote("note-1");

    assert.deepEqual(useNotesStore.getState().notes, []);
    assert.equal(useNotesStore.getState().activeNoteId, null);
  });

  test("leaves a different active note selected", () => {
    seedStore([note(), note({ id: "note-2" })], "note-2");

    useNotesStore.getState().deleteNote("note-1");

    assert.equal(useNotesStore.getState().activeNoteId, "note-2");
  });
});

describe("seed", () => {
  test("adds the demo notes once and marks the store seeded", () => {
    useNotesStore.getState().seed();
    const seeded = useNotesStore.getState().notes.length;
    assert.ok(seeded > 0);

    useNotesStore.getState().seed();

    assert.equal(useNotesStore.getState().notes.length, seeded);
    assert.equal(useNotesStore.getState().seeded, true);
  });

  test("keeps the notes the user already had, and selects one", () => {
    seedStore([note({ id: "mine" })]);

    useNotesStore.getState().seed();

    const { notes, activeNoteId } = useNotesStore.getState();
    assert.ok(notes.some((n) => n.id === "mine"));
    assert.equal(activeNoteId, "mine");
  });
});

describe("streaming tool results into the store", () => {
  test("a create-then-update turn lands as one note carrying both changes", () => {
    const created = note({ id: "note-7", tags: [], title: "Meeting" });

    const notifications = stream(
      toolResult("create_note", { note: created }),
      toolResult("update_note", { id: "note-7", tags: ["meeting"] }),
    );

    const { notes } = useNotesStore.getState();
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.title, "Meeting");
    assert.deepEqual(notes[0]?.tags, ["meeting"]);
    assert.deepEqual(notifications, [
      { message: 'Created "Meeting"', tone: "success" },
      { message: 'Updated "Meeting"', tone: "success" },
    ]);
  });

  test("a stream cut short keeps the mutations that already landed", () => {
    const created = note({ id: "note-7", tags: [], title: "Meeting" });

    stream(toolResult("create_note", { note: created }));
    // The turn aborts here: the follow-up update_note result never arrives.

    const { notes, activeNoteId } = useNotesStore.getState();
    assert.deepEqual(
      notes.map((n) => n.id),
      ["note-7"],
    );
    assert.equal(activeNoteId, "note-7");
  });

  test("a replayed event settles to one note instead of two", () => {
    const created = note({ id: "note-7", title: "Meeting" });
    const event = toolResult("create_note", { note: created });

    stream(event, event);

    assert.equal(useNotesStore.getState().notes.length, 1);
  });

  test("an unparseable payload leaves the store exactly as it was", () => {
    const before = [note()];
    seedStore(before, "note-1");

    const notifications = stream(toolResult("update_note", { id: 42 }));

    assert.deepEqual(useNotesStore.getState().notes, before);
    assert.deepEqual(notifications, [null]);
  });

  test("deleting the active note through the stream clears the selection", () => {
    seedStore([note(), note({ id: "note-2", title: "Other" })], "note-1");

    const notifications = stream(toolResult("delete_note", { id: "note-1" }));

    const state = useNotesStore.getState();
    const [requested] = state.reviewDeletes;
    assert.ok(requested);
    assert.equal(state.notes.length, 2);
    assert.equal(state.finishDelete(requested, true), "deleted");
    assert.deepEqual(
      useNotesStore.getState().notes.map((n) => n.id),
      ["note-2"],
    );
    assert.equal(useNotesStore.getState().activeNoteId, null);
    assert.deepEqual(notifications, [null]);
  });

  test("an update aimed at a note the user just deleted surfaces as an error", () => {
    seedStore([note()], "note-1");

    const apply = start();
    useNotesStore.getState().deleteNote("note-1");
    const notifications = [apply(toolResult("update_note", { id: "note-1", title: "Renamed" }))];

    assert.deepEqual(useNotesStore.getState().notes, []);
    assert.deepEqual(notifications, [
      { message: "The assistant tried to update a note that no longer exists", tone: "error" },
    ]);
  });
});

describe("workspace parity", () => {
  test("keeps the payload JSON-safe and requires full context for cross-note rewrites", () => {
    seedStore([note(), note({ id: "other" })], "note-1");
    const minimal = context();
    const serialized = JSON.stringify(minimal);
    assert.deepEqual(minimal, JSON.parse(serialized));
    assert.equal(minimal.notes[1]?.content, undefined);
    const edit = toolResult("update_note", { id: "other", content: "new" });
    assert.equal(start()(edit)?.tone, "error");
    const full = context(true);
    assert.equal(full.notes[1]?.content, note().content);
    assert.equal(createNoteTurn(full, () => assert.fail())(edit)?.tone, "success");
    assert.equal(useNotesStore.getState().notes[1]?.content, "new");
  });
  test("filter, preview, select text, change theme and reset filters", () => {
    seedStore([note(), note({ id: "other", tags: [] })], "other");
    const themes: string[] = [];
    const apply = createNoteTurn(context(), (theme) => themes.push(theme));
    apply(toolResult("filter_notes", { query: "SHIP", tag: "work" }));
    assert.deepEqual(context().visibleIds, ["note-1"]);
    apply(toolResult("open_note", { id: "note-1", mode: "preview" }));
    assert.equal(context().mode, "preview");
    assert.equal(context().activeNoteId, "note-1");
    apply(toolResult("select_passage", { id: "note-1", passage: "shipped", occurrence: 1 }));
    assert.equal(context().selection, "shipped");
    assert.equal(context().mode, "edit");
    apply(toolResult("set_theme", { theme: "dark" }));
    apply(toolResult("set_theme", { theme: "invalid" }));
    assert.deepEqual(themes, ["dark"]);
    apply(toolResult("filter_notes", { query: "", tag: null }));
    assert.equal(context().visibleIds.length, 2);
  });
  test("scoped edits reject full replacements and cannot be replayed", () => {
    seedStore([note()], "note-1");
    useNotesStore.setState({ selection: { id: "note-1", start: 2, text: "shipped" } });
    const apply = start();
    assert.equal(
      apply(toolResult("update_note", { id: "note-1", content: "whole" }))?.tone,
      "error",
    );
    apply(toolResult("replace_passage", { replacement: "built" }));
    apply(toolResult("replace_passage", { replacement: "second" }));
    assert.equal(context().notes[0]?.content, "- built the bridge");
    assert.equal(context().selection, null);
  });
  test("a passage rewrite can be followed by a title and tag edit in the same turn", () => {
    seedStore([note()], "note-1");
    useNotesStore.setState({ selection: { id: "note-1", start: 2, text: "shipped" } });
    const apply = start();
    assert.equal(apply(toolResult("replace_passage", { replacement: "built" }))?.tone, "success");
    assert.equal(
      apply(toolResult("update_note", { id: "note-1", title: "Launch", tags: ["done"] }))?.tone,
      "success",
    );
    const [updated] = context().notes;
    assert.equal(updated?.content, "- built the bridge");
    assert.equal(updated?.title, "Launch");
    assert.deepEqual(updated?.tags, ["done"]);
    useNotesStore.getState().updateNote("note-1", { title: "Mine" });
    assert.equal(apply(toolResult("update_note", { id: "note-1", title: "Other" }))?.tone, "error");
    assert.equal(context().notes[0]?.title, "Mine");
  });
  test("never overwrites a concurrent edit or confirms a stale delete", () => {
    const original = note();
    seedStore([original], original.id);
    const apply = start();
    apply(toolResult("delete_note", { id: original.id }));
    useNotesStore.getState().updateNote(original.id, { content: "keep mine" });
    assert.equal(
      apply(toolResult("update_note", { id: original.id, content: "other" }))?.tone,
      "error",
    );
    assert.equal(useNotesStore.getState().finishDelete(original, true), "stale");
    assert.equal(context().notes[0]?.content, "keep mine");
  });
});
