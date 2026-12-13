import { defineTool } from "eve/tools";

import { themeSchema } from "../../src/lib/workspace-action";

export default defineTool({
  description: "Set the appearance of the notes workspace.",
  inputSchema: themeSchema,
  outputSchema: themeSchema,
  execute: (input) => input,
});
