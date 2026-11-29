// Entry: loads game data and the session, draws the top bar and routes pages on the client.
// Routes: /  /b/<id>  /new  /edit/<id>  /u/<steamid>  /me  /reports (admins)  (anything else: 404 view).
// MY BUILDS is your own /u/<steamid> (the link others get); /me sends you there, or asks you to sign in.

import { h, mount } from "./dom.js";
import { api, loginUrl } from "./api.js";
import { loadGame, getGame } from "./game.js";
import { initTips, hideTip, closeModal, avatar, showLoading, errorState, button, confirmModal, feedback } from "./ui.js";
import { browsePage, browseFirst } from "./pages/browse.js";
import { buildPage, buildFirst } from "./pages/build.js";
import { editorPage } from "./pages/editor.js";
import { userPage, userFirst, mePage } from "./pages/user.js";
import { notFoundPage } from "./pages/notfound.js";
import { reportsPage } from "./pages/reports.js";

const app = document.getElementById("app");
const session = { me: undefined };
let renderToken = 0;
let guard = null; // () => true when the page has unsaved changes
let currentUrl = location.pathname + location.search;

// first(params, query): the API call the page starts with, so it can be asked for before the page runs (warm()).
const ROUTES = [
  { re: /^\/$/, page: browsePage, nav: "browse", first: browseFirst },
  { re: /^\/b\/([0-9A-Za-z]{1,32})\/?$/, page: buildPage, nav: "", first: buildFirst },
  { re: /^\/new\/?$/, page: editorPage, nav: "new" },
  { re: /^\/edit\/([0-9A-Za-z]{1,32})\/?$/, page: editorPage, nav: "" },
  { re: /^\/u\/([0-9]{1,20})\/?$/, page: userPage, nav: "", first: userFirst },
  { re: /^\/me\/?$/, page: mePage, nav: "me" },
  { re: /^\/reports\/?$/, page: reportsPage, nav: "" },
];

// ---------------------------------------------------------------- session and top bar

export function getMe() {
  return session.me || null;
}

// Asked once, when the script starts: in parallel with the game data, not after it.
let meReady = null;

function loadMe() {
  if (!meReady) {
    meReady = api.get("/api/me").catch(() => null).then((me) => {
      session.me = me;
      drawAccount();
      const { hit, params } = match(location.pathname);
      setNav(navOf(hit, params));
    });
  }
  return meReady;
}

function drawAccount() {
  const box = document.getElementById("account");
  const me = session.me;
  const mine = document.querySelector('[data-nav="me"]');
  if (mine) mine.setAttribute("href", me ? `/u/${me.steamId}` : "/me");
  if (me === undefined) return mount(box);
  if (!me) {
    const b = button("SIGN IN", {
      kind: "sec", size: "small", href: loginUrl(location.pathname + location.search), link: false,
      title: "Sign in through Steam",
    });
    b.querySelector(".lbl").appendChild(h("span.wide-text", { text: " WITH STEAM" }));
    return mount(box, b, signInMsg);
  }
  const menu = h("div.menu", { hidden: true, role: "menu" },
    h("a", { href: `/u/${me.steamId}`, "data-link": "", text: "MY BUILDS" }),
    h("a", { href: "/new", "data-link": "", text: "NEW BUILD" }),
    me.admin ? h("a", { href: "/reports", "data-link": "", text: "REPORTS" }) : null,
    h("button", { type: "button", text: "SIGN OUT", onclick: signOut }));
  const btn = h("button.user-btn", {
    type: "button", "aria-haspopup": "true",
    onclick: (e) => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    },
  }, avatar(me), h("span.user-name", { text: me.name }), h("span.caret"));
  mount(box, btn, menu);
}

document.addEventListener("click", () => {
  const m = document.querySelector("#account .menu");
  if (m) m.hidden = true;
});

async function signOut() {
  if (guard && guard() && !(await confirmModal("LEAVE THIS PAGE?", "You have unsaved changes. Sign out anyway?", "SIGN OUT"))) return;
  try {
    await api.post("/api/auth/logout", {});
  } catch {
    // the cookie may already be gone
  }
  guard = null;
  session.me = null;
  drawAccount();
  route();
}

export function setGuard(fn) {
  guard = fn;
}

function setNav(name) {
  for (const a of document.querySelectorAll("[data-nav]")) a.classList.toggle("on", a.dataset.nav === name);
}

// The top bar tab of a route: your own /u/<steamid> is MY BUILDS.
function navOf(hit, params) {
  if (!hit) return "";
  if (hit.page === userPage && session.me && params[0] === session.me.steamId) return "me";
  return hit.nav;
}

// ---------------------------------------------------------------- messages

