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
test("API endpoints continue to serve requests without redirect loops", () => {
  for (const origin of ["https://dwarf-api.rodi.sh", "https://dwarfbuilds.pages.dev"]) {
    assert.equal(onRequest({request:new Request(origin + "/api/me"),next:()=>42}), 42);
  }
});
