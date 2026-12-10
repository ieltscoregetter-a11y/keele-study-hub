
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

const tabs = [
  "Readings & Notes",
  "Formative",
  "Summative",
  "My Learning Journal"
];

const assignmentFields = [
  [
    { key: "task", label: "Formative assignment" },
    { key: "feedback", label: "Formative feedback" }
  ],
  [
    { key: "task", label: "Summative assignment" },
    { key: "feedback", label: "Summative feedback" },
    { key: "grade", label: "Summative grade", short: true }
  ]
];

const sample = {
  id: "sample",
  module: 0,
  title: "Organisational Culture",
  topic: "Sample reading"
};

const $ = id => document.getElementById(id);

const escape = value =>
  String(value ?? "").replace(/[&<>"']/g, character =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]
  );

let docs = [];
let data = {};
let moduleIndex = 0;
let tabIndex = 0;
let currentUrl = "";
let toastTimer;

try {
  data = JSON.parse(localStorage.getItem("keele-study-data")) || {};
} catch {}

const database = new Promise((resolve, reject) => {
  try {
    const request = indexedDB.open("keele-study-pdfs", 1);

    request.onupgradeneeded = () =>
      request.result.createObjectStore("pdfs", {
        keyPath: "id"
      });

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  } catch (error) {
    reject(error);
  }
});

function pdfStore(mode, operation) {
  return database.then(db =>
    new Promise((resolve, reject) => {
      const transaction = db.transaction("pdfs", mode);
      const request = operation(transaction.objectStore("pdfs"));

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () =>
        reject(transaction.error || request.error);
    })
  );
}

function save() {
  try {
    localStorage.setItem("keele-study-data", JSON.stringify(data));
    notify("Saved in this browser.");
  } catch {
    notify("Couldn't save. Your browser storage might be blocked or full.");
  }
}

function notify(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("notice").hidden = true;
  }, 3100);
}

function readingList(items, groupByWeek = false) {
  if (!items.length) {
    return '<p class="hint">No PDFs for this module yet. Use Add PDF to attach a reading.</p>';
  }

  if (!groupByWeek) return readingRows(items);

  const weeks = new Map();
  const other = [];

  for (const doc of items) {
    const match = doc.topic?.trim().match(/^week\s*([0-9]+)\b/i);

    if (!match) {
      other.push(doc);
      continue;
    }

    const week = Number(match[1]);

    if (!weeks.has(week)) weeks.set(week, []);
    weeks.get(week).push(doc);
  }

  const sections = [...weeks]
    .sort(([a], [b]) => a - b)
    .map(([week, readings]) => ({
      heading: `Week ${week}`,
      readings
    }));

  if (other.length) {
    sections.push({
      heading: "Other readings",
      readings: other
    });
  }

  return sections.map(({ heading, readings }) => `
    <section class="reading-week">
      <h3>${heading}</h3>
      ${readingRows(readings, heading)}
    </section>
  `).join("");
}

function readingRows(items, heading = "") {
  const rows = items.map(doc => {
    const detail = doc.topic || modules[doc.module];
    const showDetail =
      !heading || detail.toLowerCase() !== heading.toLowerCase();

    return `
      <div class="doc-row">
        <div>
          <strong>${escape(doc.title)}</strong>
          ${showDetail
            ? `<p class="hint">${escape(detail)}</p>`
            : ""}
        </div>
        <a class="secondary" href="#read/${encodeURIComponent(doc.id)}">
          Open PDF
        </a>
      </div>
    `;
  });

  return '<div class="doc-list">' + rows.join("") + '</div>';
}

function assignmentForm(index, type) {
  const values = data[type]?.[index] || {};
  const fields = assignmentFields[type === "formative" ? 0 : 1];

  return `
    <form class="panel" id="assessment-form" data-type="${type}">
      <h2>${type === "formative"
        ? "Formative assessment"
        : "Summative assessment"}</h2>

      <p class="hint">
        ${escape(modules[index])} · Saved in this browser
      </p>

      ${fields.map(field => `
        <label>
          ${field.label}
          ${field.short
            ? `<input name="${field.key}"
                value="${escape(values[field.key])}"
                placeholder="e.g. 72% / Distinction">`
            : `<textarea name="${field.key}"
                rows="4">${escape(values[field.key])}</textarea>`}
        </label>
      `).join("")}

      <button class="primary" type="submit">
        Save assessment
      </button>
    </form>
  `;
}

