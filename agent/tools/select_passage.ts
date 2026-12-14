import { defineTool } from "eve/tools";

import { selectSchema } from "../../src/lib/workspace-action";

export default defineTool({
  description: "Open a note and highlight an exact passage for the user in the editor.",
  inputSchema: selectSchema,
  outputSchema: selectSchema,
  execute: (input) => input,
});
