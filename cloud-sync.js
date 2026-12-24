
/* =========================================
   NOTATNIK — SYNCHRONIZACJA Z SUPABASE
   SYSTEM KONT — NOWA WERSJA
========================================= */

(() => {
  "use strict";

  const client = window.accountClient;

  if (!client) {
    console.error("Cloud Sync: brak połączenia z kontem.");
    return;
  }

  const OWNER_KEY = "notatnik_cloud_owner";
  const BACKUP_PREFIX = "notatnik_notes_backup_";
  const PLACEHOLDER_TITLE = "Pierwsza notatka";
  const MAX_NOTE_SIZE = 700000;

  let activeUserId = null;
  let syncing = false;
  let syncTimer = null;
  let knownCloudIds = new Set();
  let syncQueue = Promise.resolve();
  let syncPending = false;

  // -----------------------------------------
  // STATUS
  // -----------------------------------------

  function setCloudStatus(message) {
    const status = document.getElementById("saveStatus");

    if (status) {
      status.textContent = message;
    }
  }

  // -----------------------------------------
  // POMOCNICZE
  // -----------------------------------------

  function isPlaceholder(note) {
    return (
      note.title === PLACEHOLDER_TITLE &&
      !note.content
    );
  }

  function validUuid(value) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      .test(String(value || ""));
  }

  function makeUuid() {
    return crypto.randomUUID();
  }

  function ensureNoteId(note) {
    if (!validUuid(note.id)) {
      note.id = makeUuid();
    }

    return note;
  }

  function rowToNote(row) {
    return {
      id: row.id,
      title: row.title || "",
      content: row.content || "",
      color: row.color || "#171923",
      listType: row.list_type || "",
      created: row.created_at
        ? new Date(row.created_at).getTime()
        : Date.now(),
      updated: row.updated_at
        ? new Date(row.updated_at).getTime()
        : Date.now()
    };
  }

  function noteToRow(note, userId) {
    const created = Number(note.created) || Date.now();
    const updated = Number(note.updated) || created;

    return {
      id: note.id,
      owner_id: userId,
      title: note.title || "",
      content: note.content || "",
      color: note.color || "#171923",
      list_type: note.listType || "",
      created_at: new Date(created).toISOString(),
      updated_at: new Date(updated).toISOString()
    };
  }

  // -----------------------------------------
  // KOPIE LOKALNYCH NOTATEK
  // -----------------------------------------

  function backupLocalNotes(ownerId) {
    if (!ownerId || !Array.isArray(notes)) {
      return;
    }

    try {
      localStorage.setItem(
        BACKUP_PREFIX + ownerId,
        JSON.stringify(notes)
      );
    } catch (error) {
      console.error("Nie udało się wykonać kopii:", error);
    }
  }

  function restoreLocalNotes(ownerId) {
    try {
      const backup = localStorage.getItem(
        BACKUP_PREFIX + ownerId
      );

      if (!backup) {
        return false;
      }

      const parsed = JSON.parse(backup);

      if (!Array.isArray(parsed)) {
        return false;
      }

      notes = parsed.map(normalizeNote);

      return true;
    } catch (error) {
      console.error("Błąd przywracania kopii:", error);
      return false;
    }
  }

  // -----------------------------------------
  // POBIERANIE Z CHMURY
  // -----------------------------------------

  async function fetchCloudNotes(userId) {
    const { data, error } = await client
      .from("notes")
      .select("*")
      .eq("owner_id", userId)
      .order("updated_at", { ascending: false });

    if (error) {
      throw error;
    }

    return (data || []).map(rowToNote);
  }

  // -----------------------------------------
  // WYSYŁANIE DO CHMURY
  // -----------------------------------------

  async function uploadNotes(userId, list) {
    if (!list.length) {
      return [];
    }

    const prepared = list.map(note => {
      ensureNoteId(note);

      return noteToRow(note, userId);
    });

    for (const row of prepared) {
      if (
        new Blob([row.content]).size > MAX_NOTE_SIZE
      ) {
        throw new Error(
          'Notatka "' +
          (row.title || "Bez tytułu") +
          '" jest zbyt duża do tej wersji synchronizacji. ' +
          "Obrazki przeniesiemy do Supabase Storage w kolejnym etapie."
        );
      }
    }

    const { data, error } = await client
      .from("notes")
      .upsert(prepared, {
        onConflict: "id"
      })
      .select("*");

    if (error) {
      throw error;
    }

    return (data || []).map(rowToNote);
  }

  // -----------------------------------------
  // PIERWSZA SYNCHRONIZACJA
  // -----------------------------------------

  async function initializeCloud(userId) {
    if (syncing) {
      return;
    }

    syncing = true;
    setCloudStatus("☁️ Łączenie z chmurą...");

    try {
      const previousOwner = localStorage.getItem(OWNER_KEY);

      // Zabezpieczenie notatek poprzedniego konta.
      if (
        previousOwner &&
        previousOwner !== userId
      ) {
        backupLocalNotes(previousOwner);
        notes = [];

        restoreLocalNotes(userId);
      }

      const cloudNotes = await fetchCloudNotes(userId);

      const localNotes = Array.isArray(notes)
        ? notes.map(normalizeNote)
        : [];

      const cloudMap = new Map(
        cloudNotes.map(note => [note.id, note])
      );

      const realLocalNotes = localNotes.filter(
        note => !isPlaceholder(note)
      );

      // Łączenie notatek.
      const mergedMap = new Map(cloudMap);

      for (const note of realLocalNotes) {
        ensureNoteId(note);
        mergedMap.set(note.id, note);
      }

      const merged = Array.from(mergedMap.values());

      // Najpierw zapisujemy połączone notatki.
      const saved = await uploadNotes(userId, merged);

      // Dopiero po sukcesie aktualizujemy lokalne dane.
      notes = saved.map(normalizeNote);

      if (!notes.length) {
        notes = [
          normalizeNote({
            title: PLACEHOLDER_TITLE,
            content: ""
          })
        ];
      }

      knownCloudIds = new Set(
        saved.map(note => note.id)
      );

      localStorage.setItem(OWNER_KEY, userId);

      saveNotes();
      renderNotes();

      if (notes.length) {
        openNote(notes[0].id);
      }

      setCloudStatus("☁️ Zsynchronizowano");

      console.log("Cloud Sync: gotowe.");
    } catch (error) {
      console.error("Cloud Sync:", error);

      activeUserId = null;

      setCloudStatus("☁️ Błąd synchronizacji");

      alert(
        "Nie udało się zsynchronizować notatek.\n\n" +
        error.message +
        "\n\nTwoje lokalne notatki pozostają na komputerze."
      );
    } finally {
      syncing = false;
    }
  }

  // -----------------------------------------
  // BIEŻĄCA SYNCHRONIZACJA
  // -----------------------------------------

  async function performSync() {
    if (
      syncing ||
      !activeUserId ||
      localStorage.getItem(OWNER_KEY) !== activeUserId
    ) {
      return;
    }

    syncing = true;
    setCloudStatus("☁️ Synchronizowanie...");

    try {
      const localNotes = notes.map(note => {
        return ensureNoteId(normalizeNote(note));
      });

      const localIds = new Set(
        localNotes.map(note => note.id)
      );

      // Usuwanie notatek skasowanych lokalnie.
      const deletedIds = [...knownCloudIds].filter(
        id => !localIds.has(id)
      );

      if (deletedIds.length) {
        const { error } = await client
          .from("notes")
          .delete()
          .eq("owner_id", activeUserId)
          .in("id", deletedIds);

        if (error) {
          throw error;
        }
      }

      const realNotes = localNotes.filter(
        note => !isPlaceholder(note)
      );

      const saved = await uploadNotes(
        activeUserId,
        realNotes
      );

      knownCloudIds = new Set(
        saved.map(note => note.id)
      );

      // Aktualizacja identyfikatorów lokalnych.
      const savedMap = new Map(
        saved.map(note => [note.id, note])
      );

      notes = localNotes.map(note => {
        return savedMap.get(note.id) || note;
      });

      saveNotes();
      renderNotes();

      setCloudStatus("☁️ Zsynchronizowano");
    } catch (error) {
      console.error("Cloud Sync:", error);

      setCloudStatus("☁️ Błąd synchronizacji");
    } finally {
      syncing = false;

      // Jeśli podczas synchronizacji pojawiły się
      // kolejne zmiany, wykonujemy następną próbę.
      if (syncPending) {
        syncPending = false;
        scheduleCloudSync();
      }
    }
  }

  // -----------------------------------------
  // KOLEJKA SYNCHRONIZACJI
  // -----------------------------------------

  function scheduleCloudSync() {
    if (!activeUserId) {
      return;
    }

    syncPending = true;

    clearTimeout(syncTimer);

    syncTimer = setTimeout(() => {
      if (syncing) {
        scheduleCloudSync();
        return;
      }

      syncPending = false;

      syncQueue = syncQueue
        .then(performSync)
        .catch(error => {
          console.error(
            "Kolejka synchronizacji:",
            error
          );
        });
    }, 1200);
  }

  // -----------------------------------------
  // PODŁĄCZENIE DO ZAPISYWANIA
  // -----------------------------------------

  const originalSaveNotes = saveNotes;

  saveNotes = function () {
    const result = originalSaveNotes();

    // Nie sprawdzamy wartości zwracanej przez
    // saveNotes — może ona poprawnie nic nie zwracać.
    scheduleCloudSync();

    return result;
  };

  // -----------------------------------------
  // OBSŁUGA SESJI
  // -----------------------------------------

  async function handleSession(session) {
    const user = session?.user;

    if (!user) {
      activeUserId = null;
      knownCloudIds.clear();

      clearTimeout(syncTimer);

      syncPending = false;

      setCloudStatus("Gotowy");

      return;
    }

    if (activeUserId === user.id) {
      return;
    }

    activeUserId = user.id;
    knownCloudIds.clear();

    await initializeCloud(user.id);
  }

  // -----------------------------------------
  // ZMIANY STANU LOGOWANIA
  // -----------------------------------------

  client.auth.onAuthStateChange((event, session) => {
    if (
      event === "INITIAL_SESSION" ||
      event === "SIGNED_IN" ||
      event === "SIGNED_OUT" ||
      event === "TOKEN_REFRESHED"
    ) {
      queueMicrotask(() => {
        handleSession(session).catch(error => {
          console.error("Sesja Cloud Sync:", error);
        });
      });
    }
  });

  // -----------------------------------------
  // ODCZYT ISTNIEJĄCEJ SESJI
  // -----------------------------------------

  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Odczyt sesji:", error);
      return;
    }

    if (data.session) {
      handleSession(data.session).catch(error => {
        console.error("Uruchomienie Cloud Sync:", error);
      });
    }
  });

})();
