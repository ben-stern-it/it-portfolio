// Read-only public page. All content is inserted as text, never as HTML.
(function () {
  const main = document.getElementById("portfolio");

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) el.setAttribute(k, v);
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== "") el.append(kid);
    return el;
  }
  const nice = d => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "");
  const section = (title, note, ...kids) => h("section", null, h("h2", null, title), note && h("p", { class: "note" }, note), ...kids);
  const badge = (text, kind) => h("span", { class: "badge " + kind }, text);
  const tile = (value, label) => h("div", { class: "tile" }, h("b", null, value), h("span", null, label));
  const chips = list => h("ul", { class: "chips" }, list.map(s => h("li", null, s)));

  // Click a screenshot to see it full size. Esc or Close returns to the page.
  const big = h("img", { alt: "" }), caption = h("p", null), close = h("button", { type: "button" }, "Close");
  const viewer = h("dialog", { "aria-label": "Enlarged screenshot" }, close, h("span", { class: "note hint" }, " Tap the image to switch to full size, then scroll."), h("div", { class: "frame" }, big), caption);
  close.onclick = () => viewer.close();
  viewer.onclick = e => { if (e.target === viewer) viewer.close(); };
  big.onclick = () => viewer.classList.toggle("actual");
  document.body.append(viewer);
  function shot(s, title, n) {
    const open = h("button", { type: "button", class: "zoom", "aria-label": "Enlarge screenshot " + n }, h("img", { src: s.src, alt: s.caption || "Screenshot from " + title }));
    open.onclick = () => { big.src = s.src; big.alt = s.caption; caption.textContent = s.caption; viewer.classList.remove("actual"); viewer.showModal(); };
    return h("figure", null, open, h("figcaption", null, h("b", null, n + ". "), s.caption));
  }

  function show(d) {
    const p = d.profile, studies = d.labs.filter(l => l.study);
    document.title = `${p.name} · IT Support Training Portfolio`;
    const print = h("button", { type: "button" }, "Download report (PDF)");
    print.onclick = () => window.print();

    main.replaceChildren(
      h("header", null,
        h("h1", null, p.name), h("p", { class: "headline" }, p.headline), h("p", null, p.education), p.summary && h("p", { class: "summary" }, p.summary),
        h("div", { class: "actions" }, p.linkedin && h("a", { href: p.linkedin, rel: "noopener noreferrer", target: "_blank" }, "LinkedIn profile"), print),
        h("div", { class: "tiles" },
          tile(String(d.labs.length), "hands-on VirtualBox labs"),
          tile(String(d.tickets.length), "simulated tickets completed"),
          d.modules.length > 0 && tile(`${d.modules.length} of ${d.plannedDays}`, "training days completed"),
          d.hours.tracked && tile(`${d.hours.tracked} h`, "tracked study time"),
          d.hours.labs && tile(`${d.hours.labs} h`, "lab time (self-reported)"))),

      section("Hands-on VirtualBox labs", "Performed by me on my own virtual machines. Descriptions are self-reported; screenshots are shown where attached.",
        d.labs.length ? d.labs.map(l => h("article", null,
          h("div", { class: "top" }, h("h3", null, l.title), badge("Hands-on lab", "lab")),
          h("p", { class: "note" }, nice(l.date) + (l.hours ? ` · ${l.hours} h (self-reported)` : "")),
          h("ul", null, l.steps.map(s => h("li", null, s))),
          chips(l.skills),
          l.shots.length ? [h("p", { class: "note" }, "Evidence screenshots, cropped to the virtual machine. Select one to enlarge."), h("div", { class: "shots" }, l.shots.map((s, i) => shot(s, l.title, i + 1)))]
            : h("p", { class: "note" }, "No screenshots attached yet.")))
          : h("p", { class: "note" }, "No labs published yet.")),

      studies.length > 0 && section("Troubleshooting case studies", "From my hands-on labs.",
        studies.map(l => h("article", null,
          h("h3", null, l.title),
          ["Environment", "Objective", "Problem simulation", "Implementation", "Troubleshooting", "Resolution", "Verification", "Key takeaways"]
            .map(k => [k, l.study[{ "Key takeaways": "takeaways", "Problem simulation": "problem" }[k] || k.toLowerCase()]])
            .filter(x => x[1]).map(([k, v]) => [h("h4", null, k), h("p", { class: "pre" }, v)])))),

      section("Skills demonstrated", null,
        h("div", { class: "two" },
          h("article", null, h("div", { class: "top" }, h("h3", null, "In hands-on labs"), badge("Hands-on", "lab")), chips(d.skills.lab)),
          h("article", null, h("div", { class: "top" }, h("h3", null, "In simulations"), badge("Simulated", "sim")), chips(d.skills.simulated),
            h("p", { class: "note" }, "Listed when the best score on a related ticket is 80 or higher.")))),

      section("Simulated help desk tickets", "Practice scenarios in a simulator built with AI assistance. These are not real users, real systems or work experience. Scores are automated; the best attempt is shown with the number of attempts.",
        d.tickets.length ? h("div", { class: "scroll" }, h("table", null,
          h("thead", null, h("tr", null, ["Ticket", "Scenario", "Best score", "Troubleshooting", "Security", "Attempts", "Date"].map(x => h("th", null, x)))),
          h("tbody", null, d.tickets.map(t => h("tr", null, [["Ticket", t.id], ["Scenario", t.title], ["Best score", t.best + "%"], ["Troubleshooting", t.troubleshooting + "%"], ["Security", t.security + "%"], ["Attempts", String(t.attempts)], ["Date", nice(t.date)]].map(([label, x]) => h("td", { "data-label": label }, x)))))))
          : h("p", { class: "note" }, "None published yet."),
        d.tickets.filter(t => t.note).map(t => h("article", null, h("div", { class: "top" }, h("h3", null, t.id + ": " + t.title), badge("Simulated", "sim")), h("p", { class: "pre" }, t.note)))),

      (d.modules.length > 0 || d.assessment) && section("Training progress", null,
        h("progress", { max: d.plannedDays, value: d.modules.length, "aria-label": "Training days completed" }),
        h("p", { class: "note" }, `${d.modules.length} of ${d.plannedDays} planned training days completed.`),
        h("ul", null, d.modules.map(m => h("li", null, m.title + (m.date ? ` (${nice(m.date)})` : "")))),
        d.assessment && h("p", null, `Skills assessment taken ${nice(d.assessment.date)}.`),
        d.assessment && d.assessment.areas && h("ul", null, d.assessment.areas.map(a => h("li", null, `${a.area}: ${a.pct}%`)))),

      h("footer", null, `Last updated ${nice(d.generated)}.` + (d.hours.tracked ? ` Study time counts only active time in the training app since ${nice(d.hours.since)}.` : "")));
  }

  if (window.PORTFOLIO) show(window.PORTFOLIO);
  else main.textContent = "Portfolio not published yet.";

  // Local preview from the training app. Ignored on the hosted page, so nobody can inject content there.
  if (location.protocol === "file:" && window.opener) {
    addEventListener("message", e => { if (e.source === window.opener && e.data && e.data.portfolio) show(e.data.portfolio); });
    window.opener.postMessage("portfolio-ready", "*");
  }
})();
