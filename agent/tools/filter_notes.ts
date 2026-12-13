import { defineTool } from "eve/tools";

import { librarySchema } from "../../src/lib/workspace-action";

export default defineTool({
  description:
    "Show notes matching the requested search text and tag, or clear filters. Does not modify the notes.",
  inputSchema: librarySchema,
  outputSchema: librarySchema,
  execute: (input) => input,
});
