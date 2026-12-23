
const STORAGE_KEY = "notatnik_notes";
const TRASH_KEY = "notatnik_trash";
const SETTINGS_KEY = "notatnik_settings";

const $ = id => document.getElementById(id);

let notes = [];
let trash = [];
let activeNoteId = null;
let currentView = "notes";
let activeListType = "";
let selectedTrashIds = new Set();
let savedRange = null;
let modalAction = null;
let saveTimer = null;
let selectedImage = null;
let imageDrag = null;
let pendingImportNoteId = null;

const HISTORY_LIMIT = 100;
const HISTORY_DELAY = 500;
const noteHistories = new Map();

let settings = { theme: "dark", editorWidth: 850 };

const DEFAULT_SETTINGS = {
  theme: "dark",
  editorWidth: 850
};

const listButtons = {
  bullet: $("bulletButton"),
  number: $("numberButton"),
  checkbox: $("checkboxButton"),
  subpoint: $("subpointButton")
};

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function normalizeNote(note) {
  return {
    id: note.id || makeId(),
    title: note.title || "",
    content: note.content || "",
    color: note.color || "#171923",
    listType: note.listType || "",
    created: note.created || Date.now(),
    updated: note.updated || Date.now()
  };
}

/* HISTORIA */

function getEditorSnapshot() {
  return {
    title: $("noteTitle").value,
    content: $("noteContent").innerHTML,
    color: getActiveNote()?.color || "#171923",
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
  return a.title === b.title &&
    a.content === b.content &&
    a.color === b.color &&
    a.listType === b.listType;
}

function recordHistory() {
  if (!activeNoteId || currentView !== "notes") return;

  const history = getHistory();
  if (!history) return;

  const snapshot = getEditorSnapshot();
  const current = history.stack[history.index];

  if (current && snapshotsEqual(current, snapshot)) return;

  history.stack = history.stack.slice(0, history.index + 1);
  history.stack.push(snapshot);

  if (history.stack.length > HISTORY_LIMIT) {
    history.stack.shift();
  }

  history.index = history.stack.length - 1;
}

function restoreHistorySnapshot(snapshot) {
  const note = getActiveNote();
  if (!note || !snapshot) return;

  clearTimeout(saveTimer);
  saveTimer = null;

  note.title = snapshot.title;
  note.content = snapshot.content;
  note.color = snapshot.color;
  note.listType = snapshot.listType;
  note.updated = Date.now();

  activeListType = snapshot.listType;

  $("noteTitle").value = snapshot.title;
  $("noteContent").innerHTML = snapshot.content;
  $("noteContent").style.backgroundColor = snapshot.color;

  clearSelectedImage();
  updateImageLayout();
  updateListTypeButtons();
  saveNotes();

  $("noteDate").textContent =
    `Ostatnia edycja: ${formatDate(note.updated)}`;

  setSaveStatus("Zapisano");
  $("noteContent").focus();

  const range = document.createRange();
  range.selectNodeContents($("noteContent"));
  range.collapse(false);

  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);

  savedRange = range.cloneRange();
}

function undoChange() {
  if (currentView !== "notes" || !activeNoteId) return;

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
  restoreHistorySnapshot(history.stack[history.index]);
}

function redoChange() {
  if (currentView !== "notes" || !activeNoteId) return;

  clearTimeout(saveTimer);
  saveTimer = null;

  saveActiveNote();
  recordHistory();

  const history = getHistory();

  if (!history || history.index >= history.stack.length - 1) {
    setSaveStatus("Nie ma już czego przywrócić");
    return;
  }

  history.index++;
  restoreHistorySnapshot(history.stack[history.index]);
}

function handleUndoRedo(event) {
  if (!(event.ctrlKey || event.metaKey)) return;
  if (event.key.toLowerCase() !== "z") return;
  if (currentView !== "notes" || !activeNoteId) return;

  event.preventDefault();
  event.stopPropagation();

  if (event.shiftKey) redoChange();
  else undoChange();
}

/* USTAWIENIA */

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");

    settings = {
      theme: ["dark", "light", "purple"].includes(saved.theme)
        ? saved.theme : DEFAULT_SETTINGS.theme,
      editorWidth: Number.isFinite(Number(saved.editorWidth))
        ? Math.min(1200, Math.max(600, Number(saved.editorWidth)))
        : DEFAULT_SETTINGS.editorWidth
    };
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }

  applySettings();
  updateSettingsControls();
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function applySettings() {
  document.body.dataset.theme = settings.theme;
  document.documentElement.style.setProperty(
    "--editor-width",
    `${settings.editorWidth}px`
  );
}

