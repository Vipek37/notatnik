/* ============================================================
   NOTATNIK — GŁÓWNY SILNIK
   Wersja rozbudowana
   ============================================================ */

"use strict";

/* ============================================================
   1. KONFIGURACJA
   ============================================================ */

const STORAGE_KEY = "notatnik_notes";
const TRASH_KEY = "notatnik_trash";
const SETTINGS_KEY = "notatnik_settings";
const FOLDERS_KEY = "notatnik_folders";

let folders = JSON.parse(
  localStorage.getItem(FOLDERS_KEY) || "[]"
);

let activeFolderId = "all";

const $ = id => document.getElementById(id);

const HISTORY_LIMIT = 100;
const HISTORY_DELAY = 500;
const MAX_IMAGE_SIZE = 1600;
const MAX_IMAGE_WIDTH = 900;
const MIN_IMAGE_WIDTH = 80;
const MAX_IMPORT_SIZE = 25 * 1024 * 1024;
const MAX_IMPORTED_NOTES = 500;

const DEFAULT_SETTINGS = {
  theme: "dark",
  editorWidth: 850,
  animations: true,
  autosave: true,
  autosaveDelay: 500,
  confirmDelete: true,
  showDates: true,
  compactSidebar: false,
  fontSize: 15,
  lineHeight: 1.6
};

const DEFAULT_NOTE_COLOR = "#171923";

const NOTE_COLORS = {
  basic: [
    "#171923", "#202433", "#292D3E",
    "#34394D", "#41475C", "#52596F"
  ],
  red: [
    "#3D2028", "#572630", "#71313B",
    "#873E4C", "#A34D60", "#BD6377"
  ],
  orange: [
    "#493020", "#633D24", "#80502A",
    "#9D6531", "#B9823C", "#D29B4D"
  ],
  yellow: [
    "#48401F", "#625525", "#7C6A2D",
    "#97813A", "#B49B4B", "#D0B65F"
  ],
  green: [
    "#203B31", "#28513E", "#32694D",
    "#3D815E", "#4A9A70", "#60B486"
  ],
  blue: [
    "#202E49", "#263D60", "#304F79",
    "#3A6394", "#4778B0", "#5A91CC"
  ],
  purple: [
    "#322442", "#45305C", "#594078",
    "#705197", "#8766B4", "#A080CE"
  ],
  pink: [
    "#48283D", "#62334F", "#7C4164",
    "#985078", "#B66191", "#D47BA9"
  ]
};

const listButtons = {
  bullet: $("bulletButton"),
  number: $("numberButton"),
  checkbox: $("checkboxButton"),
  subpoint: $("subpointButton")
};

/* ============================================================
   2. STAN APLIKACJI
   ============================================================ */

let notes = [];
let trash = [];

let activeNoteId = null;
let currentView = "notes";
let activeListType = "";

let selectedTrashIds = new Set();
let selectedImage = null;
let imageDrag = null;

let savedRange = null;
let modalAction = null;
let saveTimer = null;
let pendingImportNoteId = null;

let settings = { ...DEFAULT_SETTINGS };

const noteHistories = new Map();

let appInitialized = false;
let searchTimer = null;
let lastSavedSnapshot = null;
let searchMatches = [];
let searchMatchIndex = 0;
let currentSearchQuery = "";

/* ============================================================
   3. NARZĘDZIA
   ============================================================ */

function makeId() {
  return (
    Date.now().toString(36) +
    Math.random().toString(36).slice(2)
  );
}

function safeElement(id) {
  return document.getElementById(id);
}

function safeText(value) {
  return String(value ?? "");
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isValidColor(color) {
  return (
    typeof color === "string" &&
    CSS.supports("color", color)
  );
}

function normalizeColor(color) {
  if (!isValidColor(color)) {
    return DEFAULT_NOTE_COLOR;
  }

  return color.trim();
}

function escapeHTML(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function debounce(callback, delay = 300) {
  let timer;

  return (...args) => {
    clearTimeout(timer);

    timer = setTimeout(() => {
      callback(...args);
    }, delay);
  };
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getTimestamp() {
  return Date.now();
}

function saveFolders() {
  localStorage.setItem(
    FOLDERS_KEY,
    JSON.stringify(folders)
  );
}

function createFolder(name) {
  const folder = {
    id: crypto.randomUUID(),
    name: name.trim(),
    color: "#8b5cf6",
    createdAt: Date.now()
  };

  if (!folder.name) return;

  folders.push(folder);
  saveFolders();
  renderFolders();
}

function deleteFolder(id) {
  folders = folders.filter(
    folder => folder.id !== id
  );

  notes.forEach(note => {
    if (note.folderId === id) {
      note.folderId = null;
    }
  });

  saveFolders();
  saveStorage();
  renderFolders();
  renderNotes();
}

function renameFolder(id, newName) {
  const folder = folders.find(
    folder => folder.id === id
  );

  if (!folder || !newName.trim()) return;

  folder.name = newName.trim();

  saveFolders();
  renderFolders();
}

function selectFolder(id) {
  activeFolderId = id;
  renderFolders();
  renderNotes();
}

function moveNoteToFolder(noteId, folderId) {
  const note = notes.find(n => n.id === noteId);

  if (!note) return;

  note.folderId = folderId === "all"
    ? null
    : folderId;

  note.updated = Date.now();

  saveNotes();
  renderNotes();

  setSaveStatus("Notatka przeniesiona do folderu 📁");
}



function renderFolders() {
  const container = $("foldersList");
  if (!container) return;

  container.innerHTML = "";

  // WSZYSTKIE NOTATKI
  const allWrapper = document.createElement("div");
  allWrapper.className = "folder-row";

  const allButton = document.createElement("button");
  allButton.type = "button";
  allButton.className = "folder-item";
  allButton.dataset.folderId = "all";

  if (activeFolderId === "all") {
    allWrapper.classList.add("active");
    allButton.classList.add("active");
  }

  allButton.innerHTML = `
    <span class="folder-icon">▦</span>
    <span class="folder-name">Wszystkie notatki</span>
  `;

  allButton.addEventListener("click", () => {
    selectFolder("all");
  });

  allWrapper.appendChild(allButton);
  container.appendChild(allWrapper);

  // POZOSTAŁE FOLDERY
  folders.forEach(folder => {
    const wrapper = document.createElement("div");
    wrapper.className = "folder-row";

    if (activeFolderId === folder.id) {
      wrapper.classList.add("active");
    }

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "folder-item";

    if (activeFolderId === folder.id) {
      selectButton.classList.add("active");
    }

    const icon = document.createElement("span");
    icon.className = "folder-icon";

    icon.innerHTML = `
      <svg viewBox="0 0 24 24" width="21" height="21"
        fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 6.5C3 5.67 3.67 5 4.5 5H9L11 7H19.5C20.33 7 21 7.67 21 8.5V18C21 18.83 20.33 19.5 19.5 19.5H4.5C3.67 19.5 3 18.83 3 18V6.5Z"
          fill="${folder.color || "#668cff"}"
          fill-opacity=".25"
          stroke="${folder.color || "#668cff"}"
          stroke-width="1.7"
          stroke-linejoin="round"/>
      </svg>
    `;

    const name = document.createElement("span");
    name.className = "folder-name";
    name.textContent = folder.name;

    selectButton.append(icon, name);

    selectButton.addEventListener("click", () => {
      selectFolder(folder.id);
    });

    const menuButton = document.createElement("button");
    menuButton.type = "button";
    menuButton.className = "folder-menu";
    menuButton.textContent = "⋯";
    menuButton.title = "Opcje folderu";

    menuButton.addEventListener("click", event => {
      event.stopPropagation();

      document.querySelectorAll(".folder-context-menu").forEach(menu => {
        menu.remove();
      });

      const popup = document.createElement("div");
      popup.className = "folder-context-menu";

      popup.innerHTML = `
        <button type="button" class="folder-action rename">
          ✏️ <span>Zmień nazwę</span>
        </button>
        <button type="button" class="folder-action color">
          🎨 <span>Zmień kolor</span>
        </button>
        <div class="folder-menu-divider"></div>
        <button type="button" class="folder-action delete">
          🗑️ <span>Usuń folder</span>
        </button>
      `;

      wrapper.appendChild(popup);

      popup.querySelector(".rename").addEventListener("click", () => {
        const newName = prompt("Nowa nazwa folderu:", folder.name);

        if (newName && newName.trim()) {
          renameFolder(folder.id, newName);
        }

        popup.remove();
      });

      popup.querySelector(".color").addEventListener("click", () => {
        popup.innerHTML = `
          <div class="folder-palette-title">WYBIERZ KOLOR</div>
          <div class="folder-mini-palette">
            ${[
              "#668cff", "#3478f6", "#42b9c9",
              "#54b98b", "#a6c94b", "#e9a34b",
              "#e5c34b", "#e66b91", "#d94b91",
              "#b83245", "#a477ed", "#8051b5",
              "#583b86", "#ef91bd", "#65b9a2",
              "#2876bd", "#858694", "#30313d"
            ].map(color => `
              <button
                type="button"
                class="folder-mini-color ${folder.color === color ? "selected" : ""}"
                data-color="${color}"
                style="--folder-color:${color}"
                title="${color}">
              </button>
            `).join("")}
          </div>
        `;

        popup.querySelectorAll(".folder-mini-color").forEach(button => {
          button.addEventListener("click", () => {
            folder.color = button.dataset.color;
            saveFolders();
            renderFolders();
          });
        });
      });

      popup.querySelector(".delete").addEventListener("click", () => {
        const confirmed = confirm(
          `Czy na pewno usunąć folder "${folder.name}"?`
        );

        if (confirmed) {
          deleteFolder(folder.id);
        } else {
          popup.remove();
        }
      });
    });

    wrapper.append(selectButton, menuButton);
    container.appendChild(wrapper);
  });
}



/* ============================================================
   4. NORMALIZACJA NOTATEK
   ============================================================ */

function normalizeNote(note = {}) {
  const validListTypes = [
    "",
    "bullet",
    "number",
    "checkbox",
    "subpoint"
  ];

  return {
    id: safeText(note.id) || makeId(),
    title: safeText(note.title),
    content: safeText(note.content),
    color: normalizeColor(note.color),

    listType: validListTypes.includes(note.listType)
      ? note.listType
      : "",

    created: Number.isFinite(Number(note.created))
      ? Number(note.created)
      : getTimestamp(),

    updated: Number.isFinite(Number(note.updated))
      ? Number(note.updated)
      : getTimestamp(),

    folderId: typeof note.folderId === "string"
      ? note.folderId
      : null,

    locked: note.locked === true
  };
}

function cloneNote(note) {
  return structuredClone(note);
}

function getActiveNote() {
  return notes.find(note => note.id === activeNoteId) || null;
}

function getNoteById(id) {
  return notes.find(note => note.id === id) || null;
}

function getTrashNoteById(id) {
  return trash.find(note => note.id === id) || null;
}

/* ============================================================
   5. USTAWIENIA
   ============================================================ */

function loadSettings() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(SETTINGS_KEY) || "{}"
    );

    settings = {
      ...DEFAULT_SETTINGS,
      ...saved
    };

    if (!["dark", "light", "purple"].includes(settings.theme)) {
      settings.theme = "dark";
    }

    settings.editorWidth = clamp(
      Number(settings.editorWidth) || 850,
      600,
      1200
    );

    settings.autosaveDelay = clamp(
      Number(settings.autosaveDelay) || 500,
      200,
      5000
    );

    settings.fontSize = clamp(
      Number(settings.fontSize) || 15,
      10,
      30
    );

    settings.lineHeight = clamp(
      Number(settings.lineHeight) || 1.6,
      1,
      3
    );

  } catch (error) {
    console.error("Błąd ustawień:", error);
    settings = { ...DEFAULT_SETTINGS };
  }

  applySettings();
  updateSettingsControls();
}

function saveSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify(settings)
    );

    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

function applySettings() {
  document.body.dataset.theme = settings.theme;

  document.documentElement.style.setProperty(
    "--editor-width",
    `${settings.editorWidth}px`
  );

  document.documentElement.style.setProperty(
    "--editor-font-size",
    `${settings.fontSize}px`
  );

  document.documentElement.style.setProperty(
    "--editor-line-height",
    String(settings.lineHeight)
  );

  document.body.classList.toggle(
    "animations-disabled",
    !settings.animations
  );

  document.body.classList.toggle(
    "compact-sidebar",
    settings.compactSidebar
  );
}

