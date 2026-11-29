import assert from "node:assert/strict";
import test from "node:test";

import { nextStopId } from "./stop-id.ts";

test("first added stop is NEW1", () => {
  assert.equal(nextStopId([{ id: "63_3564" }, { id: "64_0" }]), "NEW1");
});

test("an id freed by a delete is not reused while a higher one exists", () => {
  assert.equal(nextStopId([{ id: "63_3564" }, { id: "NEW2" }]), "NEW3");
});