function updateSettingsControls() {
  $("themeSelect").value = settings.theme;
  $("editorWidthRange").value = settings.editorWidth;
  $("editorWidthValue").textContent = `${settings.editorWidth} px`;
}

function openSettings() {
  $("settingsModal").classList.remove("hidden");
}

function closeSettings() {
  $("settingsModal").classList.add("hidden");
}

function resetSettings() {
  settings = { ...DEFAULT_SETTINGS };
  applySettings();
  updateSettingsControls();
  saveSettings();
}

function initSettingsEvents() {
  $("openSettings").addEventListener("click", openSettings);
  $("closeSettings").addEventListener("click", closeSettings);

  $("settingsModal").addEventListener("click", event => {
    if (event.target === $("settingsModal")) closeSettings();
  });

  $("themeSelect").addEventListener("change", event => {
    settings.theme = event.target.value;
    applySettings();
    saveSettings();
  });

  $("editorWidthRange").addEventListener("input", event => {
    settings.editorWidth = Number(event.target.value);
    $("editorWidthValue").textContent = `${settings.editorWidth} px`;
    applySettings();
    saveSettings();
  });

  $("resetSettings").addEventListener("click", resetSettings);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeSettings();
      closeModal();
      closeMenus();
      closeExportMenu();
    }
  });
}

/* NOTATKI */

function loadStorage() {
  try {
    notes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
      .map(normalizeNote);

    trash = JSON.parse(localStorage.getItem(TRASH_KEY) || "[]")
      .map(normalizeNote);
  } catch {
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    updateCounts();
    return true;
  } catch (error) {
    console.error(error);
    setSaveStatus("Brak miejsca na zapis obrazków!");
    return false;
  }
}

function saveTrash() {
  localStorage.setItem(TRASH_KEY, JSON.stringify(trash));
  updateCounts();
}