function updateSettingsControls() {
  if ($("themeSelect")) {
    $("themeSelect").value = settings.theme;
  }

  if ($("editorWidthRange")) {
    $("editorWidthRange").value = settings.editorWidth;
  }

  if ($("editorWidthValue")) {
    $("editorWidthValue").textContent =
      `${settings.editorWidth} px`;
  }
}

function openSettings() {
  $("settingsModal")?.classList.remove("hidden");
}

function closeSettings() {
  $("settingsModal")?.classList.add("hidden");
}

function resetSettings() {
  settings = { ...DEFAULT_SETTINGS };

  applySettings();
  updateSettingsControls();
  saveSettings();

  setSaveStatus("Przywrócono ustawienia domyślne");
}

function initSettingsEvents() {
  $("openSettings")?.addEventListener("click", openSettings);

  $("closeSettings")?.addEventListener(
    "click",
    closeSettings
  );

  $("settingsModal")?.addEventListener("click", event => {
    if (event.target === $("settingsModal")) {
      closeSettings();
    }
  });

  $("themeSelect")?.addEventListener("change", event => {
    settings.theme = event.target.value;

    applySettings();
    saveSettings();
  });

  $("editorWidthRange")?.addEventListener("input", event => {
    settings.editorWidth = Number(event.target.value);

    updateSettingsControls();
    applySettings();
    saveSettings();
  });

  $("resetSettings")?.addEventListener(
    "click",
    resetSettings
  );

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;

    closeSettings();
    closeModal();
    closeMenus();
    closeExportMenu();
  });
}

/* ============================================================
   6. ZAPIS I ODCZYT
   ============================================================ */

function loadStorage() {
  try {
    const storedNotes = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    const storedTrash = JSON.parse(
      localStorage.getItem(TRASH_KEY) || "[]"
    );

    notes = Array.isArray(storedNotes)
      ? storedNotes.map(normalizeNote)
      : [];

    trash = Array.isArray(storedTrash)
      ? storedTrash.map(normalizeNote)
      : [];

  } catch (error) {
    console.error("Błąd odczytu danych:", error);

    notes = [];
    trash = [];
  }

  if (!notes.length) {
    notes.push(normalizeNote({
      title: "Pierwsza notatka",
      content: ""
    }));
  }

  saveNotes();
  saveTrash();
}

function saveNotes() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(notes)
    );

    updateCounts();

    return true;

  } catch (error) {
    console.error("Błąd zapisu notatek:", error);

    setSaveStatus(
      "Brak miejsca na zapis! Usuń część obrazków."
    );

    return false;
  }
}

function saveTrash() {
  try {
    localStorage.setItem(
      TRASH_KEY,
      JSON.stringify(trash)
    );

    updateCounts();

    return true;

  } catch (error) {
    console.error("Błąd zapisu kosza:", error);
    return false;
  }
}

function updateCounts() {
  if ($("notesCount")) {
    $("notesCount").textContent = notes.length;
  }

  if ($("trashCount")) {
    $("trashCount").textContent = trash.length;
  }

  if ($("selectedTrashCount")) {
    $("selectedTrashCount").textContent =
      `${selectedTrashIds.size} zaznaczonych`;
  }
}

function setSaveStatus(message) {
  if (!$("saveStatus")) return;

  $("saveStatus").textContent = message;
}

/* ============================================================
   7. HISTORIA EDYCJI
   ============================================================ */

function getEditorSnapshot() {
  return {
    title: $("noteTitle")?.value || "",

    content: $("noteContent")?.innerHTML || "",

    color: getActiveNote()?.color || DEFAULT_NOTE_COLOR,

    listType: activeListType
  };
}

function getHistory() {
  if (!activeNoteId) return null;

  if (!noteHistories.has(activeNoteId)) {
    noteHistories.set(activeNoteId, {
      stack: [getEditorSnapshot()],
      index: 0
    });
  }

  return noteHistories.get(activeNoteId);
}

function snapshotsEqual(a, b) {
  if (!a || !b) return false;

  return (
    a.title === b.title &&
    a.content === b.content &&
    a.color === b.color &&
    a.listType === b.listType
  );
}

function recordHistory() {
  if (!activeNoteId || currentView !== "notes") {
    return;
  }

  const history = getHistory();
  if (!history) return;

  const snapshot = getEditorSnapshot();
  const current = history.stack[history.index];

  if (current && snapshotsEqual(current, snapshot)) {
    return;
  }

  history.stack = history.stack.slice(
    0,
    history.index + 1
  );

  history.stack.push(snapshot);

  if (history.stack.length > HISTORY_LIMIT) {
    history.stack.shift();
  }

  history.index = history.stack.length - 1;
}

function restoreHistorySnapshot(snapshot) {
  const note = getActiveNote();

  if (!note || !snapshot || note.locked) return;

  clearTimeout(saveTimer);
  saveTimer = null;

  note.title = snapshot.title;
  note.content = snapshot.content;
  note.color = normalizeColor(snapshot.color);
  note.listType = snapshot.listType;
  note.updated = getTimestamp();

  activeListType = snapshot.listType;

  $("noteTitle").value = snapshot.title;
  $("noteContent").innerHTML = snapshot.content;

  $("noteContent").style.backgroundColor = note.color;

  updateNoteColorSelection(note.color);

  clearSelectedImage();
  updateImageLayout();
  updateListTypeButtons();

  saveNotes();

  $("noteDate").textContent =
    `Ostatnia edycja: ${formatDate(note.updated)}`;

  setSaveStatus("Zapisano");

  renderNotes();
}

function undoChange() {
  if (
    currentView !== "notes" ||
    !activeNoteId
  ) {
    return;
  }

  const note = getActiveNote();

  if (!note || note.locked) return;

  clearTimeout(saveTimer);
  saveTimer = null;

  saveActiveNote();
  recordHistory();

  const history = getHistory();

  if (!history || history.index <= 0) {
    setSaveStatus("Nie ma już czego cofnąć");
    return;
  }

  history.index--;

  restoreHistorySnapshot(
    history.stack[history.index]
  );
}

function redoChange() {
  if (
    currentView !== "notes" ||
    !activeNoteId
  ) {
    return;
  }

  const note = getActiveNote();

  if (!note || note.locked) return;

  clearTimeout(saveTimer);
  saveTimer = null;

  saveActiveNote();
  recordHistory();

  const history = getHistory();

  if (
    !history ||
    history.index >= history.stack.length - 1
  ) {
    setSaveStatus("Nie ma już czego przywrócić");
    return;
  }

  history.index++;

  restoreHistorySnapshot(
    history.stack[history.index]
  );
}

function handleUndoRedo(event) {
  if (!(event.ctrlKey || event.metaKey)) return;

  if (event.key.toLowerCase() !== "z") return;

  if (
    currentView !== "notes" ||
    !activeNoteId
  ) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  if (event.shiftKey) {
    redoChange();
  } else {
    undoChange();
  }
}

/* ============================================================
   8. PODGLĄD NOTATEK
   ============================================================ */

function getPreview(content) {
  const temp = document.createElement("div");

  temp.innerHTML = content || "";

  temp.querySelectorAll(".note-image").forEach(image => {
    image.remove();
  });

  return (
    temp.innerText ||
    "Pusta notatka"
  ).trim().slice(0, 75);
}

function getSearchableText(note) {
  const temp = document.createElement("div");
  temp.innerHTML = note.content || "";

  temp.querySelectorAll(".note-image").forEach(image => {
    image.remove();
  });

  return [
    note.title,
    temp.innerText || temp.textContent || ""
  ].join(" ").toLowerCase();
}

/* ============================================================
   9. RENDEROWANIE NOTATEK
   ============================================================ */


