import { assertEquals, assertThrows } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { extractBridgeMachines } from "./index.ts";

Deno.test("extractBridgeMachines accepts an envelope", () => {
  assertEquals(extractBridgeMachines({ machines: [{ external_machine_id: "M-1" }] }), [
    { external_machine_id: "M-1" },
  ]);
});

Deno.test("extractBridgeMachines rejects an invalid response", () => {
  assertThrows(() => extractBridgeMachines({ data: [] }));
});
