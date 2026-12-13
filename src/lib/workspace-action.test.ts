import assert from "node:assert/strict";
import { test } from "node:test";

import { replacePassage } from "./workspace-action";

test("a selection edit replaces only the designated occurrence and skips stale content", () => {
  const range = { start: 5, text: "ship" };
  assert.equal(replacePassage("ship ship now", range, "launch"), "ship launch now");
  assert.equal(replacePassage("ship later", range, "launch"), null);
});