function renderNotes() {
  const list = $("notesList");

  if (!list) return;

  const query = (
    $("search")?.value || ""
  ).toLowerCase().trim();

  list.innerHTML = "";

  const filtered = notes.filter(note => {
  const matchesSearch =
    getSearchableText(note).includes(query);

  const matchesFolder =
    activeFolderId === "all" ||
    (note.folderId || null) === activeFolderId;

  return matchesSearch && matchesFolder;
});

  filtered.forEach(note => {
    const item = document.createElement("div");

    item.className =
      "note-item" +
      (
        currentView === "notes" &&
        note.id === activeNoteId
          ? " selected"
          : ""
      ) +
      (
        note.locked
          ? " locked-note"
          : ""
      );

    item.dataset.noteId = note.id;

    const title = document.createElement("span");

    title.className = "note-item-title";

    title.textContent =
      (note.locked ? "🔒 " : "") +
      (note.title || "Bez tytułu");

    const preview = document.createElement("span");

    preview.className = "note-item-preview";

    preview.textContent = note.locked
      ? "Zablokowana notatka"
      : getPreview(note.content);

    const date = document.createElement("span");

    date.className = "note-item-date";

    date.textContent = formatDate(note.updated);

    const moreButton = document.createElement("button");

    moreButton.className = "note-more-button";
    moreButton.type = "button";
    moreButton.textContent = "⋯";
    moreButton.title = "Więcej opcji";

    const menu = document.createElement("div");

    menu.className = "note-more-menu hidden";

    /* BLOKOWANIE */

    const lockButton = document.createElement("button");

    lockButton.type = "button";

    lockButton.textContent = note.locked
      ? "🔓 Odblokuj notatkę"
      : "🔒 Zablokuj notatkę";

    lockButton.addEventListener("click", event => {
      event.stopPropagation();

      const isActive = note.id === activeNoteId;

      if (isActive) {
        saveActiveNote();
      }

      note.locked = !note.locked;

      saveNotes();

      closeExportMenu();

      if (isActive) {
        openNote(note.id);
      } else {
        renderNotes();
      }

      setSaveStatus(
        note.locked
          ? "Notatka zablokowana 🔒"
          : "Notatka odblokowana 🔓"
      );
    });

    /* EKSPORT */

    const exportButton = document.createElement("button");

    exportButton.type = "button";
    exportButton.textContent = "📤 Eksport";

    exportButton.addEventListener("click", event => {
      event.stopPropagation();

      if (note.id === activeNoteId) {
        saveActiveNote();
      }

      const safeTitle = (
        note.title || "Bez_tytulu"
      )
        .replace(/[\\/:*?"<>|]/g, "_")
        .trim()
        .replace(/\s+/g, "_")
        .slice(0, 60);

      exportNotes(
        [note],
        `Notatnik_${safeTitle || "Bez_tytulu"}.json`
      );

      closeExportMenu();
    });

    /* IMPORT */

    const importButton = document.createElement("button");

    importButton.type = "button";
    importButton.textContent = "📥 Import";

    importButton.addEventListener("click", event => {
      event.stopPropagation();

      pendingImportNoteId = note.id;

      const input = $("importFileInput");

      if (!input) {
        setSaveStatus("Nie znaleziono pola importu.");
        return;
      }

      input.value = "";
      input.click();

      closeExportMenu();
    });

    /* USUWANIE */

    const deleteButton = document.createElement("button");

    deleteButton.type = "button";
    deleteButton.textContent = "🗑️ Usuń";
    deleteButton.className = "note-delete-option";

    deleteButton.addEventListener("click", event => {
      event.stopPropagation();

      // Zapisz notatkę przed przeniesieniem do kosza
      if (note.id === activeNoteId) {
        saveActiveNote();
      }

      const noteIndex = notes.findIndex(
        n => n.id === note.id
      );

      if (noteIndex === -1) return;

      const [deletedNote] = notes.splice(noteIndex, 1);

      trash.push({
        ...deletedNote,
        deletedAt: Date.now()
      });

      if (note.id === activeNoteId) {
        activeNoteId = null;

        if ($("noteTitle")) {
          $("noteTitle").value = "";
        }

        if ($("noteContent")) {
          $("noteContent").innerHTML = "";
        }
      }

      saveNotes();
      saveTrash();

      closeExportMenu();

      renderNotes();
      renderTrash();

      updateCounts();

      setSaveStatus("Notatka przeniesiona do kosza 🗑️");
    });

        // PRZENOSZENIE DO FOLDERU
    const moveButton = document.createElement("button");
    moveButton.type = "button";
    moveButton.textContent = "📁 Przenieś do folderu";

    const folderSelect = document.createElement("select");
    folderSelect.className = "note-folder-select";
    folderSelect.innerHTML = `
      <option value="all">Bez folderu</option>
    `;

    folders.forEach(folder => {
      const option = document.createElement("option");
      option.value = folder.id;
      option.textContent = folder.name;
      folderSelect.appendChild(option);
    });

    folderSelect.value = note.folderId || "all";

    folderSelect.addEventListener("click", event => {
      event.stopPropagation();
    });

    folderSelect.addEventListener("change", () => {
      moveNoteToFolder(note.id, folderSelect.value);
      closeExportMenu();
    });

    menu.append(
      lockButton,
      exportButton,
      importButton,
      moveButton,
      folderSelect,
      deleteButton
    );

    moveButton.addEventListener("click", event => {
      event.stopPropagation();
      folderSelect.focus();
      folderSelect.click();
    });

    moreButton.addEventListener("click", event => {
      event.stopPropagation();

      const wasOpen = !menu.classList.contains("hidden");

      closeExportMenu();

      if (!wasOpen) {
        menu.classList.remove("hidden");
      }
    });

    menu.addEventListener("click", event => {
      event.stopPropagation();
    });

    item.addEventListener("click", event => {
      if (
        event.target.closest("button") ||
        event.target.closest(".note-more-menu")
      ) {
        return;
      }

      openNote(note.id);
    });

    item.append(
      title,
      preview,
      date,
      moreButton,
      menu
    );

    list.appendChild(item);
  });

  if (!filtered.length) {
    const empty = document.createElement("div");

    empty.className = "empty-list";

    empty.textContent = query
      ? "Nie znaleziono notatek."
      : "Brak notatek.";

    list.appendChild(empty);
  }

  updateCounts();
}


/* ============================================================
   10. WYSZUKIWARKA — CTRL + F
   ============================================================ */

function clearSearchHighlight() {
  if (!CSS.highlights) return;

  CSS.highlights.delete("notatnik-search");
  CSS.highlights.delete("notatnik-search-active");
}

function getTextMatches(editor, query) {
  const ranges = [];

  if (!editor || !query) return ranges;

  const walker = document.createTreeWalker(
    editor,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;

        if (!parent) return NodeFilter.FILTER_REJECT;

        if (
          parent.closest(
            ".note-image, script, style"
          )
        ) {
          return NodeFilter.FILTER_REJECT;
        }

        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );

  const normalizedQuery = query.toLowerCase();

  let node;

  while ((node = walker.nextNode())) {
    const text = node.textContent.toLowerCase();
    let position = 0;

    while (true) {
      const index = text.indexOf(
        normalizedQuery,
        position
      );

      if (index === -1) break;

      const range = document.createRange();

      range.setStart(node, index);
      range.setEnd(node, index + query.length);

      ranges.push(range);

      position = index + query.length;
    }
  }

  return ranges;
}

function highlightCurrentSearch() {
  clearSearchHighlight();

  if (
    !currentSearchQuery ||
    currentView !== "notes"
  ) {
    return;
  }

  const note = getActiveNote();

  if (!note) return;

  const editor = $("noteContent");

  const ranges = getTextMatches(
    editor,
    currentSearchQuery
  );

  if (!ranges.length) return;

  if (!CSS.highlights || typeof Highlight === "undefined") {
    setSaveStatus("Podświetlanie nieobsługiwane przez przeglądarkę");
    return;
  }

  const allMatches = new Highlight(...ranges);

  CSS.highlights.set(
    "notatnik-search",
    allMatches
  );

  const activeRange = ranges[0];

  const activeMatch = new Highlight(activeRange);

  CSS.highlights.set(
    "notatnik-search-active",
    activeMatch
  );

  activeRange.startContainer.parentElement?.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

function performSearch() {
  const query = $("search")?.value.trim() || "";

  currentSearchQuery = query;

  searchMatches = [];
  searchMatchIndex = 0;

  clearSearchHighlight();

  if (!query) {
    renderNotes();
    return;
  }

  const normalizedQuery = query.toLowerCase();

  searchMatches = notes.filter(note =>
    getSearchableText(note).includes(normalizedQuery)
  );

  renderNotes();

  if (!searchMatches.length) {
    setSaveStatus("Nie znaleziono tekstu");
    return;
  }

  const firstMatch = searchMatches[0];

  openNote(firstMatch.id);

  highlightCurrentSearch();

  setSaveStatus(
    `Znaleziono ${searchMatches.length} notatek`
  );
}

function nextSearchMatch(direction = 1) {
  if (!searchMatches.length) return;

  searchMatchIndex =
    (
      searchMatchIndex +
      direction +
      searchMatches.length
    ) % searchMatches.length;

  const note = searchMatches[searchMatchIndex];

  openNote(note.id);

  highlightCurrentSearch();

  setSaveStatus(
    `Wynik ${searchMatchIndex + 1} z ${searchMatches.length}`
  );
}

function clearSearch() {
  if (!$("search")) return;

  $("search").value = "";

  currentSearchQuery = "";
  searchMatches = [];
  searchMatchIndex = 0;

  clearSearchHighlight();

  renderNotes();

  $("search").focus();
}

function initSearchEvents() {
  $("search")?.addEventListener(
    "input",
    debounce(performSearch, 150)
  );

  $("search")?.addEventListener(
    "keydown",
    event => {
      if (event.key === "Enter") {
        event.preventDefault();

        nextSearchMatch(
          event.shiftKey ? -1 : 1
        );
      }

      if (event.key === "Escape") {
        event.preventDefault();
        clearSearch();
      }
    }
  );
}

/* ============================================================
   11. OTWIERANIE NOTATKI
   ============================================================ */

function openNote(id) {
  if (currentView === "notes") {
    saveActiveNote();
  }

  const note = getNoteById(id);

  if (!note) return;

  currentView = "notes";

  $("trashView").classList.add("hidden");
  $("editorView").classList.remove("hidden");

  $("trashActions").classList.add("hidden");
  $("editorActions").classList.remove("hidden");

  activeNoteId = note.id;

  activeListType = note.listType || "";

  $("noteTitle").readOnly = note.locked;

  $("noteContent").contentEditable =
    note.locked ? "false" : "true";

  $("noteTitle").value = note.title;

  $("noteContent").innerHTML = note.content;

  $("noteContent").style.backgroundColor =
    normalizeColor(note.color);

  updateNoteColorSelection(note.color);

  $("noteDate").textContent =
    `Ostatnia edycja: ${formatDate(note.updated)}`;

  const deleteButton = $("deleteNote");

  deleteButton.classList.remove("locked-shake");

  deleteButton.classList.toggle(
    "locked-delete",
    note.locked
  );

  clearSelectedImage();

  updateImageLayout();
  updateListTypeButtons();

  getHistory();

  renderNotes();

  setSaveStatus(
    note.locked
      ? "Notatka zablokowana 🔒"
      : "Zapisano"
  );

  lastSavedSnapshot = getEditorSnapshot();
  if (currentSearchQuery) {
  requestAnimationFrame(() => {
    highlightCurrentSearch();
  });
}
}

/* ============================================================
   12. TWORZENIE NOTATEK
   ============================================================ */

function createNote() {
  saveActiveNote();

  const note = normalizeNote({
    title: "",
    content: "",
    color: DEFAULT_NOTE_COLOR,

    folderId: activeFolderId === "all"
      ? null
      : activeFolderId
  });

  notes.unshift(note);

  saveNotes();
  noteHistories.delete(note.id);

  openNote(note.id);

  $("noteTitle").focus();

  setSaveStatus("Nowa notatka utworzona");
}

function duplicateNote(id) {
  const source = getNoteById(id);

  if (!source || source.locked) return;

  const copy = normalizeNote({
    ...source,
    id: makeId(),
    title: `${source.title || "Bez tytułu"} — kopia`,
    created: getTimestamp(),
    updated: getTimestamp(),
    locked: false
  });

  notes.unshift(copy);

  saveNotes();

  openNote(copy.id);

  setSaveStatus("Utworzono kopię notatki");
}

/* ============================================================
   13. AUTOMATYCZNY ZAPIS
   ============================================================ */

function scheduleSave() {
  const note = getActiveNote();

  if (!note || note.locked) return;

  if (!settings.autosave) {
    setSaveStatus("Niezapisane zmiany");
    return;
  }

  setSaveStatus("Zapisywanie...");

  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    saveTimer = null;

    saveActiveNote();

    recordHistory();

  }, settings.autosaveDelay || HISTORY_DELAY);
}

function syncCheckboxStates() {
  $("noteContent")
    .querySelectorAll(
      ".check-line input[type='checkbox']"
    )
    .forEach(input => {
      if (input.checked) {
        input.setAttribute("checked", "");
      } else {
        input.removeAttribute("checked");
      }
    });
}

function saveActiveNote() {
  const note = getActiveNote();

  if (
    !note ||
    currentView !== "notes" ||
    note.locked
  ) {
    return;
  }

  clearTimeout(saveTimer);

  saveTimer = null;

  syncCheckboxStates();

  note.title = $("noteTitle").value;

  note.content = $("noteContent").innerHTML;

  note.updated = getTimestamp();

  note.listType = activeListType;

  if (!saveNotes()) return;

  renderNotes();

  $("noteDate").textContent =
    `Ostatnia edycja: ${formatDate(note.updated)}`;

  setSaveStatus("Zapisano");

  lastSavedSnapshot = getEditorSnapshot();
}

/* ============================================================
   14. KOLORY NOTATEK
   ============================================================ */

function setNoteColor(color) {
  const note = getActiveNote();

  if (!note || note.locked) {
    setSaveStatus("Nie można zmienić koloru zablokowanej notatki");
    return;
  }

  if (!isValidColor(color)) {
    setSaveStatus("Nieprawidłowy kolor");
    return;
  }

  const normalizedColor = color.trim();

  if (
    note.color.toLowerCase() ===
    normalizedColor.toLowerCase()
  ) {
    closeMenus();
    return;
  }

  note.color = normalizedColor;

  $("noteContent").style.backgroundColor =
    normalizedColor;

  updateNoteColorSelection(normalizedColor);

  scheduleSave();

  closeMenus();
}

function updateNoteColorSelection(color) {
  const normalized = normalizeColor(color).toLowerCase();

  document.querySelectorAll("[data-note-color]").forEach(button => {
    const selected =
      normalizeColor(button.dataset.noteColor).toLowerCase() ===
      normalized;

    button.classList.toggle(
      "selected-color",
      selected
    );

    button.setAttribute(
      "aria-pressed",
      String(selected)
    );

    button.title = selected
      ? "Aktualny kolor"
      : `Ustaw kolor ${button.dataset.noteColor}`;
  });
}

function resetNoteColor() {
  setNoteColor(DEFAULT_NOTE_COLOR);
}

function getNoteColor() {
  return getActiveNote()?.color || DEFAULT_NOTE_COLOR;
}

function getNoteColorPalette() {
  return Object.values(NOTE_COLORS).flat();
}

function applyPaletteColor(color) {
  setNoteColor(color);
}

function initNoteColorPalette() {
  document.querySelectorAll("[data-note-color]").forEach(button => {
    button.addEventListener("click", () => {
      applyPaletteColor(button.dataset.noteColor);
    });
  });
}

/* ============================================================
   15. ZMIANA ROZMIARU TEKSTU
   ============================================================ */

function changeSelectedFontSize(direction) {
  const editor = $("noteContent");

  const note = getActiveNote();

  if (!note || note.locked) return;

  const selection = window.getSelection();

  let range = null;

  if (
    selection &&
    selection.rangeCount &&
    !selection.isCollapsed
  ) {
    range = selection.getRangeAt(0).cloneRange();
  } else if (savedRange) {
    range = savedRange.cloneRange();
  }

  if (
    !range ||
    !editor.contains(range.commonAncestorContainer)
  ) {
    setSaveStatus("Najpierw zaznacz tekst");
    return;
  }

  try {
    const walker = document.createTreeWalker(
      editor,
      NodeFilter.SHOW_TEXT
    );

    const selectedNodes = [];

    let node;

    while ((node = walker.nextNode())) {
      const startPosition = range.comparePoint(node, 0);

      const endPosition = range.comparePoint(
        node,
        node.length
      );

      if (
        startPosition === 1 ||
        endPosition === -1
      ) {
        continue;
      }

      const start =
        range.startContainer === node
          ? range.startOffset
          : 0;

      const end =
        range.endContainer === node
          ? range.endOffset
          : node.length;

      if (start < end) {
        selectedNodes.push({
          node,
          start,
          end
        });
      }
    }

    if (!selectedNodes.length) return;

    const firstParent =
      selectedNodes[0].node.parentElement;

    const currentSize =
      parseFloat(
        getComputedStyle(firstParent).fontSize
      ) || settings.fontSize;

    const newSize = clamp(
      currentSize + direction,
      8,
      100
    );

    const resultingNodes = [];

    selectedNodes.forEach(item => {
      let textNode = item.node;

      if (item.end < textNode.length) {
        textNode.splitText(item.end);
      }

      if (item.start > 0) {
        textNode = textNode.splitText(item.start);
      }

      let wrapper = textNode.parentElement.closest(
        "span[data-note-font-size]"
      );

      if (
        wrapper &&
        editor.contains(wrapper)
      ) {
        wrapper.style.fontSize = `${newSize}px`;
      } else {
        wrapper = document.createElement("span");

        wrapper.dataset.noteFontSize = "true";

        wrapper.style.fontSize = `${newSize}px`;

        textNode.parentNode.insertBefore(
          wrapper,
          textNode
        );

        wrapper.appendChild(textNode);
      }

      resultingNodes.push(textNode);
    });

    const newRange = document.createRange();

    newRange.setStart(
      resultingNodes[0],
      0
    );

    const lastNode =
      resultingNodes[resultingNodes.length - 1];

    newRange.setEnd(
      lastNode,
      lastNode.length
    );

    selection.removeAllRanges();

    selection.addRange(newRange);

    savedRange = newRange.cloneRange();

    scheduleSave();

  } catch (error) {
    console.error("Błąd zmiany rozmiaru:", error);

    setSaveStatus("Błąd zmiany rozmiaru");
  }
}

/* ============================================================
   16. OBRAZKI — WYBÓR
   ============================================================ */

function clearSelectedImage() {
  if (selectedImage) {
    selectedImage.classList.remove(
      "selected-image"
    );
  }

  selectedImage = null;
}

function selectImage(wrapper) {
  if (selectedImage) {
    selectedImage.classList.remove(
      "selected-image"
    );
  }

  selectedImage = wrapper;

  selectedImage.classList.add(
    "selected-image"
  );
}

function updateImageLayout() {
  const editor = $("noteContent");

  if (!editor) return;

  let lowestPoint = 430;

  editor.querySelectorAll(".note-image").forEach(wrapper => {
    const top = parseFloat(wrapper.style.top) || 0;

    const height = wrapper.offsetHeight || 150;

    lowestPoint = Math.max(
      lowestPoint,
      top + height + 35
    );
  });

  editor.style.minHeight = `${lowestPoint}px`;
}

/* ============================================================
   17. OBRAZKI — KOMPRESJA
   ============================================================ */

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(
        new Error("Nie udało się odczytać pliku.")
      );
    };

    reader.onload = () => {
      const image = new Image();

      image.onerror = () => {
        reject(
          new Error("Nieprawidłowy obrazek.")
        );
      };

      image.onload = () => {
        const scale = Math.min(
          1,
          MAX_IMAGE_SIZE /
          Math.max(image.width, image.height)
        );

        const canvas = document.createElement("canvas");

        canvas.width = Math.round(
          image.width * scale
        );

        canvas.height = Math.round(
          image.height * scale
        );

        const context = canvas.getContext("2d");

        context.drawImage(
          image,
          0,
          0,
          canvas.width,
          canvas.height
        );

        resolve(
          canvas.toDataURL(
            "image/webp",
            0.82
          )
        );
      };

      image.src = reader.result;
    };

    reader.readAsDataURL(file);
  });
}