/* MY LEARNING JOURNAL */

function journalWorkspace(index) {
  const entries = data.journal?.[index] || {};

  const weeks = [
    ...new Set([
      ...Array.from({ length: 12 }, (_, i) => String(i + 1)),
      ...Object.keys(entries)
    ])
  ].sort((a, b) => Number(a) - Number(b));

  const selected = String(data.journalWeek?.[index] || "1");
  const entry = entries[selected] || {};

  const field = (name, label, hint) => `
    <label>
      ${label}
      <textarea
        name="${name}"
        rows="4"
        placeholder="${hint}"
      >${escape(entry[name])}</textarea>
    </label>
  `;

  const savedWeeks = Object.keys(entries)
    .filter(w =>
      Object.values(entries[w]).some(v => String(v).trim())
    )
    .sort((a, b) => Number(a) - Number(b));

  return `
    <section class="panel">
      <h2>My Learning Journal</h2>

      <p class="hint">
        A personal space to explain what you've learned,
        reflect on your experience, and develop your own ideas.
        Saved in this browser.
      </p>

      <label for="journal-week">Choose a week</label>

      <select id="journal-week">
        ${weeks.map(w => `
          <option value="${escape(w)}"
            ${selected === w ? "selected" : ""}>
            Week ${escape(w)}
          </option>
        `).join("")}
      </select>

      <form
        id="journal-form"
        data-week="${escape(selected)}"
        class="section-gap"
      >

        ${field(
          "learned",
          "What did I learn?",
          "What are the main ideas I understood this week?"
        )}

        ${field(
          "understanding",
          "My understanding",
          "Explain the ideas in your own words."
        )}

        ${field(
          "experience",
          "Connection to my experience",
          "How do these ideas relate to my work in education?"
        )}

        ${field(
          "questions",
          "Questions and further thoughts",
          "What do I still want to explore or challenge?"
        )}

        <div class="tools">
          <button type="submit" class="primary">
            Save my reflection
          </button>

          <button type="button"
                  class="secondary"
                  id="copy-journal">
            Copy this reflection
          </button>
        </div>
      </form>

      <h3 class="section-gap">Saved weeks</h3>

      ${savedWeeks.length
        ? `<div class="doc-list">
            ${savedWeeks.map(w => `
              <div class="doc-row">
                <strong>Week ${escape(w)}</strong>
                <button
                  type="button"
                  class="secondary"
                  data-journal-week="${escape(w)}">
                  Open reflection
                </button>
              </div>
            `).join("")}
          </div>`
        : '<p class="hint">No reflections saved yet. Start with Week 1.</p>'}
    </section>
  `;
}

/* READING WORKSPACE */

