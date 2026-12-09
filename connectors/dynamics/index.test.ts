import { assertEquals, assertThrows } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { extractODataPage } from "./index.ts";

Deno.test("extractODataPage extracts records and next link", () => {
  assertEquals(extractODataPage({
    value: [{ accountid: "A-1" }],
    "@odata.nextLink": "https://dynamics.example/next",
  }), {
    records: [{ accountid: "A-1" }],
    nextLink: "https://dynamics.example/next",
  });
});

Deno.test("extractODataPage rejects non-OData responses", () => {
  assertThrows(() => extractODataPage({ data: [] }));
});