/* ============================================================
   18. OBRAZKI — IMPORT
   ============================================================ */

async function importImages(files) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  if (!files.length) return;

  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      continue;
    }

    try {
      setSaveStatus("Przygotowywanie obrazka...");

      const dataUrl = await compressImage(file);

      const wrapper = document.createElement("div");

      wrapper.className = "note-image";

      wrapper.contentEditable = "false";

      wrapper.dataset.noteImage = "true";

      wrapper.style.left = "20px";

      wrapper.style.top = "20px";

      wrapper.style.width = "280px";

      const image = document.createElement("img");

      image.src = dataUrl;

      image.alt = file.name;

      image.draggable = false;

      const removeButton = document.createElement("button");

      removeButton.className = "image-remove";

      removeButton.type = "button";

      removeButton.textContent = "✕";

      removeButton.title = "Usuń obrazek";

      const resizeHandle = document.createElement("div");

      resizeHandle.className = "image-resize-handle";

      resizeHandle.title = "Zmień rozmiar";

      wrapper.append(
        image,
        removeButton,
        resizeHandle
      );

      $("noteContent").appendChild(wrapper);

      image.addEventListener("load", updateImageLayout);

      selectImage(wrapper);

      updateImageLayout();

      scheduleSave();

    } catch (error) {
      console.error(error);

      setSaveStatus(
        "Nie udało się dodać obrazka"
      );
    }
  }

  saveActiveNote();

  recordHistory();

  $("imageInput").value = "";
}

/* ============================================================
   19. OBRAZKI — USUWANIE
   ============================================================ */

function removeSelectedImage() {
  if (!selectedImage) return;

  const note = getActiveNote();

  if (!note || note.locked) return;

  selectedImage.remove();

  clearSelectedImage();

  updateImageLayout();

  scheduleSave();

  recordHistory();
}

/* ============================================================
   20. OBRAZKI — PRZESUWANIE I ROZMIAR
   ============================================================ */

function handleImagePointerDown(event) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  const wrapper = event.target.closest(".note-image");

  if (
    !wrapper ||
    !$("noteContent").contains(wrapper)
  ) {
    return;
  }

  if (event.target.closest(".image-remove")) {
    event.preventDefault();

    event.stopPropagation();

    selectImage(wrapper);

    wrapper.remove();

    clearSelectedImage();

    updateImageLayout();

    scheduleSave();

    recordHistory();

    return;
  }

  if (event.target.closest(".image-resize-handle")) {
    event.preventDefault();

    event.stopPropagation();

    selectImage(wrapper);

    imageDrag = {
      type: "resize",

      wrapper,

      startX: event.clientX,

      startY: event.clientY,

      startWidth: wrapper.offsetWidth,

      startHeight: wrapper.offsetHeight
    };

    wrapper.setPointerCapture(event.pointerId);

    return;
  }

  event.preventDefault();

  event.stopPropagation();

  selectImage(wrapper);

  imageDrag = {
    type: "move",

    wrapper,

    startX: event.clientX,

    startY: event.clientY,

    startLeft: parseFloat(wrapper.style.left) || 0,

    startTop: parseFloat(wrapper.style.top) || 0
  };

  wrapper.setPointerCapture(event.pointerId);
}

function handleImagePointerMove(event) {
  if (!imageDrag) return;

  const dx = event.clientX - imageDrag.startX;

  const dy = event.clientY - imageDrag.startY;

  const wrapper = imageDrag.wrapper;

  if (imageDrag.type === "move") {
    const maxLeft = Math.max(
      0,
      $("noteContent").clientWidth -
      wrapper.offsetWidth
    );

    wrapper.style.left =
      `${clamp(
        imageDrag.startLeft + dx,
        0,
        maxLeft
      )}px`;

    wrapper.style.top =
      `${Math.max(
        0,
        imageDrag.startTop + dy
      )}px`;

  } else {
    const width = clamp(
      imageDrag.startWidth + dx,
      MIN_IMAGE_WIDTH,
      MAX_IMAGE_WIDTH
    );

    wrapper.style.width = `${width}px`;
  }

  updateImageLayout();
}

function handleImagePointerUp() {
  if (!imageDrag) return;

  imageDrag = null;

  scheduleSave();

  recordHistory();
}

/* ============================================================
   21. INICJALIZACJA OBRAZKÓW
   ============================================================ */

function initImageEvents() {
  $("addImageButton")?.addEventListener(
    "mousedown",
    event => event.preventDefault()
  );

  $("addImageButton")?.addEventListener(
    "click",
    () => $("imageInput").click()
  );

  $("imageInput")?.addEventListener(
    "change",
    event => {
      importImages(
        Array.from(event.target.files || [])
      );
    }
  );

  const editor = $("noteContent");

  editor.addEventListener(
    "pointerdown",
    handleImagePointerDown
  );

  editor.addEventListener(
    "pointermove",
    handleImagePointerMove
  );

  editor.addEventListener(
    "pointerup",
    handleImagePointerUp
  );

  editor.addEventListener(
    "pointercancel",
    handleImagePointerUp
  );

  editor.addEventListener("click", event => {
    if (event.target.closest(".note-image")) {
      return;
    }

    clearSelectedImage();
  });

  document.addEventListener("keydown", event => {
    if (
      !selectedImage ||
      currentView !== "notes"
    ) {
      return;
    }

    if (
      event.key === "Delete" ||
      event.key === "Backspace"
    ) {
      if (
        event.target.closest(
          "input, textarea"
        )
      ) {
        return;
      }

      event.preventDefault();

      removeSelectedImage();
    }
  });
}

/* ============================================================
   22. KOSZ — PRZENOSZENIE
   ============================================================ */

function moveActiveNoteToTrash() {
  const note = getActiveNote();

  if (!note) return;

  if (note.locked) {
    const button = $("deleteNote");

    button.classList.remove("locked-shake");

    void button.offsetWidth;

    button.classList.add("locked-shake");

    setSaveStatus(
      "🔒 Ta notatka jest zablokowana!"
    );

    setTimeout(() => {
      button.classList.remove("locked-shake");
    }, 450);

    return;
  }

  showModal(
    "Przenieść do kosza?",
    "Ta notatka zostanie przeniesiona do kosza. Możesz ją później przywrócić.",

    () => {
      trash.unshift({
        ...note,
        deletedAt: getTimestamp()
      });

      notes = notes.filter(
        item => item.id !== note.id
      );

      noteHistories.delete(note.id);

      activeNoteId = null;

      activeListType = "";

      clearSelectedImage();

      if (!notes.length) {
        notes.push(
          normalizeNote({
            title: "Nowa notatka",
            content: ""
          })
        );
      }

      saveNotes();

      saveTrash();

      openNote(notes[0].id);

      renderNotes();
    }
  );
}

/* ============================================================
   23. KOSZ — WIDOK
   ============================================================ */

function showTrashView() {
  saveActiveNote();

  currentView = "trash";

  $("editorView").classList.add("hidden");

  $("trashView").classList.remove("hidden");

  $("editorActions").classList.add("hidden");

  $("trashActions").classList.remove("hidden");

  clearSelectedImage();

  selectedTrashIds.clear();

  renderNotes();

  renderTrash();
}

function showNotesView() {
  currentView = "notes";

  $("trashView").classList.add("hidden");

  $("editorView").classList.remove("hidden");

  $("trashActions").classList.add("hidden");

  $("editorActions").classList.remove("hidden");

  if (!getActiveNote() && notes.length) {
    openNote(notes[0].id);
  }

  renderNotes();
}

/* ============================================================
   24. KOSZ — RENDEROWANIE
   ============================================================ */

function renderTrash() {
  const list = $("trashList");

  if (!list) return;

  list.innerHTML = "";

  $("emptyTrashMessage").classList.toggle(
    "hidden",
    trash.length !== 0
  );

  trash.forEach(note => {
    const item = document.createElement("div");

    item.className = "trash-item";

    item.dataset.noteId = note.id;

    item.style.cursor = "pointer";

    item.title = "Kliknij, aby przywrócić notatkę";

    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";

    checkbox.checked = selectedTrashIds.has(note.id);

    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        selectedTrashIds.add(note.id);
      } else {
        selectedTrashIds.delete(note.id);
      }

      updateTrashSelection();
    });

    const info = document.createElement("div");

    info.className = "trash-info";

    const title = document.createElement("strong");

    title.textContent =
      note.title || "Bez tytułu";

    const preview = document.createElement("span");

    preview.textContent = getPreview(note.content);

    info.append(title, preview);

    const restore = document.createElement("button");

    restore.className = "restore-button";

    restore.type = "button";

    restore.textContent = "Przywróć";

    item.append(
      checkbox,
      info,
      restore
    );

    list.appendChild(item);
  });

  list.onclick = event => {
    const checkbox = event.target.closest(
      "input[type='checkbox']"
    );

    if (checkbox) return;

    const item = event.target.closest(".trash-item");

    if (!item) return;

    openTrashNote(item.dataset.noteId);
  };

  updateTrashSelection();
}

/* ============================================================
   25. KOSZ — ZAZNACZANIE
   ============================================================ */

function updateTrashSelection() {
  $("selectedTrashCount").textContent =
    `${selectedTrashIds.size} zaznaczonych`;

  $("deleteSelectedTrash").disabled =
    selectedTrashIds.size === 0;

  updateCounts();
}

