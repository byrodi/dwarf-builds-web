import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/_middleware.js";

test("old links keep the path and encoded build code", () => {
  for (const path of ["/", "/b/abc123", "/new?code=a%2Bb%2Fc%3D"]) {
    const response = onRequest({request: new Request("https://dwarfbuilds.pages.dev" + path)});
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), "https://dwarfbuilds.rodi.sh" + path);
  }
});
test("old API calls only redirect to the public home page", () => {
  for (const method of ["GET", "POST", "DELETE"]) {
    const request = new Request("https://dwarfbuilds.pages.dev/api/me?state=example", { method });
    const response = onRequest({ request });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), "https://dwarfbuilds.rodi.sh/");
  }
});

test("the current API reaches its handler", () => {
  const request = new Request("https://dwarf-api.rodi.sh/api/me");
  assert.equal(onRequest({ request, next: () => 42 }), 42);
});
