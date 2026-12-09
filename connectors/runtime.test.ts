import { assertEquals } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { stableRequestId } from "./runtime.ts";

Deno.test("stableRequestId is deterministic", async () => {
  const first = await stableRequestId("odoo", [{ external_id: "1" }]);
  const second = await stableRequestId("odoo", [{ external_id: "1" }]);
  assertEquals(first, second);
});