function selectAllTrash() {
  selectedTrashIds = new Set(
    trash.map(note => note.id)
  );

  renderTrash();
}

function deselectAllTrash() {
  selectedTrashIds.clear();

  renderTrash();
}

function toggleTrashSelection(id) {
  if (selectedTrashIds.has(id)) {
    selectedTrashIds.delete(id);
  } else {
    selectedTrashIds.add(id);
  }

  updateTrashSelection();
}

/* ============================================================
   26. KOSZ — PRZYWRACANIE
   ============================================================ */

function openTrashNote(id) {
  const index = trash.findIndex(
    item => String(item.id) === String(id)
  );

  if (index === -1) return;

  const restored = {
    ...trash[index]
  };

  trash.splice(index, 1);

  const restoredNote = normalizeNote(restored);

  notes.unshift(restoredNote);

  clearTimeout(saveTimer);

  saveTimer = null;

  selectedTrashIds.clear();

  currentView = "notes";

  $("trashView").classList.add("hidden");

  $("editorView").classList.remove("hidden");

  $("editorActions").classList.remove("hidden");

  $("trashActions").classList.add("hidden");

  saveNotes();

  saveTrash();

  openNote(restoredNote.id);

  renderNotes();

  renderTrash();

  setSaveStatus("Notatka przywrócona! 🔓");
}

function restoreSelectedTrash() {
  if (!selectedTrashIds.size) return;

  const selected = trash.filter(note =>
    selectedTrashIds.has(note.id)
  );

  selected.forEach(note => {
    notes.unshift(
      normalizeNote(note)
    );
  });

  trash = trash.filter(note =>
    !selectedTrashIds.has(note.id)
  );

  selectedTrashIds.clear();

  saveNotes();

  saveTrash();

  renderTrash();

  renderNotes();

  setSaveStatus("Przywrócono zaznaczone notatki");
}

/* ============================================================
   27. KOSZ — TRWAŁE USUWANIE
   ============================================================ */

function deleteSelectedTrash() {
  if (!selectedTrashIds.size) return;

  showModal(
    "Usunąć zaznaczone notatki?",

    `Czy na pewno trwale usunąć ${selectedTrashIds.size} zaznaczonych notatek? Tej operacji nie można cofnąć.`,

    () => {
      trash = trash.filter(
        note => !selectedTrashIds.has(note.id)
      );

      selectedTrashIds.clear();

      saveTrash();

      renderTrash();
    }
  );
}

function emptyTrash() {
  if (!trash.length) return;

  showModal(
    "Opróżnić kosz?",

    "Wszystkie notatki w koszu zostaną trwale usunięte.",

    () => {
      trash = [];

      selectedTrashIds.clear();

      saveTrash();

      renderTrash();
    }
  );
}

/* ============================================================
   28. OKNA MODALNE
   ============================================================ */

function showModal(title, message, action) {
  $("modalTitle").textContent = title;

  $("modalMessage").textContent = message;

  modalAction = action;

  $("deleteModal").classList.remove("hidden");
}

function closeModal() {
  $("deleteModal").classList.add("hidden");

  modalAction = null;
}

function confirmModal() {
  const action = modalAction;

  closeModal();

  if (action) {
    action();
  }
}

/* ============================================================
   29. ZAZNACZENIE TEKSTU
   ============================================================ */

function saveSelection() {
  const selection = window.getSelection();

  if (!selection || !selection.rangeCount) {
    return;
  }

  const range = selection.getRangeAt(0);

  if (
    !$("noteContent").contains(
      range.commonAncestorContainer
    )
  ) {
    return;
  }

  savedRange = range.cloneRange();
}

function restoreSelection() {
  if (!savedRange) return;

  const editor = $("noteContent");

  if (
    !editor.contains(
      savedRange.commonAncestorContainer
    )
  ) {
    return;
  }

  const selection = window.getSelection();

  selection.removeAllRanges();

  selection.addRange(savedRange);
}

/* ============================================================
   30. KOLOR TEKSTU
   ============================================================ */

function applyTextColor(color) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  if (!isValidColor(color)) return;

  $("noteContent").focus();

  restoreSelection();

  document.execCommand(
    "foreColor",
    false,
    color
  );

  scheduleSave();

  closeMenus();
}

function openTextColorMenu() {
  toggleMenu($("textColorMenu"));
}

function openNoteColorMenu() {
  toggleMenu($("noteColorMenu"));
}

/* ============================================================
   31. ZAMYKANIE MENU
   ============================================================ */

function closeMenus() {
  $("textColorMenu")?.classList.add("hidden");

  $("noteColorMenu")?.classList.add("hidden");

  $("contextMenu")?.classList.add("hidden");
}

function toggleMenu(menu) {
  if (!menu) return;

  const wasOpen = !menu.classList.contains("hidden");

  closeMenus();

  if (!wasOpen) {
    menu.classList.remove("hidden");
  }
}

function closeExportMenu() {
  document.querySelectorAll(
    ".note-more-menu"
  ).forEach(menu => {
    menu.classList.add("hidden");
  });
}

/* ============================================================
   32. FORMATOWANIE TEKSTU
   ============================================================ */

function executeEditorCommand(command) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  $("noteContent").focus();

  restoreSelection();

  document.execCommand(command);

  scheduleSave();
}

function applyBold() {
  executeEditorCommand("bold");
}

function applyItalic() {
  executeEditorCommand("italic");
}

function applyUnderline() {
  executeEditorCommand("underline");
}

function applyStrikeThrough() {
  executeEditorCommand("strikeThrough");
}

function removeFormatting() {
  executeEditorCommand("removeFormat");
}

/* ============================================================
   33. LISTY
   ============================================================ */

function updateListTypeButtons() {
  Object.entries(listButtons).forEach(
    ([type, button]) => {
      if (!button) return;

      button.classList.toggle(
        "active",
        activeListType === type
      );

      button.setAttribute(
        "aria-pressed",
        activeListType === type
          ? "true"
          : "false"
      );
    }
  );
}

function clearActiveListType() {
  activeListType = "";

  const note = getActiveNote();

  if (note) {
    note.listType = "";
  }

  updateListTypeButtons();
}

function setActiveListType(type) {
  const validTypes = [
    "bullet",
    "number",
    "checkbox",
    "subpoint"
  ];

  if (!validTypes.includes(type)) return;

  if (activeListType === type) {
    activeListType = "";
  } else {
    activeListType = type;
  }

  const note = getActiveNote();

  if (note) {
    note.listType = activeListType;
  }

  updateListTypeButtons();

  scheduleSave();
}

function insertList(type) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  const editor = $("noteContent");

  editor.focus();

  restoreSelection();

  if (type === "checkbox") {
    insertCheckboxItem();

    return;
  }

  if (
    type === "bullet" ||
    type === "subpoint"
  ) {
    document.execCommand("insertUnorderedList");

    const selection = window.getSelection();

    const node = selection?.anchorNode;

    const li = node && (
      node.nodeType === 1
        ? node
        : node.parentElement
    )?.closest("li");

    if (li) {
      li.style.listStyleType =
        type === "subpoint"
          ? "circle"
          : "disc";
    }

  } else if (type === "number") {
    document.execCommand("insertOrderedList");
  }

  scheduleSave();
}

/* ============================================================
   34. CHECKBOXY
   ============================================================ */

function insertCheckboxItem(afterLine = null) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  const editor = $("noteContent");

  const line = document.createElement("div");

  line.className = "check-line";

  const checkbox = document.createElement("input");

  checkbox.type = "checkbox";

  checkbox.contentEditable = "false";

  checkbox.setAttribute(
    "contenteditable",
    "false"
  );

  const text = document.createElement("span");

  text.contentEditable = "true";

  text.className = "check-text";

  text.textContent = "\u200B";

  line.append(
    checkbox,
    text
  );

  if (
    afterLine &&
    afterLine.parentNode
  ) {
    afterLine.parentNode.insertBefore(
      line,
      afterLine.nextSibling
    );

  } else {
    const selection = window.getSelection();

    if (
      selection &&
      selection.rangeCount &&
      editor.contains(selection.anchorNode)
    ) {
      const range = selection.getRangeAt(0);

      range.deleteContents();

      range.insertNode(line);

    } else {
      editor.appendChild(line);
    }
  }

  focusCheckboxText(text);

  scheduleSave();
}

function focusCheckboxText(text) {
  if (!text.firstChild) {
    text.appendChild(
      document.createTextNode("\u200B")
    );
  }

  const range = document.createRange();

  range.setStart(
    text.firstChild,
    text.firstChild.length
  );

  range.collapse(true);

  const selection = window.getSelection();

  selection.removeAllRanges();

  selection.addRange(range);

  savedRange = range.cloneRange();
}

function getCheckboxTextFromSelection() {
  const selection = window.getSelection();

  if (
    !selection ||
    !selection.anchorNode
  ) {
    return null;
  }

  const node = selection.anchorNode;

  const element =
    node.nodeType === Node.ELEMENT_NODE
      ? node
      : node.parentElement;

  if (!element) return null;

  const text = element.closest(".check-text");

  return (
    text &&
    $("noteContent").contains(text)
  )
    ? text
    : null;
}

function handleCheckboxEnter(event, checkText) {
  event.preventDefault();

  event.stopImmediatePropagation();

  const line = checkText.closest(".check-line");

  if (!line) return;

  if (event.shiftKey) {
    const selection = window.getSelection();

    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);

      range.deleteContents();

      const br = document.createElement("br");

      range.insertNode(br);

      range.setStartAfter(br);

      range.collapse(true);

      selection.removeAllRanges();

      selection.addRange(range);
    }

    scheduleSave();

    return;
  }

  const text = checkText.textContent
    .replace(/\u200B/g, "")
    .trim();

  if (!text) {
    const parent = line.parentNode;

    if (!parent) return;

    const next = document.createElement("div");

    next.innerHTML = "<br>";

    parent.insertBefore(
      next,
      line.nextSibling
    );

    line.remove();

    clearActiveListType();

    $("noteContent").focus();

    placeCaretInside(next);

    scheduleSave();

    return;
  }

  insertCheckboxItem(line);
}

function placeCaretInside(element) {
  const range = document.createRange();

  range.selectNodeContents(element);

  range.collapse(true);

  const selection = window.getSelection();

  selection.removeAllRanges();

  selection.addRange(range);

  savedRange = range.cloneRange();
}

function getCurrentListItem() {
  const selection = window.getSelection();

  if (
    !selection ||
    !selection.anchorNode
  ) {
    return null;
  }

  const element =
    selection.anchorNode.nodeType === 1
      ? selection.anchorNode
      : selection.anchorNode.parentElement;

  return element?.closest("li") || null;
}

function handleEmptyListItem(event, item) {
  event.preventDefault();

  event.stopImmediatePropagation();

  const list = item.parentElement;

  if (!list) return;

  const parent = list.parentElement;

  if (!parent) return;

  const newLine = document.createElement("div");

  newLine.innerHTML = "<br>";

  item.remove();

  if (!list.children.length) {
    parent.insertBefore(newLine, list);

    list.remove();

  } else {
    parent.insertBefore(
      newLine,
      list.nextSibling
    );
  }

  clearActiveListType();

  $("noteContent").focus();

  placeCaretInside(newLine);

  scheduleSave();
}

/* ============================================================
   35. KLAWISZE EDYTORA
   ============================================================ */

function handleEditorKeydown(event) {
  const note = getActiveNote();

  if (!note || note.locked) return;

  if (event.key !== "Enter") return;

  const checkText = getCheckboxTextFromSelection();

  if (checkText) {
    handleCheckboxEnter(event, checkText);

    return;
  }

  const target = event.target;

  const targetElement =
    target instanceof Element
      ? target
      : target.parentElement;

  const targetCheckText =
    targetElement?.closest(".check-text");

  if (targetCheckText) {
    handleCheckboxEnter(
      event,
      targetCheckText
    );

    return;
  }

  const item = getCurrentListItem();

  if (
    item &&
    !item.textContent.trim()
  ) {
    handleEmptyListItem(event, item);
  }
}

/* ============================================================
   36. MENU KONTEKSTOWE
   ============================================================ */

function handleContextMenu(event) {
  if (!event.target.closest("#noteContent")) {
    return;
  }

  const note = getActiveNote();

  if (!note || note.locked) return;

  event.preventDefault();

  saveSelection();

  const menu = $("contextMenu");

  menu.classList.remove("hidden");

  const width = menu.offsetWidth || 220;

  const height = menu.offsetHeight || 230;

  const x = clamp(
    event.clientX,
    0,
    window.innerWidth - width
  );

  const y = clamp(
    event.clientY,
    0,
    window.innerHeight - height
  );

  menu.style.left = `${x}px`;

  menu.style.top = `${y}px`;
}

