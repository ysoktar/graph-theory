import "../layout.js";
import { t as tl } from "../i18n.js";
import { h, figure, segmented, stats } from "../lib/ui.js";

// The six-node graph of the CS224W slides: A–B, A–C, A–D, B–C, C–E, C–F, E–F.
const NAMES = ["A", "B", "C", "D", "E", "F"];
const EDGES = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 4], [2, 5], [4, 5]];
const POS = [[70, 70], [40, 165], [150, 135], [165, 30], [255, 205], [230, 85]];
const ADJ = NAMES.map((_, v) => EDGES.filter((e) => e.includes(v)).map((e) => (e[0] === v ? e[1] : e[0])).sort());
const SVGNS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, text) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
const HOP = ["var(--s1)", "var(--s3)", "var(--s4)", "var(--s2)"];

function hops(src) {
  const d = NAMES.map(() => Infinity);
  d[src] = 0;
  const q = [src];
  while (q.length) { const v = q.shift(); for (const u of ADJ[v]) if (d[u] === Infinity) { d[u] = d[v] + 1; q.push(u); } }
  return d;
}

/** Unrolled computation tree: the target at depth 0, each node's children are its neighbours. */
function tree(v, K) {
  const node = { v, kids: [] };
  if (K > 0) node.kids = ADJ[v].map((u) => tree(u, K - 1));
  return node;
}

fig: {
  if (!document.getElementById("fig-compgraph")) break fig; // only on the page that shows it
  let target = 0, K = 2;
  const f = figure("#fig-compgraph", {
    title: tl("Every node defines its own computation graph"),
    sub: tl("Pick a target node and a number of layers. Left: the nodes whose features can reach the target. Right: the computation graph, unrolled; each box averages the messages from below and applies the layer's shared weights."),
    cols: "cols-2",
  });
  const pa = f.panel(tl("Input graph")), pb = f.panel(tl("Computation graph"));
  const g1 = el("svg", { viewBox: "0 0 300 240", role: "img", "aria-label": tl("Input graph"), style: "width:100%;height:auto;max-height:300px" });
  const g2 = el("svg", { viewBox: "0 0 360 240", role: "img", "aria-label": tl("Computation graph"), style: "width:100%;height:auto;max-height:300px" });
  pa.append(g1); pb.append(g2);
  const t = stats(f.body, [
    { key: "field", label: tl("nodes that can reach the target") },
    { key: "msgs", label: tl("messages in the computation graph") },
  ]);
  segmented(f.controls, { label: tl("target node"), options: NAMES.map((n, i) => ({ label: n, value: i })), value: target, onChange: (v) => { target = v; draw(); } });
  segmented(f.controls, { label: tl("layers K"), options: [1, 2].map((k) => ({ label: String(k), value: k })), value: K, onChange: (v) => { K = v; draw(); } });

  function draw() {
    const d = hops(target);
    // ---- the input graph
    g1.replaceChildren();
    for (const [a, b] of EDGES) {
      const on = d[a] <= K && d[b] <= K;
      g1.append(el("line", { x1: POS[a][0], y1: POS[a][1], x2: POS[b][0], y2: POS[b][1], stroke: on ? "var(--text-2)" : "var(--border-strong)", "stroke-width": on ? 2 : 1.5 }));
    }
    NAMES.forEach((n, v) => {
      const inside = d[v] <= K;
      const c = el("circle", { cx: POS[v][0], cy: POS[v][1], r: v === target ? 17 : 14, fill: inside ? HOP[d[v]] : "var(--surface)", stroke: inside ? "none" : "var(--muted)", "stroke-width": 1.5 });
      g1.append(c);
      g1.append(el("text", { x: POS[v][0], y: POS[v][1] + 5, "text-anchor": "middle", "font-size": 14, "font-weight": 600, fill: inside ? "#fff" : "var(--muted)" }, n));
    });
    // legend
    for (let k = 0; k <= K; k++) {
      g1.append(el("circle", { cx: 12, cy: 222 - 16 * (K - k), r: 5, fill: HOP[k] }));
      g1.append(el("text", { x: 22, y: 226 - 16 * (K - k), "font-size": 11, fill: "var(--text-2)" }, k === 0 ? tl("target") : tl(k === 1 ? "1 hop" : `${k} hops`)));
    }
    // ---- the computation tree, target on top, inputs at the bottom
    g2.replaceChildren();
    const root = tree(target, K);
    const levels = [];
    (function walk(n, depth) { (levels[depth] ||= []).push(n); n.kids.forEach((c) => walk(c, depth + 1)); })(root, 0);
    const W = 360, top = 26, gap = (240 - 2 * top) / Math.max(1, K);
    // place leaves evenly, parents above the middle of their children
    const leaves = levels[K];
    leaves.forEach((n, i) => { n.x = (W * (i + 0.5)) / leaves.length; });
    for (let dep = K - 1; dep >= 0; dep--) for (const n of levels[dep]) n.x = n.kids.length ? (n.kids[0].x + n.kids[n.kids.length - 1].x) / 2 : W / 2;
    levels.forEach((row, dep) => row.forEach((n) => { n.y = top + dep * gap; }));
    let msgs = 0;
    (function links(n) { for (const c of n.kids) { msgs++; g2.append(el("line", { x1: c.x, y1: c.y, x2: n.x, y2: n.y, stroke: "var(--border-strong)", "stroke-width": 1.5 })); links(c); } })(root);
    const small = leaves.length > 7;
    levels.forEach((row, dep) => row.forEach((n) => {
      const leaf = dep === K;
      const hop = d[n.v];
      if (!leaf) g2.append(el("rect", { x: n.x - 15, y: n.y - 13, width: 30, height: 26, rx: 5, fill: "var(--surface-2)", stroke: HOP[Math.min(3, hop)], "stroke-width": 2 }));
      else g2.append(el("circle", { cx: n.x, cy: n.y, r: small ? 10 : 12, fill: HOP[Math.min(3, hop)] }));
      g2.append(el("text", { x: n.x, y: n.y + 4.5, "text-anchor": "middle", "font-size": small ? 11 : 13, "font-weight": 600, fill: leaf ? "#fff" : "var(--text)" }, n.v === undefined ? "" : NAMES[n.v]));
    }));
    g2.append(el("text", { x: 4, y: 12, "font-size": 10.5, fill: "var(--muted)" }, tl(`layer ${K}: the embedding z`)));
    g2.append(el("text", { x: 4, y: 236, "font-size": 10.5, fill: "var(--muted)" }, tl("layer 0: input features x")));
    const field = d.filter((x) => x <= K).length;
    t.set("field", tl(`${field} of 6`), tl(K === 1 ? "neighbours and the target" : `all nodes within ${K} hops`));
    t.set("msgs", String(msgs), tl("grows with the degrees along the way"));
    f.setCaption(tl(`The target's embedding after ${K} layer${K > 1 ? "s" : ""} depends only on the coloured nodes. Nodes reappear in the tree (the target itself comes back after two steps), and the tree widens with every hub it passes: a high-degree target has a larger computation graph. The weights in every box of one level are the same.`));
  }
  draw();
}
