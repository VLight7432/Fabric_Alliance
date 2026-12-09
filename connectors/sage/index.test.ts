import { assertEquals, assertThrows } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { extractRecords } from "./index.ts";

Deno.test("extractRecords accepts common Sage collection envelopes", () => {
  assertEquals(extractRecords({ data: [{ id: "C-1" }] }), [{ id: "C-1" }]);
  assertEquals(extractRecords([{ id: "C-2" }]), [{ id: "C-2" }]);
});

Deno.test("extractRecords rejects an unknown response shape", () => {
  assertThrows(() => extractRecords({ value: "invalid" }));
});