/* ============================================================
   37. EKSPORT JSON
   ============================================================ */

function exportNotes(noteList, fileName) {
  if (!noteList.length) {
    setSaveStatus("Brak notatek do eksportu");

    return;
  }

  const data = {
    app: "Notatnik",

    version: 2,

    exportedAt: new Date().toISOString(),

    notes: noteList.map(note => ({
      ...note
    }))
  };

  const blob = new Blob(
    [
      JSON.stringify(data, null, 2)
    ],
    {
      type: "application/json;charset=utf-8"
    }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;

  link.download = fileName;

  document.body.appendChild(link);

  link.click();

  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  setSaveStatus("Notatki wyeksportowane!");

  closeExportMenu();
}

function exportCurrentNote() {
  if (currentView !== "notes") return;

  saveActiveNote();

  const note = getActiveNote();

  if (!note) return;

  const safeTitle = (
    note.title || "Bez_tytulu"
  )
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60);

  exportNotes(
    [note],
    `Notatnik_${safeTitle || "Bez_tytulu"}.json`
  );
}

function exportAllNotes() {
  if (currentView !== "notes") return;

  saveActiveNote();

  exportNotes(
    notes,
    `Notatnik_wszystkie_${new Date().toISOString().slice(0, 10)}.json`
  );
}

function exportTrash() {
  exportNotes(
    trash,
    `Notatnik_kosz_${new Date().toISOString().slice(0, 10)}.json`
  );
}

/* ============================================================
   38. WALIDACJA IMPORTU
   ============================================================ */

function validateImportedData(data) {
  if (
    !data ||
    typeof data !== "object"
  ) {
    throw new Error("Nieprawidłowy plik JSON.");
  }

  if (
    data.app !== "Notatnik" ||
    !Array.isArray(data.notes)
  ) {
    throw new Error(
      "To nie jest plik eksportu Notatnika."
    );
  }

  if (!data.notes.length) {
    throw new Error(
      "Plik nie zawiera żadnych notatek."
    );
  }

  if (
    data.notes.length > MAX_IMPORTED_NOTES
  ) {
    throw new Error(
      `Plik zawiera zbyt dużo notatek (maks. ${MAX_IMPORTED_NOTES}).`
    );
  }

  return data.notes.map(note => {
    if (
      !note ||
      typeof note !== "object" ||
      typeof note.title !== "string" ||
      typeof note.content !== "string"
    ) {
      throw new Error(
        "Plik zawiera nieprawidłową notatkę."
      );
    }

    return normalizeNote({
      id: makeId(),

      title: note.title,

      content: note.content,

      color: note.color,

      listType: note.listType,

      created: note.created,

      updated: note.updated,

      locked: false
    });
  });
}

/* ============================================================
   39. IMPORT PLIKU
   ============================================================ */

async function importNotesFromFile(file, targetNoteId) {
  if (!file) return;

  if (!targetNoteId) {
    setSaveStatus(
      "Nie wybrano notatki do podmiany."
    );

    return;
  }

  if (file.size > MAX_IMPORT_SIZE) {
    setSaveStatus(
      "Plik jest za duży (maks. 25 MB)."
    );

    return;
  }

  try {
    setSaveStatus("Sprawdzanie pliku...");

    const text = await file.text();

    const data = JSON.parse(text);

    const importedNotes =
      validateImportedData(data);

    const importedNote = importedNotes[0];

    const targetNote = getNoteById(targetNoteId);

    if (!targetNote) {
      throw new Error(
        "Nie znaleziono notatki do podmiany."
      );
    }

    if (targetNote.locked) {
      throw new Error(
        "Nie można podmienić zablokowanej notatki."
      );
    }

    saveActiveNote();

    showModal(
      "Podmienić notatkę?",

      `Notatka "${targetNote.title || "Bez tytułu"}" zostanie zastąpiona zawartością "${importedNote.title || "Bez tytułu"}". Czy kontynuować?`,

      () => {
        const previousNote = cloneNote(targetNote);

        Object.assign(
          targetNote,
          {
            title: importedNote.title,

            content: importedNote.content,

            color: importedNote.color,

            listType: importedNote.listType,

            updated: getTimestamp()
          }
        );

        if (!saveNotes()) {
          Object.assign(
            targetNote,
            previousNote
          );

          renderNotes();

          setSaveStatus(
            "Nie udało się podmienić notatki."
          );

          return;
        }

        noteHistories.delete(targetNoteId);

        if (activeNoteId === targetNoteId) {
          openNote(targetNoteId);
        }

        renderNotes();

        closeExportMenu();

        setSaveStatus(
          "Notatka została podmieniona!"
        );
      }
    );

  } catch (error) {
    console.error("Błąd importu:", error);

    setSaveStatus(
      "Import nieudany: " + error.message
    );
  }
}

/* ============================================================
   40. IMPORT — POLE PLIKU
   ============================================================ */

function initExportEvents() {
  if ($("importFileInput")) return;

  const fileInput = document.createElement("input");

  fileInput.id = "importFileInput";

  fileInput.type = "file";

  fileInput.accept = ".json,application/json";

  fileInput.hidden = true;

  fileInput.addEventListener(
    "change",
    async () => {
      const file = fileInput.files?.[0];

      const targetId = pendingImportNoteId;

      pendingImportNoteId = null;

      if (file) {
        await importNotesFromFile(
          file,
          targetId
        );
      } else {
        setSaveStatus("Nie wybrano pliku.");
      }

      fileInput.value = "";
    }
  );

  document.body.appendChild(fileInput);

  document.addEventListener("click", event => {
    if (
      !event.target.closest(".note-more-menu") &&
      !event.target.closest(".note-more-button")
    ) {
      closeExportMenu();
    }
  });
}

/* ============================================================
   41. MENU KONTEKSTOWE — PRZYCISKI
   ============================================================ */

function initContextMenuEvents() {
  $("contextColor")?.addEventListener("click", () => {
    $("contextMenu").classList.add("hidden");

    toggleMenu($("textColorMenu"));
  });

  $("contextBullet")?.addEventListener("click", () => {
    setActiveListType("bullet");

    if (activeListType) {
      insertList("bullet");
    }

    closeMenus();
  });

  $("contextNumber")?.addEventListener("click", () => {
    setActiveListType("number");

    if (activeListType) {
      insertList("number");
    }

    closeMenus();
  });

  $("contextCheckbox")?.addEventListener("click", () => {
    setActiveListType("checkbox");

    if (activeListType) {
      insertList("checkbox");
    }

    closeMenus();
  });

  $("contextSubpoint")?.addEventListener("click", () => {
    setActiveListType("subpoint");

    if (activeListType) {
      insertList("subpoint");
    }

    closeMenus();
  });
}

/* ============================================================
   42. GŁÓWNE ZDARZENIA
   ============================================================ */

function initEvents() {
  $("newNote")?.addEventListener(
    "click",
    createNote
  );

  $("noteTitle")?.addEventListener(
    "input",
    scheduleSave
  );

  $("noteContent")?.addEventListener(
    "input",
    scheduleSave
  );

  $("noteContent")?.addEventListener(
    "keydown",
    handleEditorKeydown,
    true
  );

  $("noteContent")?.addEventListener(
    "contextmenu",
    handleContextMenu
  );

  document.addEventListener(
    "keydown",
    handleUndoRedo,
    true
  );

  $("noteContent")?.addEventListener(
    "change",
    event => {
      if (
        event.target.matches(
          ".check-line input[type='checkbox']"
        )
      ) {
        syncCheckboxStates();

        scheduleSave();
      }
    }
  );

  $("deleteNote")?.addEventListener(
    "click",
    moveActiveNoteToTrash
  );

  $("openTrash")?.addEventListener(
    "click",
    showTrashView
  );

  $("deleteSelectedTrash")?.addEventListener(
    "click",
    deleteSelectedTrash
  );

  $("emptyTrash")?.addEventListener(
    "click",
    emptyTrash
  );

  $("cancelDelete")?.addEventListener(
    "click",
    closeModal
  );

  $("confirmDelete")?.addEventListener(
    "click",
    confirmModal
  );

  $("deleteModal")?.addEventListener(
    "click",
    event => {
      if (event.target === $("deleteModal")) {
        closeModal();
      }
    }
  );

  /* FORMATOWANIE */

  document.querySelectorAll(
    "[data-command]"
  ).forEach(button => {
    button.addEventListener(
      "mousedown",
      event => event.preventDefault()
    );

    button.addEventListener(
      "click",
      () => {
        executeEditorCommand(
          button.dataset.command
        );
      }
    );
  });

  /* ROZMIAR CZCIONKI */

  $("fontSmallerButton")?.addEventListener(
    "mousedown",
    event => event.preventDefault()
  );

  $("fontBiggerButton")?.addEventListener(
    "mousedown",
    event => event.preventDefault()
  );

  $("fontSmallerButton")?.addEventListener(
    "click",
    () => changeSelectedFontSize(-1)
  );

  $("fontBiggerButton")?.addEventListener(
    "click",
    () => changeSelectedFontSize(1)
  );

  /* LISTY */

  document.querySelectorAll(
    "[data-list-type]"
  ).forEach(button => {
    button.addEventListener(
      "mousedown",
      event => event.preventDefault()
    );

    button.addEventListener(
      "click",
      () => {
        setActiveListType(
          button.dataset.listType
        );

        if (activeListType) {
          insertList(activeListType);
        }
      }
    );
  });

  /* PALETA */

  $("noteColorButton")?.addEventListener(
    "click",
    openNoteColorMenu
  );

  $("textColorButton")?.addEventListener(
    "mousedown",
    saveSelection
  );

  $("textColorButton")?.addEventListener(
    "click",
    openTextColorMenu
  );

  /* KOLOR TEKSTU */

  document.querySelectorAll(
    "[data-text-color]"
  ).forEach(button => {
    button.addEventListener(
      "mousedown",
      event => event.preventDefault()
    );

    button.addEventListener(
      "click",
      () => {
        applyTextColor(
          button.dataset.textColor
        );
      }
    );
  });

  /* KOLOR NOTATKI */

  initNoteColorPalette();

  /* MENU KONTEKSTOWE */

  initContextMenuEvents();

  /* ZAZNACZENIE */

  document.addEventListener(
    "selectionchange",
    () => {
      const selection = window.getSelection();

      if (
        selection &&
        selection.rangeCount &&
        $("noteContent")?.contains(
          selection.anchorNode
        )
      ) {
        saveSelection();
      }
    }
  );

  /* ZAMYKANIE MENU */

  document.addEventListener(
    "click",
    event => {
      if (
        !event.target.closest(".color-menu") &&
        !event.target.closest("#noteColorButton") &&
        !event.target.closest("#textColorButton") &&
        !event.target.closest("#contextMenu")
      ) {
        closeMenus();
      }
    }
  );

  /* ZAPIS PRZED ZAMKNIĘCIEM */

  window.addEventListener(
    "beforeunload",
    () => {
      saveActiveNote();
    }
  );
}

/* ============================================================
   43. PRÓBNIK KOLORÓW TEKSTU
   ============================================================ */

