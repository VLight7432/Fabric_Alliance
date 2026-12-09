import { assertEquals } from "https://deno.land/std@0.177.0/testing/asserts.ts";
import { fetchWithTimeout, stableRequestId } from "./runtime.ts";

Deno.test("stableRequestId is deterministic", async () => {
  const first = await stableRequestId("odoo", [{ external_id: "1" }]);
  const second = await stableRequestId("odoo", [{ external_id: "1" }]);
  assertEquals(first, second);
});

Deno.test("fetchWithTimeout aborts a stalled request", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (_input, init) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      reject(error);
    });
  });
  try {
    await fetchWithTimeout("https://example.invalid", {}, 5).then(
      () => { throw new Error("request should have timed out"); },
      error => assertEquals(error.name, "AbortError"),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
