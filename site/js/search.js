// Site search: pages (title, description), section headings and glossary terms, in the reader's language.
// Opens from the header button, with "/" or with Ctrl/⌘ K. The heading index is generated (scripts/search-index.mjs)
// and loaded only when the search first opens.
import { h, $, $$, renderMath } from "./lib/ui.js";
import { LANG, t } from "./i18n.js";
import { GLOSSARY } from "./glossary.js";

/** Lower case, no accents, no TeX: "Barabási–Albert", "barabasi albert" and "$\langle k\rangle$" all compare plainly. */
export const fold = (s) => s.toLocaleLowerCase(LANG === "tr" ? "tr" : "en").replace(/ı/g, "i").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/\\[a-z]+|[$\\{}^_]/g, " ").replace(/[\u2013\u2014-]/g, " ").replace(/\s+/g, " ").trim();
export const termId = (term) => "term-" + term.toLowerCase().replace(/[^a-z0-9]+/g, "-");

let entries = null;
async function load(pages, href) {
  const { default: index } = await import("./search-index.js");
  const heads = index[LANG] || index.en;
  const out = [];
  for (const p of pages) {
    const title = t(p.title);
    out.push({ kind: "page", label: title, ctx: [t(p.part), p.book ? `§ ${p.book}` : "", t(p.desc || "")].filter(Boolean).join(" · "), href: href(p.id) });
    for (const [label, i] of heads[p.id] || []) out.push({ kind: "section", label, ctx: title, href: `${href(p.id)}#heading-${i}` });
  }
  for (const g of GLOSSARY) out.push({ kind: "term", label: g.term, ctx: g.def, href: `formulas.html#${termId(g.term)}` });
  for (const e of out) { e.fl = fold(e.label); e.fc = fold(e.ctx); }
  return out;
}

const WEIGHT = { page: 3, section: 2, term: 1 };
/** Every word of the query must occur; matches in the label (best at a word start) outrank matches in the context. */
export function rank(list, query) {
  const words = fold(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const scored = [];
  for (const e of list) {
    let s = 0;
    for (const w of words) {
      const i = e.fl.indexOf(w);
      // a long word also matches its stem, so "assortativity" finds "assortative" and "korelasyonu" finds "korelasyon"
      // in Turkish a final k, p, t softens before a vowel suffix: "eşik" must find "eşiği" (folded: esik, esigi)
      const soft = LANG === "tr" && /[kpt]$/.test(w) && w.length > 2 ? w.slice(0, -1) + { k: "g", p: "b", t: "d" }[w.at(-1)] : null;
      const stem = w.length > 6 ? w.slice(0, w.length - 3) : soft;
      if (i === 0 || (i > 0 && e.fl[i - 1] === " ")) s += 4;
      else if (i > 0) s += 2;
      else if (stem && e.fl.includes(stem)) s += 1.5;
      else if (e.kind === "page" && (e.fc.includes(w) || (stem && e.fc.includes(stem)))) s += 0.5;
      else { s = 0; break; }
    }
    if (!s) continue;
    if (e.fl.startsWith(words.join(" "))) s += 3;
    scored.push([s + WEIGHT[e.kind], e]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].label.length - b[1].label.length).slice(0, 40).map((x) => x[1]);
}

export function installSearch(pages, href) {
  const KIND = { page: t("Page"), section: t("Section"), term: t("Term") };
  const input = h("input", { type: "text", role: "searchbox", class: "search-input", placeholder: t("Search pages, sections and terms"), "aria-label": t("Search"), autocomplete: "off", spellcheck: "false" });
  const list = h("ol", { class: "search-results", role: "listbox" });
  const hint = h("div", { class: "search-hint" }, h("span", {}, h("kbd", {}, "↑"), h("kbd", {}, "↓"), " ", t("to move"), " · ", h("kbd", {}, "Enter"), " ", t("to open"), " · ", h("kbd", {}, "Esc"), " ", t("to close")));
  const dlg = h("dialog", { class: "search-dlg", "aria-label": t("Search") }, h("div", { class: "search-box" }, input, list, hint));
  document.body.append(dlg);
  let active = 0, shown = [];
  const paint = () => $$("a", list).forEach((a, i) => { a.classList.toggle("active", i === active); a.setAttribute("aria-selected", String(i === active)); });
  const render = () => {
    const q = input.value;
    shown = entries ? rank(entries, q) : [];
    active = 0;
    list.replaceChildren(...shown.map((e) => h("li", {}, h("a", { href: e.href, role: "option" },
      h("span", { class: `search-kind k-${e.kind}` }, KIND[e.kind]),
      h("span", { class: "search-text" }, h("span", { class: "search-label" }, e.label), h("span", { class: "search-ctx" }, e.ctx))))));
    if (q.trim() && !shown.length) list.append(h("li", { class: "search-empty" }, t("No results. Try fewer or shorter words.")));
    renderMath(list);
    paint();
  };
  input.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!shown.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length;
      paint();
      $$("a", list)[active]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      dlg.close();
      location.href = shown[active].href;
    }
  });
  list.addEventListener("click", (e) => { if (e.target.closest("a")) dlg.close(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  const open = async () => {
    if (dlg.open) return;
    dlg.showModal();
    input.select();
    if (!entries) { entries = await load(pages, href); render(); }
  };
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); open(); return; }
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    open();
  });
  return open;
}