// No pop-ups: a message stays next to the control it answers (ui.js feedback()).
// A failed Steam sign-in is answered under the SIGN IN button, until the next page.
const signInMsg = feedback("under");
// The result of an action that ends on another page ("Build published"): navigate(url, { note }) hands
// { text, ok } to that page as ctx.note, and the page shows it in its own message area.
let nextNote = null;

// ---------------------------------------------------------------- router

export async function navigate(url, { replace = false, note = null } = {}) {
  if (guard && guard()) {
    const leave = await confirmModal("LEAVE THIS PAGE?", "You have unsaved changes. They will be lost.", "LEAVE", "danger");
    if (!leave) return false;
  }
  guard = null;
  nextNote = note;
  signInMsg.clear();
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  route();
  return true;
}

// Changes the query of the current page without a new render (filters).
export function replaceQuery(search) {
  const url = location.pathname + (search ? "?" + search : "");
  history.replaceState(null, "", url);
  currentUrl = url;
}

function isCurrent(token) {
  return token === renderToken;
}

function match(path) {
  for (const r of ROUTES) {
    const m = path.match(r.re);
    if (m) return { hit: r, params: m.slice(1) };
  }
  return { hit: null, params: [] };
}

// Asks for the data a page starts with before the page runs: api.get() keeps the answer for it. Needs the game
// data (the browse filters are checked against it).
function warm(hit, params, query) {
  if (hit && hit.first && getGame()) api.get(hit.first(params, query)).catch(() => {});
}

async function route() {
  const token = ++renderToken;
  hideTip();
  closeModal();
  const note = nextNote;
  nextNote = null;
  currentUrl = location.pathname + location.search;
  const query = new URLSearchParams(location.search);
  const { hit, params } = match(location.pathname);
  setNav(navOf(hit, params));
  drawAccount();
  showLoading(app);
  const me = loadMe();
  try {
    await loadGame();
  } catch {
    if (!isCurrent(token)) return;
    mount(app, errorState("GAME DATA IS MISSING", "The site could not load its game data. Try again in a moment.",
      [button("RETRY", { onclick: () => route() })]));
    return;
  }
  if (!isCurrent(token)) return;
  if (session.me === undefined) {
    // The page needs the session to draw, but its data does not have to wait for it.
    warm(hit, params, query);
    if (hit?.page !== browsePage) {
      await me;
      if (!isCurrent(token)) return;
      setNav(navOf(hit, params));
    }
  }
  const ctx = {
    app, params, query, me: session.me || null, token,
    alive: () => isCurrent(token),
    navigate, setGuard, note, replaceQuery,
  };
  try {
    await (hit ? hit.page(ctx) : notFoundPage(ctx));
  } catch (e) {
    console.error(e);
    if (!isCurrent(token)) return;
    mount(app, errorState("SOMETHING BROKE", "This page could not be drawn. Try again.", [button("RETRY", { onclick: () => route() })]));
  }
  if (isCurrent(token)) app.focus({ preventScroll: true });
}

// Same-origin links go through the router; /api/ links (sign-in) are real page loads.
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest ? e.target.closest("a[href]") : null;
  if (!a || a.target || a.hasAttribute("download")) return;
  const href = a.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/")) return;
  e.preventDefault();
  if (href === location.pathname + location.search) return;
  navigate(href).then((moved) => {
    if (moved) window.scrollTo(0, 0);
  });
});

// A mouse press on a link asks for that page's data at once: the click that follows finds it on its way.
// Not for touch, where a press on a card is mostly the start of a scroll.
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse" || e.button !== 0) return;
  const a = e.target.closest ? e.target.closest("a[href]") : null;
  if (!a || a.target || a.hasAttribute("download")) return;
  const href = a.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/")) return;
  const url = new URL(href, location.origin);
  const { hit, params } = match(url.pathname);
  warm(hit, params, url.searchParams);
});

window.addEventListener("popstate", async () => {
  if (guard && guard()) {
    const back = location.pathname + location.search;
    history.pushState(null, "", currentUrl);
    const leave = await confirmModal("LEAVE THIS PAGE?", "You have unsaved changes. They will be lost.", "LEAVE", "danger");
    if (!leave) return;
    guard = null;
    history.replaceState(null, "", back);
  }
  route();
});

window.addEventListener("beforeunload", (e) => {
  if (guard && guard()) {
    e.preventDefault();
    e.returnValue = "";
  }
});

// ---------------------------------------------------------------- start

initTips();
loadGame().then((g) => {
  const v = document.getElementById("data-version");
  if (v && g.version) v.textContent = `Game data ${g.version}`;
}).catch(() => {});

const q = new URLSearchParams(location.search);
if (q.get("signin") === "failed") {
  signInMsg.say("Steam sign-in failed. Please try again.");
  q.delete("signin");
  const s = q.toString();
  history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
}
route();
