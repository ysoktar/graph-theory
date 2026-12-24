// Reading progress, kept in this browser only: which quizzes of each page were answered correctly, and the last
// page read. The side menu ticks finished pages; the home page offers to continue where the reader stopped.
import { h, $$ } from "./lib/ui.js";
import { t } from "./i18n.js";

const KEY = "gth-progress", LAST = "gth-last";
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: progress is not kept */ } };

/** page id → { d: indices of the quizzes answered correctly, n: number of quizzes on the page } */
const progress = (() => { try { const p = JSON.parse(get(KEY)); return p && typeof p === "object" ? p : {}; } catch { return {}; } })();
const save = () => put(KEY, JSON.stringify(progress));

export const pageDone = (id) => { const r = progress[id]; return !!r && r.n > 0 && r.d.length >= r.n; };
export const doneMark = () => h("span", { class: "nav-done", title: t("All quizzes on this page answered correctly"), "aria-label": t("done") }, "✓");

/** Remember quiz answers on a reading page (not on the home page or the study guides, whose practice sets are random). */
export function trackPage(id, content) {
  if (!id || id === "index" || id.startsWith("exam-")) return;
  put(LAST, id);
  const quizzes = $$(".quiz", content);
  if (!quizzes.length) return;
  const rec = (progress[id] ||= { d: [], n: 0 });
  rec.n = quizzes.length;
  rec.d = rec.d.filter((i) => i < rec.n);
  save();
  for (const i of rec.d) quizzes[i].querySelector(".quiz-label")?.append(h("span", { class: "quiz-prev" }, "✓ " + t("answered correctly before")));
  content.addEventListener("quizanswer", (e) => {
    const i = quizzes.indexOf(e.target.closest(".quiz"));
    if (!e.detail.correct || i < 0 || rec.d.includes(i)) return;
    rec.d.push(i);
    save();
    if (pageDone(id)) {
      const a = document.querySelector(".sidebar a[aria-current] > span");
      if (a && !a.querySelector(".nav-done")) a.append(doneMark());
    }
  });
}

/** Home page: "continue where you left off", with a count of what is done. */
export function resumeCard(pageInfo, href) {
  const last = pageInfo(get(LAST) || "");
  const ids = Object.keys(progress).filter((id) => pageInfo(id));
  const answered = ids.reduce((s, id) => s + progress[id].d.length, 0);
  const done = ids.filter(pageDone).length;
  if (!last && !answered) return null;
  const reset = h("button", { type: "button", class: "linklike" }, t("Reset progress"));
  reset.addEventListener("click", () => {
    if (!confirm(t("Forget which quizzes you answered and where you stopped?"))) return;
    try { localStorage.removeItem(KEY); localStorage.removeItem(LAST); } catch { /* nothing kept */ }
    card.remove();
  });
  const card = h("div", { class: "resume" },
    last ? h("a", { class: "btn primary", href: href(last.id) }, t("Continue:") + " " + t(last.title) + " →") : null,
    answered === 0 ? null : h("span", { class: "resume-stats" }, t(answered === 1 ? "1 quiz answered correctly" : `${answered} quizzes answered correctly`) + " · " + t(done === 1 ? "1 page complete" : `${done} pages complete`)),
    reset);
  return card;
}