function initTextColorPicker() {
  const spectrum = $("colorSpectrum");

  const cursor = $("colorCursor");

  const hueSlider = $("colorHue");

  const hexInput = $("colorHex");

  const rgbOutput = $("colorRgb");

  const preview = $("colorPreview");

  const applyButton = $("applyTextColor");

  if (
    !spectrum ||
    !cursor ||
    !hueSlider ||
    !hexInput ||
    !rgbOutput ||
    !preview ||
    !applyButton
  ) {
    return;
  }

  let hue = 220;

  let saturation = 0.51;

  let value = 1;

  let currentColor = "#7EB6FF";

  let dragging = false;

  function hsvToRgb(h, s, v) {
    const c = v * s;

    const x = c * (
      1 - Math.abs((h / 60) % 2 - 1)
    );

    const m = v - c;

    let r = 0;
    let g = 0;
    let b = 0;

    if (h < 60) {
      [r, g, b] = [c, x, 0];
    } else if (h < 120) {
      [r, g, b] = [x, c, 0];
    } else if (h < 180) {
      [r, g, b] = [0, c, x];
    } else if (h < 240) {
      [r, g, b] = [0, x, c];
    } else if (h < 300) {
      [r, g, b] = [x, 0, c];
    } else {
      [r, g, b] = [c, 0, x];
    }

    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255)
    ];
  }

  function rgbToHsv(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);

    const min = Math.min(r, g, b);

    const delta = max - min;

    let h = 0;

    if (delta !== 0) {
      if (max === r) {
        h = 60 * (
          ((g - b) / delta) % 6
        );
      } else if (max === g) {
        h = 60 * (
          (b - r) / delta + 2
        );
      } else {
        h = 60 * (
          (r - g) / delta + 4
        );
      }
    }

    if (h < 0) h += 360;

    return {
      h,
      s: max === 0 ? 0 : delta / max,
      v: max
    };
  }

  function rgbToHex(r, g, b) {
    return "#" + [
      r,
      g,
      b
    ]
      .map(value =>
        value.toString(16).padStart(2, "0")
      )
      .join("")
      .toUpperCase();
  }

  function updateColor() {
    const [r, g, b] = hsvToRgb(
      hue,
      saturation,
      value
    );

    currentColor = rgbToHex(r, g, b);

    spectrum.style.background = `
      linear-gradient(to top, #000, transparent),
      linear-gradient(to right, #fff, transparent),
      hsl(${hue}, 100%, 50%)
    `;

    cursor.style.left =
      `${saturation * 100}%`;

    cursor.style.top =
      `${(1 - value) * 100}%`;

    preview.style.backgroundColor =
      currentColor;

    hexInput.value = currentColor;

    rgbOutput.textContent =
      `RGB: ${r}, ${g}, ${b}`;
  }

  function selectSpectrumPosition(event) {
    const rect = spectrum.getBoundingClientRect();

    saturation = clamp(
      (event.clientX - rect.left) / rect.width,
      0,
      1
    );

    value = 1 - clamp(
      (event.clientY - rect.top) / rect.height,
      0,
      1
    );

    updateColor();
  }

  spectrum.addEventListener(
    "pointerdown",
    event => {
      dragging = true;

      spectrum.setPointerCapture(
        event.pointerId
      );

      selectSpectrumPosition(event);
    }
  );

  spectrum.addEventListener(
    "pointermove",
    event => {
      if (!dragging) return;

      selectSpectrumPosition(event);
    }
  );

  spectrum.addEventListener(
    "pointerup",
    () => {
      dragging = false;
    }
  );

  spectrum.addEventListener(
    "pointercancel",
    () => {
      dragging = false;
    }
  );

  hueSlider.addEventListener(
    "input",
    () => {
      hue = Number(hueSlider.value);

      updateColor();
    }
  );

  hexInput.addEventListener(
    "change",
    () => {
      let hex = hexInput.value.trim();

      if (!/^#?[0-9a-fA-F]{6}$/.test(hex)) {
        hexInput.value = currentColor;

        return;
      }

      if (!hex.startsWith("#")) {
        hex = "#" + hex;
      }

      const r = parseInt(
        hex.slice(1, 3),
        16
      );

      const g = parseInt(
        hex.slice(3, 5),
        16
      );

      const b = parseInt(
        hex.slice(5, 7),
        16
      );

      const hsv = rgbToHsv(r, g, b);

      hue = hsv.h;

      saturation = hsv.s;

      value = hsv.v;

      hueSlider.value = Math.round(hue);

      updateColor();
    }
  );

  applyButton.addEventListener(
    "click",
    () => {
      applyTextColor(currentColor);
    }
  );

  hueSlider.value = hue;

  updateColor();
}
function initKeyboardShortcuts() {
  document.addEventListener("keydown", event => {
    const target = event.target;

    const isInput =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement;

    const isSearch = target?.id === "search";

    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "f"
    ) {
      event.preventDefault();

      const searchInput = $("search");

      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }

      return;
    }

    if (isInput && event.key !== "Escape") {
      return;
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "n"
    ) {
      event.preventDefault();
      createNote();
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "s"
    ) {
      event.preventDefault();
      saveActiveNote();
      setSaveStatus("Zapisano ręcznie");
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      event.shiftKey &&
      event.key.toLowerCase() === "d"
    ) {
      event.preventDefault();
      duplicateNote(activeNoteId);
    }
  });
}

/* ============================================================
   45. DIAGNOSTYKA APLIKACJI
   ============================================================ */

function getApplicationStats() {
  const totalCharacters = notes.reduce(
    (total, note) => {
      return total +
        note.title.length +
        note.content.length;
    },
    0
  );

  const totalImages = notes.reduce(
    (total, note) => {
      const temp = document.createElement("div");

      temp.innerHTML = note.content;

      return total +
        temp.querySelectorAll(".note-image").length;
    },
    0
  );

  return {
    notes: notes.length,

    trash: trash.length,

    totalCharacters,

    totalImages,

    activeNoteId,

    currentView,

    theme: settings.theme
  };
}

function logApplicationStats() {
  console.table(
    getApplicationStats()
  );
}

/* ============================================================
   46. INICJALIZACJA
   ============================================================ */

function startApp() {
  if (appInitialized) return;

  appInitialized = true;

  loadSettings();

  loadStorage();

  initSettingsEvents();

  initEvents();

  initSearchEvents();

  initImageEvents();

  initExportEvents();

  initTextColorPicker();

  initKeyboardShortcuts();

  renderNotes();

  openNote(notes[0].id);

  console.log("Notatnik uruchomiony.");

  logApplicationStats();
}

/* ============================================================
   47. START
   ============================================================ */

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    startApp,
    { once: true }
  );
} else {
  startApp();
}

/* ============================================================
   OBSŁUGA OKNA FOLDERÓW
   ============================================================ */

let selectedFolderColor = "#668cff";

function openFolderModal() {
  const modal = $("folderModal");
  const input = $("folderNameInput");

  if (!modal || !input) return;

  input.value = "";
  selectedFolderColor = "#668cff";

  modal.classList.remove("hidden");

  document.querySelectorAll("[data-folder-color]").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.folderColor === selectedFolderColor
    );
  });

  input.focus();
}

function closeFolderModal() {
  $("folderModal")?.classList.add("hidden");
}

function initFolderEvents() {
  const addButton = $("addFolder");
  const saveButton = $("saveFolder");
  const cancelButton = $("cancelFolder");
  const nameInput = $("folderNameInput");

  addButton?.addEventListener("click", openFolderModal);

  cancelButton?.addEventListener("click", closeFolderModal);

  document.querySelectorAll("[data-folder-color]").forEach(button => {
    button.addEventListener("click", () => {
      selectedFolderColor = button.dataset.folderColor;

      document.querySelectorAll("[data-folder-color]").forEach(item => {
        item.classList.toggle("selected", item === button);
      });
    });
  });

  saveButton?.addEventListener("click", () => {
    const name = nameInput?.value.trim();

    if (!name) {
      nameInput?.focus();
      return;
    }

    if (folders.some(folder =>
      folder.name.toLowerCase() === name.toLowerCase()
    )) {
      alert("Folder o takiej nazwie już istnieje!");
      return;
    }

    const folder = {
      id: crypto.randomUUID(),
      name,
      color: selectedFolderColor,
      createdAt: Date.now()
    };

    folders.push(folder);

    saveFolders();
    renderFolders();
    closeFolderModal();

    setSaveStatus("Utworzono folder 📁");
  });

  nameInput?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveButton?.click();
    }

    if (event.key === "Escape") {
      closeFolderModal();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initFolderEvents();
  renderFolders();
});


/* ============================================================
   NOTATNIK — MODUŁ KALENDARZA
   Wydarzenia, miesiące, przypisywanie do notatek
   ============================================================ */

