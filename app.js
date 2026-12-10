"use strict";

const modules = [
  "Leading in a Complex World",
  "People, Work and Organisations",
  "Online and Blended Learning Design",
  "Global Education Issues",
  "Reflecting on Practice",
  "Education, Employment and Professional Identity",
  "Research Design",
  "Research Methods",
  "Preparing a Dissertation",
  "Dissertation – Main Research Project"
];

const tabs = ["Readings & Notes", "Formative", "Summative"];
const sample = {
  id: "sample",
  module: 0,
  title: "Organisational Culture",
  topic: "Sample reading"
};

const $ = id => document.getElementById(id);
const escape = value => String(value ?? "").replace(/[&<>"']/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]
);

let docs = [];
let assessmentFiles = [];
let data = {};
let moduleIndex = 0;
let tabIndex = 0;
let currentUrl = "";
let toastTimer;
let wordPreviewLibrary;

try {
  data = JSON.parse(localStorage.getItem("keele-study-data")) || {};
} catch {}

const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("keele-study-pdfs", 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("pdfs", { keyPath: "id" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function pdfStore(mode, operation) {
  return database.then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction("pdfs", mode);
    const request = operation(transaction.objectStore("pdfs"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error || request.error);
  }));
}

function notify(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("notice").hidden = true; }, 3100);
}

function save() {
  try {
    localStorage.setItem("keele-study-data", JSON.stringify(data));
    notify("Saved in this browser.");
  } catch {
    notify("Couldn't save. Browser storage may be blocked or full.");
  }
}

function releasePreview() {
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = "";
}

function readingList(items) {
  if (!items.length) {
    return '<p class="hint">No PDFs for this module yet. Use Add PDF to attach a reading.</p>';
  }

  const weeks = new Map();
  const other = [];

  for (const doc of items) {
    const match = (doc.topic || "").trim().match(/^week\s*(\d+)\b/i);
    if (!match) {
      other.push(doc);
      continue;
    }
    const week = Number(match[1]);
    if (!weeks.has(week)) weeks.set(week, []);
    weeks.get(week).push(doc);
  }

  const groups = [...weeks]
    .sort(([a], [b]) => a - b)
    .map(([week, readings]) => ({ heading: `Week ${week}`, readings }));

  if (other.length) groups.push({ heading: "Other readings", readings: other });

  return groups.map(({ heading, readings }) => `
    <section class="reading-week">
      <h3>${heading}</h3>
      <div class="doc-list">${readings.map(doc => `
        <div class="doc-row">
          <div>
            <strong>${escape(doc.title)}</strong>
            ${doc.topic && doc.topic.toLowerCase() !== heading.toLowerCase()
              ? `<p class="hint">${escape(doc.topic)}</p>` : ""}
          </div>
          <a class="secondary" href="#read/${encodeURIComponent(doc.id)}">Open PDF</a>
        </div>`).join("")}
      </div>
    </section>`).join("");
}

function assignmentForm(index, type) {
  const values = data[type]?.[index] || {};
  const label = type === "formative" ? "Formative" : "Summative";
  const files = assessmentFiles.filter(file =>
    file.module === index && file.assessmentType === type
  );

  return `
    <form class="panel" id="assessment-form" data-type="${type}">
      <h2>${label} assessment</h2>
      <p class="hint">${escape(modules[index])} · Saved in this browser</p>

      <label>${label} assignment
        <textarea name="task" rows="12" style="font-weight:400;line-height:1.65">${escape(values.task)}</textarea>
      </label>

      <label>${label} feedback
        <textarea name="feedback" rows="12" style="font-weight:400;line-height:1.65">${escape(values.feedback)}</textarea>
      </label>

      ${type === "summative" ? `
        <label>Summative grade
          <input name="grade" value="${escape(values.grade)}" placeholder="e.g. 72% / Distinction">
        </label>` : ""}

      <label>Attach assignment (Word or PDF)
        <input type="file" name="attachments" accept=".doc,.docx,.pdf" multiple>
      </label>

      <div class="tools">
        <button class="primary" type="submit">Save assessment</button>
        <button class="secondary" id="analyse-feedback" type="button">Copy feedback and open ChatGPT</button>
      </div>

      ${files.map(file => `
        <div class="doc-row">
          <strong>${escape(file.name)}</strong>
          <div class="tools">
            ${/\.doc$/i.test(file.name) ? "" : `
              <button class="secondary" type="button" data-preview-assessment="${escape(file.id)}">Read</button>`}
            <button class="secondary" type="button" data-attachment="${escape(file.id)}">Download</button>
          </div>
        </div>`).join("")}

      <section id="assessment-preview" class="section-gap" hidden></section>
    </form>`;
}

