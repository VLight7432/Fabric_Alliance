import { assertEquals, assertThrows } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { extractSapPage } from "./index.ts";

Deno.test("extractSapPage supports OData v4 and v2 envelopes", () => {
  assertEquals(extractSapPage({ value: [{ BusinessPartner: "BP-1" }] }), {
    records: [{ BusinessPartner: "BP-1" }],
    nextLink: null,
  });
  assertEquals(extractSapPage({ d: { results: [{ CardCode: "C-1" }], __next: "https://sap.example/next" } }), {
    records: [{ CardCode: "C-1" }],
    nextLink: "https://sap.example/next",
  });
});

Deno.test("extractSapPage rejects an unknown response shape", () => {
  assertThrows(() => extractSapPage({ data: [] }));
});
