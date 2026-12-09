import { assertEquals, assertThrows } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { parseCsv } from "./index.ts";

Deno.test("parseCsv handles quoted commas and escaped quotes", () => {
  assertEquals(parseCsv('id,name,notes\n1,"ACME, France","Dit ""prioritaire"""\n'), [
    { id: "1", name: "ACME, France", notes: 'Dit "prioritaire"' },
  ]);
});

Deno.test("parseCsv rejects unclosed quotes", () => {
  assertThrows(() => parseCsv('id,name\n1,"ACME'));
});