(() => {
  "use strict";

  const EVENTS_KEY = "notatnik_calendar_events_v1";

  let calendarDate = new Date();
  let selectedDate = localDate(new Date());
  let editingEventId = null;

  let calendarEvents = loadEvents();

  const main = document.querySelector(".main");
  const calendarButton = document.getElementById("openCalendar");
  const editorView = document.getElementById("editorView");
  const trashView = document.getElementById("trashView");
  const editorActions = document.getElementById("editorActions");
  const trashActions = document.getElementById("trashActions");

  if (!main || !calendarButton || !editorView) {
    console.error("Kalendarz: nie znaleziono wymaganych elementów HTML.");
    return;
  }

  function localDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function loadEvents() {
    try {
      const data = JSON.parse(localStorage.getItem(EVENTS_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function saveEvents() {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(calendarEvents));
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function getNotes() {
    try {
      const data = JSON.parse(localStorage.getItem("notatnik_notes") || "[]");
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function getMonthName(date) {
    return date.toLocaleDateString("pl-PL", {
      month: "long",
      year: "numeric"
    });
  }

  function formatDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("pl-PL", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function getEventsForDate(dateString) {
    return calendarEvents
      .filter(event => event.date === dateString)
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  }

  function getUpcomingEvents() {
    const today = localDate(new Date());

    return [...calendarEvents]
      .filter(event => event.date >= today)
      .sort((a, b) => {
        const first = `${a.date} ${a.time || "00:00"}`;
        const second = `${b.date} ${b.time || "00:00"}`;
        return first.localeCompare(second);
      })
      .slice(0, 6);
  }

  function ensureCalendarView() {
    let view = document.getElementById("calendarView");

    if (view) return view;

    view = document.createElement("section");
    view.id = "calendarView";
    view.className = "calendar-view hidden";

    view.innerHTML = `
      <div class="calendar-header">
        <div>
          <div class="calendar-eyebrow">ORGANIZACJA</div>
          <h1>Kalendarz</h1>
          <p>Wszystkie Twoje plany w jednym miejscu.</p>
        </div>

        <button type="button" class="calendar-add-button" id="calendarAddEvent">
          <span>＋</span> Nowe wydarzenie
        </button>
      </div>

      <div class="calendar-layout">
        <div class="calendar-main-panel">

          <div class="calendar-month-header">
            <button type="button" id="calendarPrevMonth" class="calendar-arrow">‹</button>
            <h2 id="calendarMonthTitle"></h2>
            <button type="button" id="calendarNextMonth" class="calendar-arrow">›</button>
            <button type="button" id="calendarToday" class="calendar-today">Dzisiaj</button>
          </div>

          <div class="calendar-weekdays">
            <span>PON</span>
            <span>WT</span>
            <span>ŚR</span>
            <span>CZW</span>
            <span>PT</span>
            <span>SOB</span>
            <span>ND</span>
          </div>

          <div id="calendarDays" class="calendar-days"></div>

        </div>

        <aside class="calendar-side-panel">

          <div class="calendar-selected-heading">
            <span class="calendar-eyebrow">WYBRANY DZIEŃ</span>
            <h2 id="calendarSelectedDate"></h2>
          </div>

          <div id="calendarDayEvents" class="calendar-day-events"></div>

          <button type="button" id="calendarAddForDay" class="calendar-secondary-button">
            ＋ Dodaj wydarzenie
          </button>

          <div class="calendar-upcoming">
            <div class="calendar-upcoming-heading">
              <h3>Nadchodzące</h3>
              <span>NAJBLIŻSZE</span>
            </div>
            <div id="calendarUpcomingList"></div>
          </div>

        </aside>
      </div>

      <div id="calendarFormPanel" class="calendar-form-panel hidden">
        <div class="calendar-form-heading">
          <div>
            <span class="calendar-eyebrow">PLANOWANIE</span>
            <h2 id="calendarFormTitle">Nowe wydarzenie</h2>
          </div>
          <button type="button" id="calendarCloseForm" class="calendar-close">✕</button>
        </div>

        <form id="calendarEventForm">

          <label for="calendarEventName">Nazwa wydarzenia</label>
          <input id="calendarEventName" maxlength="100"
                 placeholder="Np. Spotkanie, projekt, przypomnienie..." required>

          <label for="calendarEventDescription">Opis</label>
          <textarea id="calendarEventDescription" rows="3"
                    maxlength="1000" placeholder="Dodatkowe informacje..."></textarea>

          <div class="calendar-form-row">
            <div>
              <label for="calendarEventDate">Data</label>
              <input id="calendarEventDate" type="date" required>
            </div>
            <div>
              <label for="calendarEventTime">Godzina</label>
              <input id="calendarEventTime" type="time">
            </div>
          </div>

          <label for="calendarEventNote">Powiąż z notatką</label>
          <select id="calendarEventNote">
            <option value="">Bez powiązania</option>
          </select>

          <div class="calendar-form-buttons">
            <button type="button" id="calendarCancelForm">Anuluj</button>
            <button type="submit" id="calendarSaveEvent">Zapisz wydarzenie</button>
          </div>

          <button type="button" id="calendarDeleteEvent" class="calendar-delete-event hidden">
            Usuń wydarzenie
          </button>

        </form>
      </div>
    `;

    main.appendChild(view);

    return view;
  }

  const view = ensureCalendarView();

  const daysContainer = document.getElementById("calendarDays");
  const monthTitle = document.getElementById("calendarMonthTitle");
  const selectedDateTitle = document.getElementById("calendarSelectedDate");
  const dayEventsContainer = document.getElementById("calendarDayEvents");
  const upcomingContainer = document.getElementById("calendarUpcomingList");
  const formPanel = document.getElementById("calendarFormPanel");
  const eventForm = document.getElementById("calendarEventForm");

  function showCalendar() {
    editorView.classList.add("hidden");
    if (trashView) trashView.classList.add("hidden");

    view.classList.remove("hidden");

    if (editorActions) editorActions.classList.add("hidden");
    if (trashActions) trashActions.classList.add("hidden");

    calendarButton.classList.add("active");

    renderCalendar();
  }

  function hideCalendar() {
    view.classList.add("hidden");
    calendarButton.classList.remove("active");
  }

  function openEditor() {
    hideCalendar();

    editorView.classList.remove("hidden");
    if (trashView) trashView.classList.add("hidden");

    if (editorActions) editorActions.classList.remove("hidden");
    if (trashActions) trashActions.classList.add("hidden");
  }

  function renderCalendar() {
    monthTitle.textContent = getMonthName(calendarDate);
    selectedDateTitle.textContent = formatDate(selectedDate);

    renderDays();
    renderDayEvents();
    renderUpcoming();
  }

  function renderDays() {
    daysContainer.innerHTML = "";

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;

    const totalCells = Math.ceil((startOffset + lastDay.getDate()) / 7) * 7;
    const today = localDate(new Date());

    for (let i = 0; i < totalCells; i++) {
      const dayNumber = i - startOffset + 1;

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "calendar-day";

      if (dayNumber < 1 || dayNumber > lastDay.getDate()) {
        const outsideDate = new Date(year, month, dayNumber);
        cell.classList.add("calendar-day-outside");
        cell.textContent = outsideDate.getDate();
        cell.disabled = true;
      } else {
        const dateString = localDate(new Date(year, month, dayNumber));
        const events = getEventsForDate(dateString);

        cell.textContent = dayNumber;

        if (dateString === today) cell.classList.add("calendar-day-today");
        if (dateString === selectedDate) cell.classList.add("calendar-day-selected");
        if (events.length) cell.classList.add("calendar-day-has-events");

        if (events.length) {
          const dot = document.createElement("span");
          dot.className = "calendar-day-dot";
          cell.appendChild(dot);
        }

        cell.addEventListener("click", () => {
          selectedDate = dateString;
          renderCalendar();
        });
      }

      daysContainer.appendChild(cell);
    }
  }

  function renderDayEvents() {
    const events = getEventsForDate(selectedDate);

    if (!events.length) {
      dayEventsContainer.innerHTML = `
        <div class="calendar-empty-day">
          <span>☼</span>
          <strong>Brak wydarzeń</strong>
          <p>Ten dzień jest jeszcze wolny.</p>
        </div>
      `;
      return;
    }

    dayEventsContainer.innerHTML = events.map(event => `
      <button type="button"
              class="calendar-event-card"
              data-edit-event="${escapeHTML(event.id)}">
        <span class="calendar-event-line"></span>
        <span class="calendar-event-content">
          <strong>${escapeHTML(event.title)}</strong>
          <small>${escapeHTML(event.time || "Bez określonej godziny")}</small>
          ${event.description ? `<span>${escapeHTML(event.description)}</span>` : ""}
        </span>
        <span class="calendar-event-edit">✎</span>
      </button>
    `).join("");

    dayEventsContainer.querySelectorAll("[data-edit-event]").forEach(button => {
      button.addEventListener("click", () => {
        editEvent(button.dataset.editEvent);
      });
    });
  }

  function renderUpcoming() {
    const events = getUpcomingEvents();

    if (!events.length) {
      upcomingContainer.innerHTML = `
        <div class="calendar-upcoming-empty">
          Nie masz jeszcze zaplanowanych wydarzeń.
        </div>
      `;
      return;
    }

    upcomingContainer.innerHTML = events.map(event => `
      <button type="button"
              class="calendar-upcoming-item"
              data-upcoming-date="${escapeHTML(event.date)}">
        <span class="calendar-upcoming-date">
          <strong>${Number(event.date.slice(8, 10))}</strong>
          <small>${new Date(
            Number(event.date.slice(0, 4)),
            Number(event.date.slice(5, 7)) - 1,
            1
          ).toLocaleDateString("pl-PL", { month: "short" })}</small>
        </span>
        <span class="calendar-upcoming-info">
          <strong>${escapeHTML(event.title)}</strong>
          <small>${escapeHTML(event.time || "Cały dzień")}</small>
        </span>
      </button>
    `).join("");

    upcomingContainer.querySelectorAll("[data-upcoming-date]").forEach(button => {
      button.addEventListener("click", () => {
        selectedDate = button.dataset.upcomingDate;
        const [year, month] = selectedDate.split("-").map(Number);
        calendarDate = new Date(year, month - 1, 1);
        renderCalendar();
      });
    });
  }

  function refreshNoteOptions(selectedNoteId = "") {
    const select = document.getElementById("calendarEventNote");
    const notes = getNotes();

    select.innerHTML = '<option value="">Bez powiązania</option>';

    notes.forEach(note => {
      const option = document.createElement("option");
      option.value = note.id;
      option.textContent = note.title || "Bez tytułu";
      select.appendChild(option);
    });

    select.value = selectedNoteId || "";
  }

  function openNewEvent(date = selectedDate) {
    editingEventId = null;

    eventForm.reset();

    document.getElementById("calendarFormTitle").textContent = "Nowe wydarzenie";
    document.getElementById("calendarSaveEvent").textContent = "Zapisz wydarzenie";
    document.getElementById("calendarDeleteEvent").classList.add("hidden");

    document.getElementById("calendarEventDate").value = date;
    refreshNoteOptions();

    formPanel.classList.remove("hidden");
    document.getElementById("calendarEventName").focus();
  }

  function editEvent(id) {
    const event = calendarEvents.find(item => item.id === id);
    if (!event) return;

    editingEventId = id;

    document.getElementById("calendarFormTitle").textContent = "Edytuj wydarzenie";
    document.getElementById("calendarEventName").value = event.title || "";
    document.getElementById("calendarEventDescription").value = event.description || "";
    document.getElementById("calendarEventDate").value = event.date;
    document.getElementById("calendarEventTime").value = event.time || "";

    refreshNoteOptions(event.noteId);

    document.getElementById("calendarSaveEvent").textContent = "Zapisz zmiany";
    document.getElementById("calendarDeleteEvent").classList.remove("hidden");

    formPanel.classList.remove("hidden");
  }

  function closeForm() {
    formPanel.classList.add("hidden");
    editingEventId = null;
  }

  eventForm.addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("calendarEventName").value.trim();
    const description = document.getElementById("calendarEventDescription").value.trim();
    const date = document.getElementById("calendarEventDate").value;
    const time = document.getElementById("calendarEventTime").value;
    const noteId = document.getElementById("calendarEventNote").value;

    if (!title || !date) return;

    const newEvent = {
      id: editingEventId || (
        window.crypto && crypto.randomUUID
          ? crypto.randomUUID()
          : `event_${Date.now()}_${Math.random().toString(16).slice(2)}`
      ),
      title,
      description,
      date,
      time,
      noteId,
      updatedAt: new Date().toISOString()
    };

    if (editingEventId) {
      calendarEvents = calendarEvents.map(item =>
        item.id === editingEventId ? newEvent : item
      );
    } else {
      calendarEvents.push(newEvent);
    }

    saveEvents();

    selectedDate = date;
    const [year, month] = date.split("-").map(Number);
    calendarDate = new Date(year, month - 1, 1);

    closeForm();
    renderCalendar();
  });

  function deleteCurrentEvent() {
    if (!editingEventId) return;

    const event = calendarEvents.find(item => item.id === editingEventId);
    if (!event) return;

    if (!confirm(`Czy usunąć wydarzenie „${event.title}”?`)) return;

    calendarEvents = calendarEvents.filter(item => item.id !== editingEventId);
    saveEvents();

    closeForm();
    renderCalendar();
  }

  document.getElementById("calendarPrevMonth").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
  });

  document.getElementById("calendarNextMonth").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
  });

  document.getElementById("calendarToday").addEventListener("click", () => {
    calendarDate = new Date();
    selectedDate = localDate(new Date());
    renderCalendar();
  });

  document.getElementById("calendarAddEvent").addEventListener("click", () => {
    openNewEvent();
  });

  document.getElementById("calendarAddForDay").addEventListener("click", () => {
    openNewEvent(selectedDate);
  });

  document.getElementById("calendarCloseForm").addEventListener("click", closeForm);
  document.getElementById("calendarCancelForm").addEventListener("click", closeForm);
  document.getElementById("calendarDeleteEvent").addEventListener("click", deleteCurrentEvent);

  calendarButton.addEventListener("click", showCalendar);

  /*
    Po otwarciu notatki z powiązania wydarzenia
    przywracamy standardowy widok edytora.
  */
  const originalOpenNote = window.openNote;

  if (typeof originalOpenNote === "function") {
    window.openNote = function (...args) {
      openEditor();
      return originalOpenNote.apply(this, args);
    };
  }

  /*
    Kliknięcie nazwy powiązanej notatki w wydarzeniu
    otwiera tę notatkę, jeśli silnik udostępnia openNote.
  */
  function addNoteLinks() {
    dayEventsContainer.querySelectorAll(".calendar-event-card").forEach(button => {
      const event = calendarEvents.find(item => item.id === button.dataset.editEvent);
      if (!event || !event.noteId) return;

      const note = getNotes().find(item => String(item.id) === String(event.noteId));
      if (!note) return;

      const content = button.querySelector(".calendar-event-content");
      if (!content) return;

      const link = document.createElement("span");
      link.className = "calendar-linked-note";
      link.textContent = `📄 ${note.title || "Powiązana notatka"}`;
      content.appendChild(link);
    });
  }

  const observer = new MutationObserver(() => {
    addNoteLinks();
  });

  observer.observe(dayEventsContainer, { childList: true });

  renderCalendar();

  console.log("Kalendarz Notatnika został uruchomiony.");
})();

// ==========================================
// EDYTOWANIE WYDARZEŃ — POPRAWKA
// ==========================================

(() => {
  const eventsKey = "notatnik_calendar_events_v1";

  const getEvents = () => {
    try {
      return JSON.parse(localStorage.getItem(eventsKey)) || [];
    } catch {
      return [];
    }
  };

  const saveEvents = events => {
    localStorage.setItem(eventsKey, JSON.stringify(events));
  };

  function editEvent(eventId) {
    const events = getEvents();
    const event = events.find(item => String(item.id) === String(eventId));

    if (!event) return;

    const form = document.getElementById("calendarEventForm");
    if (!form) return;

    form.classList.remove("hidden");

    const title = form.querySelector("#calendarEventTitle");
    const description = form.querySelector("#calendarEventDescription");
    const date = form.querySelector("#calendarEventDate");
    const time = form.querySelector("#calendarEventTime");
    const note = form.querySelector("#calendarEventNote");

    if (title) title.value = event.title || "";
    if (description) description.value = event.description || "";
    if (date) date.value = event.date || "";
    if (time) time.value = event.time || "";
    if (note) note.value = event.noteId || "";

    const idField = form.querySelector("#calendarEditingEventId");

    if (idField) {
      idField.value = event.id;
    } else {
      const hidden = document.createElement("input");
      hidden.type = "hidden";
      hidden.id = "calendarEditingEventId";
      hidden.value = event.id;
      form.appendChild(hidden);
    }

    const heading = form.querySelector("h2, h3");
    if (heading) heading.textContent = "Edytuj wydarzenie";

    const saveButton = form.querySelector('button[type="submit"]');
    if (saveButton) saveButton.textContent = "Zapisz zmiany";
  }

  document.addEventListener("click", event => {
    const card = event.target.closest("[data-event-id]");
    if (!card) return;

    if (event.target.closest("button")) return;

    editEvent(card.dataset.eventId);
  });

  // Udostępnienie funkcji do obsługi kalendarza.
  window.editCalendarEvent = editEvent;
})();
