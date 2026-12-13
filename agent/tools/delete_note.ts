import { defineTool } from "eve/tools";

import { deleteNoteInputSchema, deleteNotePayloadSchema } from "../../src/lib/assistant-schemas";

export default defineTool({
  description:
    "Propose deletion of a note by id. The user must confirm in the dialog. Use the exact id from the notes context. Only call this when the user explicitly asks to delete or remove a note.",
  // Stateless: the client owns the notes and no-ops on unknown ids.
  execute: (input) => input,
  inputSchema: deleteNoteInputSchema,
  outputSchema: deleteNotePayloadSchema,
  toModelOutput: (output) => ({
    type: "text",
    value: `Requested user confirmation to delete note ${output.id}.`,
  }),
});