function readingWorkspace(doc) {
  const note = data.notes?.[doc.id] || {};

  const source = doc.id === "sample"
    ? `
      <article class="sample">
        <span class="pill">Sample reading</span>
        <h3>Organisational Culture</h3>
        <p>
          School culture influences what colleagues discuss,
          which practices they repeat and how they respond to change.
          To examine a change critically, compare what leaders say
          they value with what staff do in everyday routines.
        </p>
        <p>
          Study question: What evidence would show that an
          improvement has become part of the school's routines?
        </p>
      </article>
    `
    : (
      currentUrl = URL.createObjectURL(doc.blob),
      `
      <div class="tools">
        <a class="secondary"
           href="${currentUrl}"
           target="_blank"
           rel="noopener">
          Open PDF in new tab
        </a>
      </div>

      <iframe class="reader"
              src="${currentUrl}"
              title="${escape(doc.title)} PDF"></iframe>
      `
    );

  return `
    <div class="panes">
      <section class="panel">
        <h2>Reading workspace</h2>

        <p><strong>${escape(doc.title)}</strong></p>
        <p class="hint">${escape(modules[doc.module])}</p>

        ${source}

        <form id="note-form"
              data-id="${escape(doc.id)}"
              class="section-gap">

          <h3>My notes</h3>

          <label>
            Page or section
            <input name="page"
                   value="${escape(note.page)}"
                   placeholder="e.g. p. 42">
          </label>

          <label>
            My reading notes
            <textarea name="text"
                      rows="4">${escape(note.text)}</textarea>
          </label>

          <button class="primary" type="submit">
            Save note
          </button>
        </form>
      </section>

      <aside class="panel">
        <h2>AI Study Assistant</h2>

        <p class="hint">
          Prompt builder preview. Paste a short excerpt
          to prepare a prompt for ChatGPT.
        </p>

        <label>
          Excerpt
          <textarea id="excerpt"
                    rows="4"
                    placeholder="Paste an excerpt from the reading"></textarea>
        </label>

        <div class="actions">
          <button class="secondary"
            data-prompt="Explain the excerpt in simple English.">
            Explain in simple English
          </button>

          <button class="secondary"
            data-prompt="Explain the excerpt in Azerbaijani. Keep key terms in English.">
            Explain in Azerbaijani
          </button>

          <button class="secondary"
            data-prompt="Connect the excerpt to school leadership and suggest a reflection question.">
            Connect this to school leadership
          </button>
        </div>

        <label>
          Prompt
          <textarea id="prompt-output"
                    rows="5"
                    readonly></textarea>
        </label>

        <div class="tools">
          <button class="secondary"
                  id="copy-prompt"
                  type="button">
            Copy prompt
          </button>

          <a class="secondary"
             href="https://chatgpt.com/"
             target="_blank"
             rel="noopener">
            Open ChatGPT
          </a>
        </div>
      </aside>
    </div>
  `;
}

/* MAIN PAGE RENDER */