function updateCounts() {
  $("notesCount").textContent = notes.length;
  $("trashCount").textContent = trash.length;
  $("selectedTrashCount").textContent =
    `${selectedTrashIds.size} zaznaczonych`;
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function getPreview(content) {
  const temp = document.createElement("div");
  temp.innerHTML = content || "";
  return (temp.innerText || "Pusta notatka").trim().slice(0, 75);
}

function renderNotes() {
  const list = $("notesList");
  const query = $("search").value.toLowerCase().trim();
  list.innerHTML = "";

  const filtered = notes.filter(note =>
    (note.title + " " + getPreview(note.content))
      .toLowerCase()
      .includes(query)
  );

  filtered.forEach(note => {
    const item = document.createElement("div");
    item.className =
      "note-item" + (note.id === activeNoteId ? " selected" : "");

    const title = document.createElement("span");
    title.className = "note-item-title";
    title.textContent = note.title || "Bez tytułu";

    const preview = document.createElement("span");
    preview.className = "note-item-preview";
    preview.textContent = getPreview(note.content);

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

    const exportButton = document.createElement("button");
    exportButton.type = "button";
    exportButton.textContent = "📤 Eksport";

    const importButton = document.createElement("button");
    importButton.type = "button";
    importButton.textContent = "📥 Import";

    exportButton.addEventListener("click", event => {
      event.stopPropagation();

      if (note.id === activeNoteId) {
        saveActiveNote();
      }

      const safeTitle = (note.title || "Bez_tytulu")
        .replace(/[\\/:*?"<>|]/g, "_")
        .trim()
        .replace(/\s+/g, "_")
        .slice(0, 60) || "Bez_tytulu";

      exportNotes(
        [note],
        `Notatnik_${safeTitle}.json`
      );

      closeExportMenu();
    });

    importButton.addEventListener("click", event => {
      event.stopPropagation();

      closeExportMenu();

      pendingImportNoteId = note.id;

      const input = $("importFileInput");

      if (input) {
        input.value = "";
        input.click();
      } else {
        pendingImportNoteId = null;
        setSaveStatus("Nie znaleziono pola importu.");
      }
    });

    menu.append(exportButton, importButton);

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

    item.addEventListener("click", () => {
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
    empty.textContent = "Nie znaleziono notatek.";
    list.appendChild(empty);
  }

  updateCounts();
}

function setSaveStatus(text) {
  $("saveStatus").textContent = text;
}

function getActiveNote() {
  return notes.find(note => note.id === activeNoteId);
}

function updateListTypeButtons() {
  Object.entries(listButtons).forEach(([type, button]) => {
    if (!button) return;

    button.classList.toggle("active", activeListType === type);
    button.setAttribute(
      "aria-pressed",
      activeListType === type ? "true" : "false"
    );
  });
}

function clearActiveListType() {
  activeListType = "";

  const note = getActiveNote();
  if (note) note.listType = "";

  updateListTypeButtons();
}

function setActiveListType(type) {
  if (activeListType === type) {
    activeListType = "";
  } else if (activeListType !== "") {
    activeListType = "";
  } else {
    activeListType = type;
  }

  const note = getActiveNote();

  if (note) {
    note.listType = activeListType;
    saveNotes();
  }

  updateListTypeButtons();
  scheduleSave();
}

function openNote(id) {
  saveActiveNote();

  const note = notes.find(item => item.id === id);
  if (!note) return;

  activeNoteId = id;
  activeListType = note.listType || "";

  $("noteTitle").value = note.title;
  $("noteContent").innerHTML = note.content;
  $("noteContent").style.backgroundColor = note.color;
  $("noteDate").textContent =
    `Ostatnia edycja: ${formatDate(note.updated)}`;

  clearSelectedImage();
  updateImageLayout();
  updateListTypeButtons();
  getHistory();

  renderNotes();
  setSaveStatus("Zapisano");
}

function createNote() {
  saveActiveNote();

  const note = normalizeNote({
    title: "",
    content: "",
    color: "#171923"
  });

  notes.unshift(note);
  saveNotes();

  openNote(note.id);
  $("noteTitle").focus();
}

function scheduleSave() {
  setSaveStatus("Zapisywanie...");
  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveActiveNote();
    recordHistory();
  }, HISTORY_DELAY);
}

function syncCheckboxStates() {
  $("noteContent")
    .querySelectorAll(".check-line input[type='checkbox']")
    .forEach(input => {
      if (input.checked) input.setAttribute("checked", "");
      else input.removeAttribute("checked");
    });
}

function saveActiveNote() {
  const note = getActiveNote();
  if (!note || currentView !== "notes") return;

  clearTimeout(saveTimer);
  saveTimer = null;

  syncCheckboxStates();

  note.title = $("noteTitle").value;
  note.content = $("noteContent").innerHTML;
  note.updated = Date.now();
  note.listType = activeListType;

  if (!saveNotes()) return;

  renderNotes();

  $("noteDate").textContent =
    `Ostatnia edycja: ${formatDate(note.updated)}`;

  setSaveStatus("Zapisano");
}

/* ZMIANA ROZMIARU TEKSTU */

function changeSelectedFontSize(direction) {
  const editor = $("noteContent");
  const selection = window.getSelection();

  let range = null;

  if (selection && selection.rangeCount && !selection.isCollapsed) {
    range = selection.getRangeAt(0).cloneRange();
  } else if (savedRange) {
    range = savedRange.cloneRange();
  }

  if (!range || !editor.contains(range.commonAncestorContainer)) {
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
      const endPosition = range.comparePoint(node, node.length);

      if (startPosition === 1 || endPosition === -1) continue;

      let start = range.startContainer === node ? range.startOffset : 0;
      let end = range.endContainer === node ? range.endOffset : node.length;

      if (start < end) selectedNodes.push({ node, start, end });
    }

    if (!selectedNodes.length) return;

    const firstParent = selectedNodes[0].node.parentElement;
    const currentSize =
      parseFloat(getComputedStyle(firstParent).fontSize) || 15;

    const newSize = Math.min(100, Math.max(8, currentSize + direction));
    const resultingNodes = [];

    selectedNodes.forEach(item => {
      let textNode = item.node;

      if (item.end < textNode.length) textNode.splitText(item.end);
      if (item.start > 0) textNode = textNode.splitText(item.start);

      let wrapper = textNode.parentElement.closest(
        "span[data-note-font-size]"
      );

      if (wrapper && editor.contains(wrapper)) {
        wrapper.style.fontSize = `${newSize}px`;
      } else {
        wrapper = document.createElement("span");
        wrapper.dataset.noteFontSize = "true";
        wrapper.style.fontSize = `${newSize}px`;
        textNode.parentNode.insertBefore(wrapper, textNode);
        wrapper.appendChild(textNode);
      }

      resultingNodes.push(textNode);
    });

    const newRange = document.createRange();
    newRange.setStart(resultingNodes[0], 0);
    newRange.setEnd(
      resultingNodes[resultingNodes.length - 1],
      resultingNodes[resultingNodes.length - 1].length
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

/* OBRAZKI */

function clearSelectedImage() {
  if (selectedImage) {
    selectedImage.classList.remove("selected-image");
  }

  selectedImage = null;
  $("deleteImageButton").disabled = true;
}

function selectImage(wrapper) {
  if (selectedImage) {
    selectedImage.classList.remove("selected-image");
  }

  selectedImage = wrapper;
  selectedImage.classList.add("selected-image");
  $("deleteImageButton").disabled = false;
}

function updateImageLayout() {
  const editor = $("noteContent");
  let lowestPoint = 430;

  editor.querySelectorAll(".note-image").forEach(wrapper => {
    const top = parseFloat(wrapper.style.top) || 0;
    const height = wrapper.offsetHeight || 150;
    lowestPoint = Math.max(lowestPoint, top + height + 35);
  });

  editor.style.minHeight = `${lowestPoint}px`;
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error("Nie udało się odczytać pliku."));

    reader.onload = () => {
      const image = new Image();

      image.onerror = () => reject(new Error("Nieprawidłowy obrazek."));

      image.onload = () => {
        const maxDimension = 1600;
        const scale = Math.min(
          1,
          maxDimension / Math.max(image.width, image.height)
        );

        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        resolve(canvas.toDataURL("image/webp", 0.82));
      };

      image.src = reader.result;
    };

    reader.readAsDataURL(file);
  });
}

async function importImages(files) {
  if (!files.length) return;

  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;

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

      wrapper.append(image, removeButton, resizeHandle);
      $("noteContent").appendChild(wrapper);

      image.addEventListener("load", () => {
        updateImageLayout();
      });

      selectImage(wrapper);
      updateImageLayout();
      scheduleSave();
    } catch (error) {
      console.error(error);
      setSaveStatus("Nie udało się dodać obrazka");
    }
  }

  saveActiveNote();
  recordHistory();
  $("imageInput").value = "";
}

function removeSelectedImage() {
  if (!selectedImage) return;

  selectedImage.remove();
  clearSelectedImage();
  updateImageLayout();
  scheduleSave();
  recordHistory();
}

function handleImagePointerDown(event) {
  const wrapper = event.target.closest(".note-image");
  if (!wrapper || !$("noteContent").contains(wrapper)) return;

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

  const editorRect = $("noteContent").getBoundingClientRect();

  imageDrag = {
    type: "move",
    wrapper,
    startX: event.clientX,
    startY: event.clientY,
    startLeft: parseFloat(wrapper.style.left) || 0,
    startTop: parseFloat(wrapper.style.top) || 0,
    editorRect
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
      $("noteContent").clientWidth - wrapper.offsetWidth
    );

    wrapper.style.left =
      `${Math.max(0, Math.min(maxLeft, imageDrag.startLeft + dx))}px`;

    wrapper.style.top =
      `${Math.max(0, imageDrag.startTop + dy)}px`;
  } else {
    const width = Math.max(80, Math.min(900, imageDrag.startWidth + dx));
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

function initImageEvents() {
  $("addImageButton").addEventListener("mousedown", event => {
    event.preventDefault();
  });

  $("addImageButton").addEventListener("click", () => {
    $("imageInput").click();
  });

  $("imageInput").addEventListener("change", event => {
    importImages(Array.from(event.target.files || []));
  });

  $("deleteImageButton").addEventListener("click", removeSelectedImage);

  const editor = $("noteContent");

  editor.addEventListener("pointerdown", handleImagePointerDown);
  editor.addEventListener("pointermove", handleImagePointerMove);
  editor.addEventListener("pointerup", handleImagePointerUp);
  editor.addEventListener("pointercancel", handleImagePointerUp);

  editor.addEventListener("click", event => {
    if (event.target.closest(".note-image")) return;
    clearSelectedImage();
  });

  document.addEventListener("keydown", event => {
    if (!selectedImage || currentView !== "notes") return;

    if (event.key === "Delete" || event.key === "Backspace") {
      if (event.target.closest("input, textarea")) return;

      event.preventDefault();
      removeSelectedImage();
    }
  });
}

/* KOSZ */

function moveActiveNoteToTrash() {
  const note = getActiveNote();
  if (!note) return;

  showModal(
    "Przenieść do kosza?",
    "Ta notatka zostanie przeniesiona do kosza. Możesz ją później przywrócić.",
    () => {
      trash.unshift({ ...note, deletedAt: Date.now() });
      notes = notes.filter(item => item.id !== note.id);

      noteHistories.delete(note.id);

      activeNoteId = null;
      activeListType = "";
      clearSelectedImage();

      if (!notes.length) {
        notes.push(normalizeNote({
          title: "Nowa notatka",
          content: ""
        }));
      }

      saveNotes();
      saveTrash();
      openNote(notes[0].id);
      renderNotes();
    }
  );
}

function showTrashView() {
  saveActiveNote();
  currentView = "trash";

  $("editorView").classList.add("hidden");
  $("trashView").classList.remove("hidden");
  $("editorActions").classList.add("hidden");
  $("trashActions").classList.remove("hidden");

  clearSelectedImage();
  selectedTrashIds.clear();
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

function renderTrash() {
  const list = $("trashList");
  list.innerHTML = "";

  $("emptyTrashMessage").classList.toggle(
    "hidden",
    trash.length !== 0
  );

  trash.forEach(note => {
    const item = document.createElement("div");
    item.className = "trash-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = selectedTrashIds.has(note.id);

    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedTrashIds.add(note.id);
      else selectedTrashIds.delete(note.id);

      updateTrashSelection();
    });

    const info = document.createElement("div");
    info.className = "trash-info";

    const title = document.createElement("strong");
    title.textContent = note.title || "Bez tytułu";

    const preview = document.createElement("span");
    preview.textContent = getPreview(note.content);

    info.append(title, preview);

    const restore = document.createElement("button");
    restore.className = "restore-button";
    restore.textContent = "Przywróć";
    restore.addEventListener("click", () => restoreNote(note.id));

    item.append(checkbox, info, restore);
    list.appendChild(item);
  });

  updateTrashSelection();
}

function updateTrashSelection() {
  $("selectedTrashCount").textContent =
    `${selectedTrashIds.size} zaznaczonych`;

  $("deleteSelectedTrash").disabled = selectedTrashIds.size === 0;
  updateCounts();
}

function restoreNote(id) {
  const note = trash.find(item => item.id === id);
  if (!note) return;

  delete note.deletedAt;

  notes.unshift(normalizeNote(note));
  trash = trash.filter(item => item.id !== id);

  saveNotes();
  saveTrash();
  renderTrash();
}

function deleteSelectedTrash() {
  if (!selectedTrashIds.size) return;

  showModal(
    "Usunąć zaznaczone notatki?",
    `Czy na pewno trwale usunąć ${selectedTrashIds.size} zaznaczonych notatek? Tej operacji nie można cofnąć.`,
    () => {
      trash = trash.filter(note => !selectedTrashIds.has(note.id));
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

/* OKNA I MENU */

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

function saveSelection() {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;

  savedRange = selection.getRangeAt(0).cloneRange();
}

function restoreSelection() {
  if (!savedRange) return;

  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(savedRange);
}

function applyTextColor(color) {
  $("noteContent").focus();
  restoreSelection();

  document.execCommand("foreColor", false, color);

  scheduleSave();
  closeMenus();
}

function setNoteColor(color) {
  const note = getActiveNote();
  if (!note) return;

  note.color = color;
  $("noteContent").style.backgroundColor = color;

  scheduleSave();
  closeMenus();
}

function closeMenus() {
  $("textColorMenu").classList.add("hidden");
  $("noteColorMenu").classList.add("hidden");
  $("contextMenu").classList.add("hidden");
}

function toggleMenu(menu) {
  const wasOpen = !menu.classList.contains("hidden");

  closeMenus();

  if (!wasOpen) menu.classList.remove("hidden");
}

/* LISTY I CHECKBOXY */

function insertList(type) {
  const editor = $("noteContent");

  editor.focus();
  restoreSelection();

  if (type === "checkbox") {
    insertCheckboxItem();
    return;
  }

  if (type === "bullet" || type === "subpoint") {
    document.execCommand("insertUnorderedList");

    const selection = window.getSelection();
    const node = selection && selection.anchorNode;

    const li = node && (
      node.nodeType === 1 ? node : node.parentElement
    )?.closest("li");

    if (li) {
      li.style.listStyleType =
        type === "subpoint" ? "circle" : "disc";
    }
  } else if (type === "number") {
    document.execCommand("insertOrderedList");
  }

  scheduleSave();
}

function insertCheckboxItem(afterLine = null) {
  const editor = $("noteContent");

  const line = document.createElement("div");
  line.className = "check-line";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.contentEditable = "false";
  checkbox.setAttribute("contenteditable", "false");

  const text = document.createElement("span");
  text.contentEditable = "true";
  text.className = "check-text";
  text.textContent = "\u200B";

  line.append(checkbox, text);

  if (afterLine && afterLine.parentNode) {
    afterLine.parentNode.insertBefore(line, afterLine.nextSibling);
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
    text.appendChild(document.createTextNode("\u200B"));
  }

  const range = document.createRange();
  range.setStart(text.firstChild, text.firstChild.length);
  range.collapse(true);

  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);

  savedRange = range.cloneRange();
}

function getCheckboxTextFromSelection() {
  const selection = window.getSelection();
  if (!selection || !selection.anchorNode) return null;

  const node = selection.anchorNode;
  const element = node.nodeType === Node.ELEMENT_NODE
    ? node
    : node.parentElement;

  if (!element) return null;

  const text = element.closest(".check-text");
  return text && $("noteContent").contains(text) ? text : null;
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

  const text = checkText.textContent.replace(/\u200B/g, "").trim();

  if (!text) {
    const parent = line.parentNode;
    if (!parent) return;

    const next = document.createElement("div");
    next.innerHTML = "<br>";

    parent.insertBefore(next, line.nextSibling);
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
    parent.insertBefore(newLine, list.nextSibling);
  }

  clearActiveListType();

  $("noteContent").focus();
  placeCaretInside(newLine);
  scheduleSave();
}

function handleEditorKeydown(event) {
  if (event.key !== "Enter") return;

  const checkText = getCheckboxTextFromSelection();

  if (checkText) {
    handleCheckboxEnter(event, checkText);
    return;
  }

  const target = event.target;
  const targetElement = target instanceof Element
    ? target
    : target.parentElement;

  const targetCheckText = targetElement?.closest(".check-text");

  if (targetCheckText) {
    handleCheckboxEnter(event, targetCheckText);
    return;
  }

  const item = getCurrentListItem();

  if (item && !item.textContent.trim()) {
    handleEmptyListItem(event, item);
  }
}

function getCurrentListItem() {
  const selection = window.getSelection();
  if (!selection || !selection.anchorNode) return null;

  const element = selection.anchorNode.nodeType === 1
    ? selection.anchorNode
    : selection.anchorNode.parentElement;

  return element?.closest("li");
}

/* MENU PPM */

function handleContextMenu(event) {
  if (!event.target.closest("#noteContent")) return;

  event.preventDefault();
  saveSelection();

  const menu = $("contextMenu");
  menu.classList.remove("hidden");

  const x = Math.min(event.clientX, window.innerWidth - 220);
  const y = Math.min(event.clientY, window.innerHeight - 230);

  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}

/* EKSPORT NOTATEK */

function closeExportMenu() {
  document.querySelectorAll(".note-more-menu").forEach(menu => {
    menu.classList.add("hidden");
  });
}

function exportNotes(noteList, fileName) {
  if (!noteList.length) {
    setSaveStatus("Brak notatek do eksportu");
    return;
  }

  const data = {
    app: "Notatnik",
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: noteList.map(note => ({ ...note }))
  };

  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json;charset=utf-8" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  setSaveStatus("Notatki wyeksportowane!");
  closeExportMenu();
}

function exportCurrentNote() {
  if (currentView !== "notes") return;

  saveActiveNote();

  const note = getActiveNote();
  if (!note) return;

  const safeTitle = (note.title || "Bez_tytulu")
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60) || "Bez_tytulu";

  exportNotes(
    [note],
    `Notatnik_${safeTitle}.json`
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

/* IMPORT NOTATEK */

function validateImportedData(data) {
  if (!data || typeof data !== "object") {
    throw new Error("Nieprawidłowy plik JSON.");
  }

  if (data.app !== "Notatnik" || !Array.isArray(data.notes)) {
    throw new Error("To nie jest plik eksportu Notatnika.");
  }

  if (data.notes.length === 0) {
    throw new Error("Plik nie zawiera żadnych notatek.");
  }

  if (data.notes.length > 500) {
    throw new Error("Plik zawiera zbyt dużo notatek (maks. 500).");
  }

  return data.notes.map(note => {
    if (
      !note ||
      typeof note !== "object" ||
      typeof note.title !== "string" ||
      typeof note.content !== "string"
    ) {
      throw new Error("Plik zawiera nieprawidłową notatkę.");
    }

    return {
      id: typeof note.id === "string" ? note.id : makeId(),
      title: note.title,
      content: note.content,
      color: typeof note.color === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(note.color)
          ? note.color
          : "#171923",
      listType: ["", "bullet", "number", "checkbox", "subpoint"]
        .includes(note.listType) ? note.listType : "",
      created: Number.isFinite(note.created)
        ? note.created : Date.now(),
      updated: Number.isFinite(note.updated)
        ? note.updated : Date.now()
    };
  });
}

async function importNotesFromFile(file, targetNoteId) {
  if (!file) return;

  if (!targetNoteId) {
    setSaveStatus("Nie wybrano notatki do podmiany.");
    return;
  }

  if (file.size > 25 * 1024 * 1024) {
    setSaveStatus("Plik jest za duży (maks. 25 MB).");
    return;
  }

  try {
    setSaveStatus("Sprawdzanie pliku...");

    const text = await file.text();
    const data = JSON.parse(text);
    const importedNotes = validateImportedData(data);

    // Używamy pierwszej notatki z pliku.
    const importedNote = importedNotes[0];

    const targetNote = notes.find(
      note => note.id === targetNoteId
    );

    if (!targetNote) {
      throw new Error("Nie znaleziono notatki do podmiany.");
    }

    // Zapisujemy aktualne zmiany w edytorze.
    saveActiveNote();

    const targetTitle = targetNote.title || "Bez tytułu";

    showModal(
      "Podmienić notatkę?",
      `UWAGA! Notatka "${targetTitle}" zostanie całkowicie zastąpiona zawartością "${importedNote.title || "Bez tytułu"}" z pliku JSON. Obecna treść zostanie utracona. Czy na pewno chcesz kontynuować?`,
      () => {
        const previousNote = { ...targetNote };

        Object.assign(targetNote, {
          title: importedNote.title,
          content: importedNote.content,
          color: importedNote.color,
          listType: importedNote.listType,
          updated: Date.now()
        });

        if (!saveNotes()) {
          Object.assign(targetNote, previousNote);
          renderNotes();
          setSaveStatus("Nie udało się podmienić notatki.");
          return;
        }

        // Usuwamy starą historię cofania.
        noteHistories.delete(targetNoteId);

        // Odświeżamy edytor, jeśli podmieniana notatka jest otwarta.
        if (activeNoteId === targetNoteId) {
          clearTimeout(saveTimer);
          saveTimer = null;

          activeListType = targetNote.listType || "";

          $("noteTitle").value = targetNote.title;
          $("noteContent").innerHTML = targetNote.content;
          $("noteContent").style.backgroundColor = targetNote.color;

          $("noteDate").textContent =
            `Ostatnia edycja: ${formatDate(targetNote.updated)}`;

          clearSelectedImage();
          updateImageLayout();
          updateListTypeButtons();

          getHistory();
        }

        renderNotes();
        closeExportMenu();

        setSaveStatus("Notatka została podmieniona!");
      }
    );

  } catch (error) {
    console.error("Błąd importu:", error);
    setSaveStatus("Import nieudany: " + error.message);
  }
}

function initExportEvents() {
  if ($("importFileInput")) return;

  const fileInput = document.createElement("input");

  fileInput.id = "importFileInput";
  fileInput.type = "file";
  fileInput.accept = ".json,application/json";
  fileInput.hidden = true;

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    const targetId = pendingImportNoteId;

    // Czyścimy cel importu, żeby nie został użyty ponownie.
    pendingImportNoteId = null;

    if (file) {
      await importNotesFromFile(file, targetId);
    } else {
      setSaveStatus("Nie wybrano pliku.");
    }

    fileInput.value = "";
  });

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

/* ZDARZENIA */

function initEvents() {
  $("newNote").addEventListener("click", createNote);
  $("search").addEventListener("input", renderNotes);

  $("noteTitle").addEventListener("input", scheduleSave);
  $("noteContent").addEventListener("input", scheduleSave);

  $("noteContent").addEventListener(
    "keydown",
    handleEditorKeydown,
    true
  );

  $("noteContent").addEventListener(
    "contextmenu",
    handleContextMenu
  );

  document.addEventListener("keydown", handleUndoRedo, true);

  $("noteContent").addEventListener("change", event => {
    if (event.target.matches(".check-line input[type='checkbox']")) {
      syncCheckboxStates();
      scheduleSave();
    }
  });

  $("deleteNote").addEventListener("click", moveActiveNoteToTrash);
  $("openTrash").addEventListener("click", showTrashView);
  $("backToNotes").addEventListener("click", showNotesView);

  $("deleteSelectedTrash").addEventListener(
    "click",
    deleteSelectedTrash
  );

  $("emptyTrash").addEventListener("click", emptyTrash);
  $("cancelDelete").addEventListener("click", closeModal);

  $("confirmDelete").addEventListener("click", () => {
    const action = modalAction;
    closeModal();
    if (action) action();
  });

  $("deleteModal").addEventListener("click", event => {
    if (event.target === $("deleteModal")) closeModal();
  });

  document.querySelectorAll("[data-command]").forEach(button => {
    button.addEventListener("mousedown", event => {
      event.preventDefault();
    });

    button.addEventListener("click", () => {
      $("noteContent").focus();
      restoreSelection();

      document.execCommand(button.dataset.command);
      scheduleSave();
    });
  });

  $("fontSmallerButton").addEventListener(
    "mousedown",
    event => event.preventDefault()
  );

  $("fontBiggerButton").addEventListener(
    "mousedown",
    event => event.preventDefault()
  );

  $("fontSmallerButton").addEventListener(
    "click",
    () => changeSelectedFontSize(-1)
  );

  $("fontBiggerButton").addEventListener(
    "click",
    () => changeSelectedFontSize(1)
  );

  document.querySelectorAll("[data-list-type]").forEach(button => {
    button.addEventListener("mousedown", event => {
      event.preventDefault();
    });

    button.addEventListener("click", () => {
      setActiveListType(button.dataset.listType);

      if (activeListType) insertList(activeListType);
    });
  });

  $("noteColorButton").addEventListener(
    "click",
    () => toggleMenu($("noteColorMenu"))
  );

  $("textColorButton").addEventListener("mousedown", saveSelection);

  $("textColorButton").addEventListener(
    "click",
    () => toggleMenu($("textColorMenu"))
  );

  document.querySelectorAll("[data-text-color]").forEach(button => {
    button.addEventListener("mousedown", event => {
      event.preventDefault();
    });

    button.addEventListener("click", () => {
      applyTextColor(button.dataset.textColor);
    });
  });

  document.querySelectorAll("[data-note-color]").forEach(button => {
    button.addEventListener("click", () => {
      setNoteColor(button.dataset.noteColor);
    });
  });

  $("contextColor").addEventListener("click", () => {
    $("contextMenu").classList.add("hidden");
    toggleMenu($("textColorMenu"));
  });

  $("contextBullet").addEventListener("click", () => {
    setActiveListType("bullet");
    if (activeListType) insertList("bullet");
    closeMenus();
  });

  $("contextNumber").addEventListener("click", () => {
    setActiveListType("number");
    if (activeListType) insertList("number");
    closeMenus();
  });

  $("contextCheckbox").addEventListener("click", () => {
    setActiveListType("checkbox");
    if (activeListType) insertList("checkbox");
    closeMenus();
  });

  $("contextSubpoint").addEventListener("click", () => {
    setActiveListType("subpoint");
    if (activeListType) insertList("subpoint");
    closeMenus();
  });

  document.addEventListener("selectionchange", () => {
    const selection = window.getSelection();

    if (
      selection &&
      selection.rangeCount &&
      $("noteContent").contains(selection.anchorNode)
    ) {
      saveSelection();
    }
  });

  document.addEventListener("click", event => {
    if (
      !event.target.closest(".color-menu") &&
      !event.target.closest("#noteColorButton") &&
      !event.target.closest("#textColorButton") &&
      !event.target.closest("#contextMenu")
    ) {
      closeMenus();
    }
  });

  window.addEventListener("beforeunload", saveActiveNote);
}

function startApp() {
  loadSettings();
  loadStorage();
  initSettingsEvents();
  initEvents();
  initImageEvents();
  initExportEvents();
  renderNotes();
  openNote(notes[0].id);
}

startApp();
