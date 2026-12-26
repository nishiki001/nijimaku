/* Defaults shared by the overlay and the settings page. */
var NIJI_DEFAULTS = {
  enabled: true, order: "auto", furigana: true, colours: "all", grow: 14, bold: true,
  jaFont: "Noto Sans CJK JP", enFont: "Noto Sans", jaSize: 100, enSize: 85, weight: 600,
  background: 60, outline: true, bottom: 6, offset: 0, preferHuman: true, pauseOnHover: false, ai: true,
  palette: ["#ff79c6", "#5ad1ff", "#ffd95a", "#7dea8b", "#ff9d5c", "#b79bff", "#4fe0c6", "#ff8080"], plain: "#ffffff"
};
function nijiStyle(el, s) {
  const v = {
    "--nj-ja-font": `"${s.jaFont.replace(/["\\;{}]/g, "")}", "Noto Sans JP", "Noto Sans CJK JP", sans-serif`,
    "--nj-en-font": `"${s.enFont.replace(/["\\;{}]/g, "")}", "Noto Sans", sans-serif`,
    "--nj-ja-size": s.jaSize / 100, "--nj-en-size": s.enSize / 100, "--nj-weight": s.weight,
    "--nj-bg": `rgba(8,8,12,${s.background / 100})`, "--nj-grow": 1 + s.grow / 100, "--nj-plain": s.plain,
    "--nj-shadow": s.outline ? "0 0 3px #000, 0 0 3px #000, 1px 1px 2px #000, -1px -1px 2px #000" : "none"
  };
  for (const k in v) el.style.setProperty(k, String(v[k]));
  el.classList.toggle("nj-nofuri", !s.furigana);
  el.classList.toggle("nj-bold", s.bold);
  el.dataset.colours = s.colours;
}
/* tokens: [{t, ruby?, punct?, g?}] -> spans. Text only, never HTML. */
function nijiLine(tokens, lang, palette) {
  const line = document.createElement("div"); line.className = "nj-line nj-" + lang; line.lang = lang;
  tokens.forEach((k, i) => {
    if (k.punct) { line.append(k.t); return; }
    const s = document.createElement("span"); s.className = "nj-w"; s.dataset.i = i;
    if (k.g !== undefined) { s.dataset.g = k.g; s.style.setProperty("--c", palette[k.g % palette.length]); }
    for (const [text, kana] of k.ruby || [[k.t]]) {
      if (!kana) { s.append(text); continue; }
      const r = document.createElement("ruby"), rt = document.createElement("rt"); rt.textContent = kana; r.append(text, rt); s.append(r);
    }
    line.append(s);
  });
  return line;
}
