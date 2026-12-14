import { defineTool } from "eve/tools";
import { actionSchema } from "../../src/lib/workspace-action";

export default defineTool({
  description:
    "open an existing note for editing or Markdown preview. The next turn will include its full content.",
  inputSchema: actionSchema,
  outputSchema: actionSchema,
  execute: (input) => input,
  toModelOutput: () => ({
    type: "text",
    value: "Requested in the interface. Any approval is pending user review.",
  }),
});
