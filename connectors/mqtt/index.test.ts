import { assertEquals, assertThrows } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { normalizeMachineMessage } from "./normalize.ts";

Deno.test("normalizeMachineMessage maps a machine status", () => {
  assertEquals(normalizeMachineMessage({
    external_machine_id: "M-1",
    status: "available",
  }).availability, "immediate");
});

Deno.test("normalizeMachineMessage rejects incomplete telemetry", () => {
  assertThrows(() => normalizeMachineMessage({ status: "busy" }));
});
