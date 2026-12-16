import { entryLimits } from "../domain/entry.ts";
import { el, render } from "./element.ts";

const name = "__SKIN_NAME__";

function introduction() {
  return el("main", { class: "frame" },
    el("section", { class: "cover", "aria-labelledby": "welcome-title" },
      el("h1", { id: "welcome-title" }, "Your reading journal"),
      el("p", {}, "Save a book and a thought in ChatGPT. Open your private journal to revisit your notes or make a correction."),
      el("a", { class: "button primary", href: "/journal", target: "_top" }, "Open my journal"),
    ),
  );
}

function toolbar() {
  return el("div", { class: "toolbar", id: "toolbar", hidden: true },
    el("div", { class: "period" },
      el("button", { id: "previous", type: "button", "aria-label": "Previous month" }, "‹"),
      el("input", {
        id: "period", type: "month", "aria-label": "Journal month",
        min: "1000-01", max: "9999-12", required: true,
      }),
      el("button", { id: "next", type: "button", "aria-label": "Next month" }, "›"),
    ),
    el("button", { type: "button", class: "primary", id: "new", disabled: true }, "Add entry"),
  );
}

function journal() {
  return el("main", { class: "frame journal" },
    el("div", { class: "lead" }, el("h1", {}, "My journal"), toolbar()),
    el("div", { class: "log" },
      el("p", { class: "status", id: "status", role: "status" }, "Loading journal…"),
      el("button", { type: "button", id: "retry", hidden: true }, "Try again"),
      el("a", {
        class: "button primary", id: "sign-in", target: "_top", hidden: true,
        href: "/signin-with-chatgpt?return_to=%2Fjournal",
      }, "Sign in with ChatGPT"),
      el("section", { id: "empty", class: "empty", hidden: true },
        el("h2", {}, "No entries this month"),
        el("p", {}, "Add a book here or ask ChatGPT to save a reading note."),
      ),
      el("ul", { id: "entries", class: "entries", "aria-label": "Reading entries" }),
    ),
  );
}

function editor() {
  return el("dialog", { id: "editor", "aria-labelledby": "editor-title" },
    el("form", { id: "entry-form" },
      el("h2", { id: "editor-title" }, "New entry"),
      el("label", { for: "book" }, "Book title"),
      el("input", { id: "book", maxlength: entryLimits.title, required: true, autofocus: true }),
      el("label", { for: "day" }, "Date"),
      el("input", { id: "day", type: "date", min: "1000-01-01", max: "9999-12-31", required: true }),
      el("label", { for: "note" }, "Reading note ", el("span", {}, "(optional)")),
      el("textarea", { id: "note", rows: 4, maxlength: entryLimits.note }),
      el("p", { id: "save-status", class: "message", role: "status" }),
      el("div", { class: "actions" },
        el("button", { type: "button", id: "cancel" }, "Cancel"),
        el("button", { type: "submit", class: "primary", id: "save" }, "Save entry"),
      ),
    ),
  );
}

// Generate both static documents at build time. The introduction works without JavaScript.
function page(view: "home" | "journal") {
  const privatePage = view === "journal";
  const head = el("head", {},
    el("meta", { charset: "utf-8" }),
    el("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }),
    el("meta", { name: "theme-color", content: "#f9f7f0" }),
    el("title", {}, privatePage ? "My journal · " + name : name),
    el("link", { rel: "stylesheet", href: "/styles.css" }),
    ...(privatePage ? [el("script", { type: "module", src: "/journal.js" })] : []),
  );
  const signOut = el("a", {
    class: "plain", id: "sign-out", target: "_top", hidden: true,
    href: "/signout-with-chatgpt?return_to=%2F",
  }, "Sign out");
  const header = el("header", { class: "masthead" },
    el("div", { class: "frame header-row" },
      el("span", { class: "brand" }, name),
      ...(privatePage ? [signOut] : []),
    ),
  );
  const body = el("body", {}, header, ...(privatePage ? [journal(), editor()] : [introduction()]));
  return "<!doctype html>\n" + render(el("html", { lang: "en" }, head, body));
}

export const pages = {
  "/home.html": ["text/html; charset=utf-8", page("home")],
  "/journal.html": ["text/html; charset=utf-8", page("journal")],
} as const;
