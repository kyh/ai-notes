import { defineTool } from "eve/tools";
import { replacementSchema } from "../../src/lib/workspace-action";

export default defineTool({
  description:
    "Replace only the current text selection. Supply the replacement Markdown without the surrounding note.",
  inputSchema: replacementSchema,
  outputSchema: replacementSchema,
  execute: (input) => input,
});
