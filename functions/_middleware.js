// Only public navigation survives on the old hostname. Never forward an API
// request body or a Steam callback query to the static website.
export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname !== "dwarfbuilds.pages.dev") return next();

  const navigation = request.method === "GET" || request.method === "HEAD";
  if (!navigation || url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return Response.redirect("https://dwarfbuilds.rodi.sh/", 303);
  }
  url.hostname = "dwarfbuilds.rodi.sh";
  url.protocol = "https:";
  return Response.redirect(url.href, 308);
}