function render() {
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = "";
  }

  const [route, param] = location.hash.slice(1).split("/");

  document.querySelectorAll(".sidebar nav a").forEach(link => {
    if ((location.hash || "#overview") === link.getAttribute("href")) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  let title = "My Study Workspace";
  let html;

  if (route === "module" && Object.hasOwn(modules, param)) {
    moduleIndex = +param;
    title = modules[moduleIndex];

    html = `
      <div class="tabs" aria-label="Module sections">
        ${tabs.map((label, i) => `
          <button
            type="button"
            data-tab="${i}"
            aria-pressed="${i === tabIndex}">
            ${label}
          </button>
        `).join("")}
      </div>
    `;

    html += tabIndex === 0
      ? `<section class="panel">
          <h2>Module readings</h2>
          ${readingList(
            docs.filter(doc => doc.module === moduleIndex),
            true
          )}
        </section>`
      : tabIndex === 3
        ? journalWorkspace(moduleIndex)
        : assignmentForm(
            moduleIndex,
            tabIndex === 1 ? "formative" : "summative"
          );

  } else if (route === "library") {
    title = "My Library";

    html = `
      <section class="panel">
        <h2>All PDFs</h2>
        ${readingList(docs)}
      </section>
    `;

  } else if (route === "notes") {
    title = "My Notes";

    const noted = [sample, ...docs].filter(doc =>
      data.notes?.[doc.id]?.text?.trim()
    );

    html = `
      <section class="panel">
        <h2>Reading notes</h2>

        ${noted.length
          ? noted.map(doc => `
              <section class="doc-row">
                <div>
                  <h3>${escape(doc.title)}</h3>
                  <p class="hint">
                    ${escape(data.notes[doc.id].page)} ·
                    ${escape(modules[doc.module])}
                  </p>
                  <p>${escape(data.notes[doc.id].text)}</p>
                </div>

                <a class="secondary"
                   href="#read/${encodeURIComponent(doc.id)}">
                  Open reading
                </a>
              </section>
            `).join("")
          : '<p class="hint">Open a reading and save a note to see it here.</p>'}
      </section>
    `;

  } else if (route === "assignments") {
    title = "Assignments";

    html = `
      <div class="module-grid">
        ${modules.map((name, index) => `
          <article class="module-card">
            <h3>${escape(name)}</h3>

            <p class="hint">
              ${data.summative?.[index]?.grade
                ? "Summative grade: " +
                  escape(data.summative[index].grade)
                : "No grade recorded"}
            </p>

            <a class="secondary"
               data-assignment="${index}"
               href="#module/${index}">
              View assessments
            </a>
          </article>
        `).join("")}
      </div>
    `;

  } else if (route === "read") {
    const doc = [sample, ...docs].find(item => item.id === param);

    if (doc) {
      moduleIndex = doc.module;
      title = doc.title;
      html = readingWorkspace(doc);
    } else {
      html = `
        <section class="panel">
          <h2>Reading unavailable</h2>
          <p class="hint">
            PDFs are available in the browser where they were added.
          </p>
        </section>
      `;
    }

  } else {
    moduleIndex = 0;

    html = `
      <section class="hero">
        <div>
          <p class="eyebrow">
            MA Education Leadership and Management
          </p>
          <h2>Leading in a Complex World</h2>
          <a class="button" href="#module/0">
            Open current module
          </a>
        </div>
      </section>

      ${readingWorkspace(sample)}

      <section class="section-gap">
        <h2>All modules</h2>

        <div class="module-grid">
          ${modules.map((name, index) => `
            <a class="module-card" href="#module/${index}">
              <h3>${escape(name)}</h3>
              <p class="hint">
                ${docs.filter(doc => doc.module === index).length}
                PDFs · Assessments
              </p>
            </a>
          `).join("")}
        </div>
      </section>
    `;
  }

  $("view-title").textContent = title;
  $("content").innerHTML = html;
}

/* NAVIGATION */

const nav = $("module-links");

nav.innerHTML = modules.map((name, index) => `
  <a href="#module/${index}">
    ${escape(name)}
  </a>
`).join("");

$("upload-module").innerHTML = modules.map((name, index) => `
  <option value="${index}">
    ${escape(name)}
  </option>
`).join("");

$("add-pdf").addEventListener("click", () => {
  $("upload-module").value = moduleIndex;
  $("upload-status").textContent = "";
  $("upload-dialog").showModal();
});

$("close-upload").addEventListener("click", () => {
  $("upload-dialog").close();
});

/* PDF UPLOAD */

$("upload-form").addEventListener("submit", async event => {
  event.preventDefault();

  const form = event.currentTarget;
  const values = new FormData(form);
  const file = values.get("pdf");

  if (!file.size || !file.name.toLowerCase().endsWith(".pdf")) {
    $("upload-status").textContent = "Select a PDF file.";
    return;
  }

  const doc = {
    id: crypto.randomUUID(),
    title: values.get("title").trim() ||
      file.name.replace(/\.pdf$/i, ""),
    topic: values.get("topic").trim(),
    module: +$("upload-module").value,
    blob: file.slice(0, file.size, "application/pdf")
  };

  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;

  try {
    await pdfStore("readwrite", store => store.put(doc));

    docs.push(doc);
    form.reset();
    $("upload-dialog").close();

    location.hash = "#read/" + doc.id;

    notify("PDF added to " + modules[doc.module] + ".");
  } catch {
    $("upload-status").textContent =
      "Couldn't save the PDF in this browser.";
  } finally {
    submit.disabled = false;
  }
});

/* SAVE ASSESSMENTS, NOTES AND JOURNAL */

$("content").addEventListener("submit", event => {
  const form = event.target;

  if (
    form.id !== "assessment-form" &&
    form.id !== "note-form" &&
    form.id !== "journal-form"
  ) {
    return;
  }

  event.preventDefault();

  const input = Object.fromEntries(new FormData(form));

  if (form.id === "journal-form") {
    ((data.journal ||= {})[moduleIndex] ||= {})[form.dataset.week] =
      input;
  } else if (form.id === "note-form") {
    (data.notes ||= {})[form.dataset.id] = input;
  } else {
    (data[form.dataset.type] ||= {})[moduleIndex] = input;
  }

  save();

  if (form.id === "journal-form") render();
});

/* SELECT JOURNAL WEEK */

$("content").addEventListener("change", event => {
  if (event.target.id !== "journal-week") return;

  (data.journalWeek ||= {})[moduleIndex] = event.target.value;

  save();
  render();
});

/* BUTTON ACTIONS */

$("content").addEventListener("click", async event => {
  const target = event.target.closest("button,a");
  if (!target) return;

  if (target.dataset.tab !== undefined) {
    tabIndex = +target.dataset.tab;
    render();
  }

  if (target.dataset.assignment !== undefined) {
    tabIndex = 2;
  }

  if (target.dataset.journalWeek !== undefined) {
    (data.journalWeek ||= {})[moduleIndex] =
      target.dataset.journalWeek;

    save();
    render();
  }

  if (target.id === "copy-journal") {
    const week = data.journalWeek?.[moduleIndex] || "1";
    const entry = data.journal?.[moduleIndex]?.[week] || {};

    const value = `
Module: ${modules[moduleIndex]}
Week ${week}

What did I learn?
${entry.learned || ""}

My understanding
${entry.understanding || ""}

Connection to my experience
${entry.experience || ""}

Questions and further thoughts
${entry.questions || ""}
    `.trim();

    try {
      await navigator.clipboard.writeText(value);
      notify("Reflection copied.");
    } catch {
      notify("Copy unavailable. Save your notes first.");
    }
  }

  if (target.dataset.prompt) {
    const excerpt = $("excerpt").value.trim();

    $("prompt-output").value = `
Module: ${modules[moduleIndex]}

${target.dataset.prompt}

Use only the excerpt for claims about the reading.
Flag anything that cannot be grounded.

Excerpt:
${excerpt || "[Paste the relevant excerpt here.]"}
    `.trim();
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

nav.addEventListener("click", () => {
  tabIndex = 0;
});

window.addEventListener("hashchange", render);

render();

pdfStore("readonly", store => store.getAll())
  .then(saved => {
    docs = saved;
    render();
  })
  .catch(() =>
    notify("PDF storage is unavailable in this browser.")
  );

/* MY LEARNING JOURNAL – VISUAL UPGRADE */

const originalJournalRender = render;

render = function () {
  originalJournalRender();
  enhanceLearningJournal();
};

function enhanceLearningJournal() {
  const form = document.getElementById("journal-form");
  if (!form) return;

  if (!document.getElementById("journal-upgrade-css")) {
    const styles = document.createElement("style");
    styles.id = "journal-upgrade-css";

    styles.textContent = `
      .journal-hero {
        background: linear-gradient(115deg, #401827, #704050);
        color: white;
        border-radius: 17px;
        padding: 28px;
        margin-bottom: 23px;
      }
      .journal-hero h2 {
        color: white;
        margin: 8px 0;
        font-size: 29px;
      }
      .journal-hero p {
        color: #f4e2e9;
        margin: 0;
        max-width: 720px;
      }
      .journal-eyebrow {
        letter-spacing: 2px;
        text-transform: uppercase;
        font-size: 12px;
        font-weight: 700;
        color: #eec99a;
      }
      .journal-stats {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 20px;
      }
      .journal-stat {
        background: #ffffff1e;
        border: 1px solid #ffffff2f;
        border-radius: 12px;
        padding: 11px 17px;
        font-weight: 600;
      }
      .journal-weeks {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 8px;
        margin: 12px 0 24px;
      }
      .journal-week-btn {
        border: 1px solid #dbcbd0;
        background: #fff8f8;
        color: #572337;
        border-radius: 11px;
        padding: 13px 6px;
        cursor: pointer;
        font-weight: 700;
        text-align: center;
      }
      .journal-week-btn.active {
        background: #572337;
        color: white;
        border-color: #572337;
      }
      .journal-week-btn.saved:not(.active) {
        border-color: #ae865b;
        background: #fff6e8;
      }
      .journal-week-btn small {
        display: block;
        font-size: 10px;
        font-weight: 400;
        margin-top: 3px;
        opacity: .85;
      }
      .journal-section-heading {
        color: #64283c;
        margin: 20px 0 6px;
      }
      #journal-form {
        background: #fcf8f6;
        border: 1px solid #ebdfe0;
        border-radius: 16px;
        padding: 22px;
      }
      #journal-form textarea,
      #journal-form input {
        background: white;
      }
      #journal-form label {
        display: block;
        margin-bottom: 17px;
      }
      .journal-context {
        background: #fff7e9;
        border-left: 4px solid #bf955c;
        padding: 13px 16px;
        border-radius: 8px;
        margin: 12px 0 21px;
        color: #644d3e;
      }
      @media(max-width:700px) {
        .journal-weeks {
          grid-template-columns: repeat(3, 1fr);
        }
        .journal-hero {
          padding: 19px;
        }
        #journal-form {
          padding: 14px;
        }
      }
    `;

    document.head.appendChild(styles);
  }

  const journal = data.journal?.[moduleIndex] || {};
  const week = String(data.journalWeek?.[moduleIndex] || "1");
  const entry = journal[week] || {};

  const saved = Object.keys(journal).filter(w =>
    Object.values(journal[w] || {}).some(v =>
      String(v || "").trim()
    )
  );

  const panel = form.closest(".panel");
  const h2 = panel?.querySelector("h2");
  if (!panel || !h2) return;

  const hero = document.createElement("div");
  hero.className = "journal-hero";

  hero.innerHTML = `
    <div class="journal-eyebrow">My academic portfolio</div>
    <h2>My Learning Journal</h2>
    <p>Capture what you understand, challenge your assumptions
    and connect leadership theories to your own practice.</p>
    <div class="journal-stats">
      <div class="journal-stat">
        📚 ${escape(modules[moduleIndex])}
      </div>
      <div class="journal-stat">
        ✍️ ${saved.length} saved weeks
      </div>
    </div>
  `;

  panel.insertBefore(hero, h2);
  h2.remove();

  const intro = panel.querySelector(".hint");
  if (intro) intro.remove();

  const weekLabel = panel.querySelector(
    'label[for="journal-week"]'
  );
  const weekSelect = document.getElementById("journal-week");

  const weeks = document.createElement("div");
  weeks.className = "journal-weeks";

  weeks.innerHTML = Array.from({length:12}, (_, i) => {
    const w = String(i + 1);
    const hasNote = saved.includes(w);

    return `
      <button type="button"
        class="journal-week-btn
        ${w === week ? "active" : ""}
        ${hasNote ? "saved" : ""}"
        data-journal-week="${w}">
        Week ${w}
        <small>${hasNote ? "Saved" : "New notes"}</small>
      </button>
    `;
  }).join("");

  if (weekSelect) {
    weekSelect.insertAdjacentElement("afterend", weeks);
    weekSelect.style.display = "none";
  }

  if (weekLabel) {
    weekLabel.style.display = "none";
  }

  const topic = document.createElement("div");

  topic.innerHTML = `
    <h3 class="journal-section-heading">
      Week ${escape(week)} · My learning
    </h3>
    <div class="journal-context">
      Write in your own words.
      Your notes stay in this browser.
    </div>
    <label>
      Weekly topic
      <input type="text" name="topic" maxlength="160"
        placeholder="e.g. Power and authority"
        value="${escape(entry.topic || "")}">
    </label>
  `;

  form.prepend(...Array.from(topic.children));

  const extra = document.createElement("div");

  extra.innerHTML = `
    <label>
      My key takeaways
      <textarea name="takeaways" rows="3"
        placeholder="Three important ideas I want to remember..."
      >${escape(entry.takeaways || "")}</textarea>
    </label>
    <label>
      How will I apply this?
      <textarea name="action" rows="3"
        placeholder="One practical step I can take in my work..."
      >${escape(entry.action || "")}</textarea>
    </label>
  `;

  const controls = form.querySelector(".tools");

  if (controls) {
    controls.before(...Array.from(extra.children));
  }
}

enhanceLearningJournal();
