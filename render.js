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

  // ---------- PDF report ----------
  // Writes the PDF file directly, so no printer or print service is involved. Standard Helvetica fonts,
  // and the screenshots are embedded as the JPEGs they already are.
  const WIDTHS = [ // Helvetica and Helvetica-Bold, characters 32 to 126, per 1000 units
    "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
    "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584"
  ].map(s => s.split(" ").map(Number));
  const WIN = { "•": "\x95", "–": "\x96", "—": "\x97", "‘": "\x91", "’": "\x92", "“": "\x93", "”": "\x94", "…": "\x85", "→": "->", "✓": "" };
  const latin = s => String(s == null ? "" : s).replace(/[^\x20-\x7e\xa0-\xff\n]/g, c => (c in WIN ? WIN[c] : c === "\t" ? " " : "?"));
  const measure = (s, size, bold) => [...s].reduce((n, c) => n + (WIDTHS[bold][c.charCodeAt(0) - 32] || (c === "\x95" ? 350 : 556)), 0) * size / 1000;

  function wrap(text, size, bold, width) {
    const out = [];
    for (const para of latin(text).split("\n")) {
      let line = "";
      for (let word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? line + " " + word : word;
        if (measure(next, size, bold) <= width) { line = next; continue; }
        if (line) out.push(line);
        while (measure(word, size, bold) > width) { // a single very long word, such as a path
          let n = word.length - 1;
          while (n > 1 && measure(word.slice(0, n), size, bold) > width) n--;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      }
      out.push(line);
    }
    return out;
  }

  function jpeg(src) {
    const bytes = atob(src.split(",")[1]);
    for (let p = 2; p < bytes.length;) {
      const marker = bytes.charCodeAt(p + 1), len = bytes.charCodeAt(p + 2) * 256 + bytes.charCodeAt(p + 3);
      if (marker >= 0xc0 && marker <= 0xc3) return { bytes, height: bytes.charCodeAt(p + 5) * 256 + bytes.charCodeAt(p + 6), width: bytes.charCodeAt(p + 7) * 256 + bytes.charCodeAt(p + 8), colors: bytes.charCodeAt(p + 9) };
      p += 2 + len;
    }
    throw new Error("Unreadable screenshot.");
  }

  function buildPdf(d) {
    const W = 612, H = 792, M = 54, CW = W - 2 * M, BOTTOM = 62;
    const INK = "0.09 0.13 0.18", DIM = "0.35 0.40 0.47", BLUE = "0.04 0.37 0.68", NAVY = "0.06 0.16 0.26", RULE = "0.80 0.84 0.89";
    const pages = [], images = [];
    let page, y;
    const newPage = () => { page = { ops: [], links: [], images: new Set() }; pages.push(page); y = H - M; };
    const room = h => { if (y - h < BOTTOM) newPage(); };
    const esc = s => s.replace(/[\\()]/g, "\\$&");
    const at = (s, x, yy, size, bold, color) => page.ops.push(`BT ${color} rg /F${bold + 1} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${esc(s)}) Tj ET`);
    const rule = (yy, color, weight) => page.ops.push(`${color} RG ${weight || 0.7} w ${M} ${yy.toFixed(2)} m ${W - M} ${yy.toFixed(2)} l S`);
    const write = (text, o) => {
      const { size = 10, bold = 0, color = INK, indent = 0, after = 4, marker } = o || {};
      wrap(text, size, bold, CW - indent).forEach((line, i) => {
        room(size * 1.35);
        y -= size * 1.35;
        if (marker && !i) at(marker, M + indent - 10, y, size, 0, color);
        at(line, M + indent, y, size, bold, color);
      });
      y -= after;
    };
    // Headings keep at least `keep` points of what follows on the same page.
    const heading = (text, keep) => { room(40 + (keep || 60)); y -= 12; write(text, { size: 15, bold: 1, color: NAVY, after: 3 }); rule(y, BLUE, 1.2); y -= 8; };
    const sub = text => { room(45); y -= 4; write(text.toUpperCase(), { size: 8.5, bold: 1, color: BLUE, after: 2 }); };
    // Text with its own bullet lines keeps them as a hanging list.
    const body = text => latin(text).split("\n").filter(l => l.trim()).forEach(l => (/^\x95/.test(l) ? write(l.replace(/^\x95\s*/, ""), { indent: 12, marker: "\x95", after: 2 }) : write(l, { after: 4 })));
    const picture = (src, caption, n) => {
      const img = jpeg(src), k = Math.min(CW / img.width, 280 / img.height, 1), w = img.width * k, h = img.height * k;
      const text = wrap(`${n}. ${caption}`, 9, 0, CW);
      room(h + text.length * 12.2 + 14); // image and caption never split
      y -= h + 4;
      images.push(img);
      const name = "Im" + images.length;
      page.images.add(images.length - 1);
      page.ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${M} ${y.toFixed(2)} cm /${name} Do Q ${RULE} RG 0.7 w ${M} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
      text.forEach(line => { y -= 12.2; at(line, M, y, 9, 0, DIM); });
      y -= 12;
    };

    const p = d.profile;
    newPage();
    write(p.name, { size: 24, bold: 1, color: NAVY, after: 2 });
    write(p.headline, { size: 13, color: BLUE, after: 4 });
    write(p.education, { after: 2 });
    if (p.linkedin) {
      write(p.linkedin, { color: BLUE, after: 2 });
      page.links.push({ url: p.linkedin, rect: [M, y, M + Math.min(CW, measure(latin(p.linkedin), 10, 0)), y + 16] });
    }
    if (p.summary) { y -= 4; write(p.summary, { after: 2 }); }
    y -= 6;
    write([`${d.labs.length} hands-on VirtualBox lab(s)`, `${d.tickets.length} simulated ticket(s)`, d.modules.length && `${d.modules.length} of ${d.plannedDays} training days`,
      d.hours.tracked && `${d.hours.tracked} h tracked study`, d.hours.labs && `${d.hours.labs} h lab time (self-reported)`].filter(Boolean).join("   |   "), { size: 9.5, bold: 1, after: 2 });

    heading("Skills demonstrated", 70);
    if (d.skills.lab.length) { sub("In hands-on labs"); write(d.skills.lab.join(", ")); }
    if (d.skills.simulated.length) { sub("In simulations"); write(d.skills.simulated.join(", ")); }

    heading("Hands-on VirtualBox labs", 150);
    write("Performed by me on my own virtual machines. Descriptions are self-reported; screenshots are shown where attached.", { size: 9, color: DIM, after: 6 });
    if (!d.labs.length) write("No labs published yet.");
    d.labs.forEach((l, i) => {
      if (i) newPage(); // each lab starts on its own page
      write(l.title, { size: 13.5, bold: 1, after: 1 });
      write(`Hands-on lab  |  ${nice(l.date)}${l.hours ? `  |  ${l.hours} h (self-reported)` : ""}`, { size: 9, color: DIM, after: 6 });
      if (l.study) {
        [["Environment", "environment"], ["Objective", "objective"], ["Problem simulation", "problem"], ["Implementation", "implementation"],
          ["Troubleshooting", "troubleshooting"], ["Resolution", "resolution"], ["Verification", "verification"], ["Key takeaways", "takeaways"]]
          .filter(([, k]) => l.study[k]).forEach(([label, k]) => { sub(label); body(l.study[k]); });
      } else l.steps.forEach(s => write(s, { indent: 12, marker: "\x95", after: 2 }));
      if (l.skills.length) { sub("Skills"); write(l.skills.join(", ")); }
      if (l.shots.length) {
        const first = jpeg(l.shots[0].src);
        room(Math.min(280, first.height * Math.min(1, CW / first.width)) + 70); // no heading stranded above its first image
        sub("Evidence screenshots (cropped to the virtual machine)");
        l.shots.forEach((s, n) => picture(s.src, s.caption, n + 1));
      }
    });

    heading("Simulated help desk tickets", 110);
    write("Practice scenarios in a simulator built with AI assistance. These are not real users, real systems or work experience. Scores are automated; the best attempt is shown with the number of attempts.", { size: 9, color: DIM, after: 6 });
    const cols = [["Ticket", 0], ["Scenario", 56], ["Best", 246], ["Troubleshoot", 286], ["Security", 356], ["Tries", 406], ["Date", 440]];
    const head = () => { y -= 14; cols.forEach(([t, x]) => at(t, M + x, y, 9, 1, INK)); y -= 5; rule(y, RULE); };
    if (d.tickets.length) head(); else write("None published yet.");
    d.tickets.forEach(t => {
      const title = wrap(t.title, 9, 0, 184);
      if (y - (title.length * 12 + 8) < BOTTOM) { newPage(); head(); }
      y -= 13;
      [t.id, title[0], t.best + "%", t.troubleshooting + "%", t.security + "%", String(t.attempts), nice(t.date)].forEach((v, i) => at(latin(v), M + cols[i][1], y, 9, 0, INK));
      title.slice(1).forEach(line => { y -= 12; at(line, M + 56, y, 9, 0, INK); });
      y -= 5; rule(y, RULE);
    });
    d.tickets.filter(t => t.note).forEach(t => { sub(`${t.id}: ${t.title} (simulated)`); write(t.note); });

    if (d.modules.length || d.assessment) {
      heading("Training progress", 70);
      write(`${d.modules.length} of ${d.plannedDays} planned training days completed.`);
      d.modules.forEach(m => write(m.title + (m.date ? ` (${nice(m.date)})` : ""), { indent: 12, marker: "\x95", after: 1 }));
      if (d.assessment) {
        y -= 4; write(`Skills assessment taken ${nice(d.assessment.date)}.`);
        (d.assessment.areas || []).forEach(a => write(`${a.area}: ${a.pct}%`, { indent: 12, marker: "\x95", after: 1 }));
      }
    }

    pages.forEach((pg, i) => {
      page = pg;
      at(latin(`${p.name}  |  Last updated ${nice(d.generated)}`), M, 32, 8, 0, DIM);
      const n = `Page ${i + 1} of ${pages.length}`;
      at(n, W - M - measure(n, 8, 0), 32, 8, 0, DIM);
    });

    // Assemble the file. Every character is one byte, so string length gives the offsets.
    const objects = [];
    const add = body => objects.push(body);
    add("<< /Type /Catalog /Pages 2 0 R >>");
    add(""); // page tree, filled in below
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const imageIds = images.map(img => add(`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.colors === 1 ? "DeviceGray" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n${img.bytes}\nendstream`));
    const kids = pages.map(pg => {
      const stream = pg.ops.join("\n");
      const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const links = pg.links.map(l => add(`<< /Type /Annot /Subtype /Link /Rect [${l.rect.map(n => n.toFixed(1)).join(" ")}] /Border [0 0 0] /A << /S /URI /URI (${esc(l.url)}) >> >>`));
      const x = [...pg.images].map(i => `/Im${i + 1} ${imageIds[i]} 0 R`).join(" ");
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${content} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${x} >> >>${links.length ? ` /Annots [${links.map(n => n + " 0 R").join(" ")}]` : ""} >>`);
    });
    objects[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(n => n + " 0 R").join(" ")}] >>`;
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const offsets = objects.map((body, i) => { const at0 = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return at0; });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(out, c => c.charCodeAt(0));
  }

  function download(d) {
    const url = URL.createObjectURL(new Blob([buildPdf(d)], { type: "application/pdf" }));
    const a = h("a", { href: url, download: `${d.profile.name.replace(/[^A-Za-z0-9]+/g, "-") || "IT"}-IT-Portfolio.pdf` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000); // phones may read the file after the tap
  }

  function show(d) {
    const p = d.profile, studies = d.labs.filter(l => l.study);
    document.title = `${p.name} · IT Support Training Portfolio`;
    const print = h("button", { type: "button" }, "Download report (PDF)");
    print.onclick = () => { try { download(d); } catch (e) { alert("Could not create the PDF: " + e.message); } };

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