async function previewAssessment(file) {
  const panel = $("assessment-preview");
  if (!file || !panel) return;

  releasePreview();
  panel.hidden = false;

  const heading = document.createElement("h3");
  heading.textContent = file.name;

  const body = document.createElement("div");
  body.style.marginTop = "1rem";
  panel.replaceChildren(heading, body);

  if (/\.pdf$/i.test(file.name)) {
    currentUrl = URL.createObjectURL(file.blob.slice(0, file.blob.size, "application/pdf"));
    const reader = document.createElement("iframe");
    reader.className = "reader";
    reader.style.height = "75vh";
    reader.title = file.name;
    reader.src = currentUrl;
    body.append(reader);
  } else {
    body.textContent = "Opening Word document…";

    try {
      wordPreviewLibrary ||= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/mammoth@1.13.1/mammoth.browser.min.js";
        script.onload = () => resolve(window.mammoth);
        script.onerror = () => {
          wordPreviewLibrary = undefined;
          reject(new Error("Word preview unavailable"));
        };
        document.head.append(script);
      });

      const library = await wordPreviewLibrary;
      const result = await library.extractRawText({
        arrayBuffer: await file.blob.arrayBuffer()
      });

      body.style.whiteSpace = "pre-wrap";
      body.style.overflowWrap = "anywhere";
      body.style.lineHeight = "1.65";
      body.textContent = result.value.trim() || "This document has no readable text.";
    } catch {
      body.textContent = "Preview unavailable. You can still download the document.";
    }
  }

  if (panel.isConnected && panel.contains(body)) {
    panel.scrollIntoView({ block: "nearest" });
  }
}

async function analyseFeedback(form) {
  const feedback = form.elements.feedback.value.trim();
  if (!feedback) {
    notify("Add feedback before requesting an analysis.");
    return;
  }

  const prompt = [
    `Module: ${modules[moduleIndex]}`,
    `Assessment: ${form.dataset.type}`,
    "Analyse this tutor feedback in Azerbaijani. Keep key terms in English. Identify the strengths, explain what I need to improve, and give me a prioritised revision checklist. Use only the feedback below.",
    "",
    feedback
  ].join("\n");

  try {
    await navigator.clipboard.writeText(prompt);
    window.open("https://chatgpt.com/", "_blank", "noopener");
    notify("Feedback copied. Paste it into ChatGPT.");
  } catch {
    const panel = $("assessment-preview");
    if (!panel) return;

    releasePreview();
    const field = document.createElement("textarea");
    field.value = prompt;
    field.readOnly = true;
    field.rows = 10;
    field.setAttribute("aria-label", "Feedback analysis prompt");

    const link = document.createElement("a");
    link.href = "https://chatgpt.com/";
    link.target = "_blank";
    link.rel = "noopener";
    link.className = "secondary";
    link.textContent = "Open ChatGPT";

    panel.hidden = false;
    panel.replaceChildren(field, link);
    field.focus();
    field.select();
  }
}

function readingWorkspace(doc) {
  const note = data.notes?.[doc.id] || {};
  let source;

  if (doc.id === "sample") {
    source = `
      <article class="sample">
        <span class="pill">Sample reading</span>
        <h3>Organisational Culture</h3>
        <p>School culture influences what colleagues discuss, which practices they repeat and how they respond to change. Compare what leaders say they value with what staff do in everyday routines.</p>
        <p>What evidence would show that an improvement has become part of the school’s routines?</p>
      </article>`;
  } else {
    currentUrl = URL.createObjectURL(doc.blob);
    source = `
      <div class="tools">
        <a class="secondary" href="${currentUrl}" target="_blank" rel="noopener">Open PDF in new tab</a>
      </div>
      <iframe class="reader" src="${currentUrl}" title="${escape(doc.title)} PDF"></iframe>`;
  }

  return `
    <div class="panes">
      <section class="panel">
        <h2>Reading workspace</h2>
        <p><strong>${escape(doc.title)}</strong></p>
        <p class="hint">${escape(modules[doc.module])}</p>
        ${source}

        <form id="note-form" data-id="${escape(doc.id)}" class="section-gap">
          <h3>My notes</h3>
          <label>Page or section
            <input name="page" value="${escape(note.page)}" placeholder="e.g. p. 42">
          </label>
          <label>My reading notes
            <textarea name="text" rows="4">${escape(note.text)}</textarea>
          </label>
          <button class="primary" type="submit">Save note</button>
        </form>
      </section>

      <aside class="panel">
        <h2>AI Study Assistant</h2>
        <p class="hint">Paste a short excerpt to prepare a prompt for ChatGPT.</p>
        <label>Excerpt
          <textarea id="excerpt" rows="4" placeholder="Paste an excerpt from the reading"></textarea>
        </label>
        <div class="actions">
          <button class="secondary" data-prompt="Explain the excerpt in simple English.">Explain in simple English</button>
          <button class="secondary" data-prompt="Explain the excerpt in Azerbaijani. Keep key terms in English.">Explain in Azerbaijani</button>
          <button class="secondary" data-prompt="Connect the excerpt to school leadership and suggest a reflection question.">Connect this to school leadership</button>
        </div>
        <label>Prompt<textarea id="prompt-output" rows="5" readonly></textarea></label>
        <div class="tools">
          <button class="secondary" id="copy-prompt" type="button">Copy prompt</button>
          <a class="secondary" href="https://chatgpt.com/" target="_blank" rel="noopener">Open ChatGPT</a>
        </div>
      </aside>
    </div>`;
}

