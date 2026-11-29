// Keep links from older mod versions and shared builds working after the domain move.
export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname !== "dwarfbuilds.pages.dev" || !["GET", "HEAD"].includes(request.method)) return next();
  if (url.pathname === "/api/auth/login") {
    url.hostname = "dwarf-api.rodi.sh";
  } else if (url.pathname.startsWith("/api/")) {
    return next();
  } else {
    url.hostname = "dwarfbuilds.rodi.sh";
  }
  url.protocol = "https:";
  return Response.redirect(url.href, 308);
}
