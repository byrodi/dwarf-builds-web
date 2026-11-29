// Materialize entry pages for published builds. A new build can also open
// immediately through the SPA in 404.html, before the next deployment.
import { copyFile, mkdir } from "node:fs/promises";

const routes = new Set(["new", "me", "reports"]);
for (let page = 1; ; page++) {
  const response = await fetch("https://dwarf-api.rodi.sh/api/builds?sort=new&page=" + page, {
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("Cannot list public builds: " + response.status);
  const result = await response.json();
  for (const build of result.builds) {
    if (!/^[a-zA-Z0-9]{1,32}$/.test(build.id)) throw new Error("Unexpected build ID");
    routes.add("b/" + build.id);
    routes.add("edit/" + build.id);
  }
  if (!result.hasMore) break;
}
for (const path of routes) {
  await mkdir("website/" + path, {recursive:true});
  await copyFile("website/index.html", "website/" + path + "/index.html");
}
