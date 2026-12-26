"use strict";
let S = { ...NIJI_DEFAULTS };
const DEMO = {
  ja: [{ t: "この", g: 0 }, { t: "回路", ruby: [["回路", "かいろ"]], g: 1 }, { t: "は" }, { t: "簡単", ruby: [["簡単", "かんたん"]], g: 2 }, { t: "です", g: 3 }],
  en: [{ t: "This", g: 0 }, { t: " ", punct: true }, { t: "circuit", g: 1 }, { t: " ", punct: true }, { t: "is", g: 3 }, { t: " ", punct: true }, { t: "simple", g: 2 }]
};
const fields = [...document.querySelectorAll("[data-k]")], pal = document.getElementById("palette");
NIJI_DEFAULTS.palette.forEach((c, i) => { const x = document.createElement("input"); x.type = "color"; x.title = "Colour " + (i + 1); x.addEventListener("input", () => { S.palette = S.palette.slice(); S.palette[i] = x.value; save(); }); pal.append(x); });
function show() {
  for (const f of fields) { const v = S[f.dataset.k]; if (f.type === "checkbox") f.checked = v; else if (document.activeElement !== f || !["text", "textarea"].includes(f.type)) f.value = v; const o = f.parentElement.querySelector("output"); if (o) o.textContent = v; }
  [...pal.children].forEach((x, i) => { x.value = S.palette[i]; });
  const p = document.getElementById("preview"), b = document.createElement("div"); b.className = "nj-box"; p.textContent = ""; nijiStyle(p, S);
  for (const l of S.order === "en" ? ["en", "ja"] : ["ja", "en"]) b.append(nijiLine(DEMO[l], l, S.palette));
  p.append(b); nijiSpread(b, b.querySelectorAll('[data-g="1"]'), S.grow);
}
let timer; function save() { show(); clearTimeout(timer); timer = setTimeout(() => browser.storage.local.set({ settings: S }), 120); }
for (const f of fields) f.addEventListener("input", () => { S[f.dataset.k] = f.type === "checkbox" ? f.checked : f.type === "range" ? +f.value : f.value; save(); });
document.getElementById("reset").addEventListener("click", () => { S = { ...NIJI_DEFAULTS }; save(); });
browser.storage.local.get("settings").then(r => { S = nijiLoad(r.settings); show(); });
async function aiStatus() {
  const r = await browser.runtime.sendMessage({ type: "ai-status" }).catch(() => null), p = document.getElementById("ai"); if (!r) return;
  document.getElementById("topic").textContent = r.topics === null ? "The topic of each video is worked out from its title and subtitles." : "Topic of the last video: " + (r.topics.join(", ") || "nothing special") + ".";
  const m = r.mt.find(x => x.state === "downloading"); if (m) { p.textContent = `Downloading the translator: ${m.progress}% (once only).`; return; }
  p.textContent = !S.ai ? "Off. Words are matched with the dictionary only."
    : { ready: "Ready.", loading: "Starting…", downloading: `Downloading: ${r.progress}% of 135 MB (once only).`, error: `Not available right now (${r.error}). Using the dictionary.` }[r.state] || "Downloads a 135 MB model once, then runs on this computer. Starts with your next video.";
}
aiStatus(); setInterval(aiStatus, 1000);
document.getElementById("report").addEventListener("click", async e => {
  const b = e.target, tabs = await browser.tabs.query({ url: "https://www.youtube.com/*" }), tab = tabs.find(t => t.active) || tabs[0];
  const r = tab && await browser.tabs.sendMessage(tab.id, { type: "report" }).catch(() => null);
  const area = document.getElementById("reporttext"); area.hidden = !r; area.value = r || "";
  const copied = r && await navigator.clipboard.writeText(r).then(() => true, () => false);
  b.textContent = r ? (copied ? "Copied. Paste it in your bug report." : "Copy the text below") : "Open a YouTube video first"; setTimeout(() => { b.textContent = "Copy report for this video"; }, 3000);
});