function render() {
  releasePreview();

  const [route, param] = location.hash.slice(1).split("/");
  const activeHash = location.hash || "#overview";

  document.querySelectorAll(".sidebar nav a").forEach(link => {
    if (activeHash === link.getAttribute("href")) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  let title = "My Study Workspace";
  let html;

  if (route === "module" && /^\d+$/.test(param || "") && modules[Number(param)]) {
    moduleIndex = Number(param);
    title = modules[moduleIndex];

    html = '<div class="tabs" aria-label="Module sections">' + tabs.map((label, index) =>
      `<button type="button" data-tab="${index}" aria-pressed="${index === tabIndex}">${label}</button>`
    ).join("") + '</div>';

    html += tabIndex === 0
      ? '<section class="panel"><h2>Module readings</h2>' +
        readingList(docs.filter(doc => doc.module === moduleIndex)) + '</section>'
      : assignmentForm(moduleIndex, tabIndex === 1 ? "formative" : "summative");
  } else if (route === "library") {
    title = "My Library";
    html = modules.map((name, index) => {
      const readings = docs.filter(doc => doc.module === index);
      return `
        <details class="panel section-gap"${readings.length ? " open" : ""}>
          <summary><strong>${escape(name)}</strong> · ${readings.length} PDF</summary>
          ${readingList(readings)}
        </details>`;
    }).join("");
  } else if (route === "notes") {
    title = "My Notes";
    const noted = [sample, ...docs].filter(doc => data.notes?.[doc.id]?.text?.trim());

    html = '<section class="panel"><h2>Reading notes</h2>' + (noted.length
      ? noted.map(doc => `
        <section class="doc-row">
          <div>
            <h3>${escape(doc.title)}</h3>
            <p class="hint">${escape(data.notes[doc.id].page)} · ${escape(modules[doc.module])}</p>
            <p>${escape(data.notes[doc.id].text)}</p>
          </div>
          <a class="secondary" href="#read/${encodeURIComponent(doc.id)}">Open reading</a>
        </section>`).join("")
      : '<p class="hint">Open a reading and save a note to see it here.</p>'
    ) + '</section>';
  } else if (route === "assignments") {
    title = "Assignments";
    html = '<div class="module-grid">' + modules.map((name, index) => `
      <article class="module-card">
        <h3>${escape(name)}</h3>
        <p class="hint">${data.summative?.[index]?.grade
          ? "Summative grade: " + escape(data.summative[index].grade)
          : "No grade recorded"}</p>
        <a class="secondary" data-assignment href="#module/${index}">View assessments</a>
      </article>`).join("") + '</div>';
  } else if (route === "read") {
    const doc = [sample, ...docs].find(item => encodeURIComponent(item.id) === param);
    if (doc) {
      moduleIndex = doc.module;
      title = doc.title;
      html = readingWorkspace(doc);
    } else {
      html = '<section class="panel"><h2>Reading unavailable</h2><p class="hint">Open this PDF in the browser where it was added.</p></section>';
    }
  } else {
    moduleIndex = 0;
    html = `
      <section class="hero">
        <div>
          <p class="eyebrow">MA Education Leadership and Management</p>
          <h2>Leading in a Complex World</h2>
          <a class="button" href="#module/0">Open current module</a>
        </div>
      </section>
      ${readingWorkspace(sample)}
      <section class="section-gap">
        <h2>All modules</h2>
        <div class="module-grid">${modules.map((name, index) => `
          <a class="module-card" href="#module/${index}">
            <h3>${escape(name)}</h3>
            <p class="hint">${docs.filter(doc => doc.module === index).length} PDFs · Assessments</p>
          </a>`).join("")}
        </div>
      </section>`;
  }

  $("view-title").textContent = title;
  $("content").innerHTML = html;
}

const nav = $("module-links");
nav.innerHTML = modules.map((name, index) =>
  `<a href="#module/${index}">${escape(name)}</a>`
).join("");

$("upload-module").innerHTML = modules.map((name, index) =>
  `<option value="${index}">${escape(name)}</option>`
).join("");

$("add-pdf").addEventListener("click", () => {
  $("upload-module").value = moduleIndex;
  $("upload-status").textContent = "";
  $("upload-dialog").showModal();
});

$("close-upload").addEventListener("click", () => $("upload-dialog").close());

$("upload-form").addEventListener("submit", async event => {
  event.preventDefault();

  const form = event.currentTarget;
  const values = new FormData(form);
  const file = values.get("pdf");

  if (!file?.size || !/\.pdf$/i.test(file.name)) {
    $("upload-status").textContent = "Select a PDF file.";
    return;
  }

  const doc = {
    id: crypto.randomUUID(),
    title: values.get("title").trim() || file.name.replace(/\.pdf$/i, ""),
    topic: values.get("topic").trim(),
    module: Number($("upload-module").value),
    blob: file.slice(0, file.size, "application/pdf")
  };

  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;

  try {
    await pdfStore("readwrite", store => store.put(doc));
    docs.push(doc);
    form.reset();
    $("upload-dialog").close();
    location.hash = "#read/" + encodeURIComponent(doc.id);
    notify("PDF added to " + modules[doc.module] + ".");
  } catch {
    $("upload-status").textContent = "Couldn't save the PDF in this browser.";
  } finally {
    submit.disabled = false;
  }
});

$("content").addEventListener("submit", async event => {
  const form = event.target;
  if (form.id !== "assessment-form" && form.id !== "note-form") return;
  event.preventDefault();

  const values = new FormData(form);

  if (form.id === "note-form") {
    (data.notes ||= {})[form.dataset.id] = Object.fromEntries(values);
    save();
    return;
  }

  const index = moduleIndex;
  const type = form.dataset.type;
  const files = values.getAll("attachments").filter(file => file.name);

  if (files.some(file => !file.size || !/\.(docx?|pdf)$/i.test(file.name))) {
    notify("Choose non-empty Word or PDF files.");
    return;
  }

  values.delete("attachments");

  if (files.length) {
    const records = files.map(file => ({
      id: crypto.randomUUID(),
      module: index,
      assessmentType: type,
      name: file.name,
      blob: file
    }));

    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;

    try {
      await pdfStore("readwrite", store => records.map(record => store.put(record)).at(-1));
      assessmentFiles.push(...records);
    } catch {
      notify("Couldn't save the attachments in this browser.");
      return;
    } finally {
      submit.disabled = false;
    }
  }

  (data[type] ||= {})[index] = Object.fromEntries(values);
  save();
  if (files.length && form.isConnected) render();
});

$("content").addEventListener("click", async event => {
  const target = event.target.closest("button,a");
  if (!target) return;

  if (target.dataset.previewAssessment) {
    const file = assessmentFiles.find(item => item.id === target.dataset.previewAssessment);
    await previewAssessment(file);
    return;
  }

  if (target.dataset.attachment) {
    const file = assessmentFiles.find(item => item.id === target.dataset.attachment);
    if (!file) return;

    const url = URL.createObjectURL(file.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  if (target.id === "analyse-feedback") {
    await analyseFeedback(target.closest("form"));
    return;
  }

  if (target.dataset.tab !== undefined) {
    tabIndex = Number(target.dataset.tab);
    render();
  }

  if (target.dataset.assignment !== undefined) tabIndex = 2;

  if (target.matches('a[href^="#module/"]') && target.dataset.assignment === undefined) {
    tabIndex = 0;
  }

  if (target.dataset.prompt) {
    const excerpt = $("excerpt").value.trim();
    $("prompt-output").value = [
      `Module: ${modules[moduleIndex]}`,
      target.dataset.prompt,
      "Use only the excerpt for claims about the reading. Flag anything that cannot be grounded.",
      "",
      "Excerpt:",
      excerpt || "[Paste the relevant excerpt here.]"
    ].join("\n");
  }

  if (target.id === "copy-prompt") {
    const field = $("prompt-output");

    if (!field.value) {
      notify("Choose a prompt first.");
      return;
    }

    try {
      await navigator.clipboard.writeText(field.value);
      notify("Prompt copied.");
    } catch {
      field.focus();
      field.select();
      notify("Prompt selected. Use your keyboard to copy.");
    }
  }
});

nav.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link) return;

  tabIndex = 0;
  if (link.getAttribute("href") === location.hash) render();
});

window.addEventListener("hashchange", render);
render();

pdfStore("readonly", store => store.getAll())
  .then(saved => {
    docs = saved.filter(item => !item.assessmentType);
    assessmentFiles = saved.filter(item => item.assessmentType);
    render();
  })
  .catch(() => notify("PDF storage is unavailable in this browser."));
