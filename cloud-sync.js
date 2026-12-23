
/* =========================================
   NOTATNIK — SYNCHRONIZACJA Z SUPABASE
   GOTO 8.3.2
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

  let activeUserId = null;
  let syncing = false;
  let syncTimer = null;
  let knownCloudIds = new Set();
  let syncQueue = Promise.resolve();

  // -----------------------------------------
  // POMOCNICZE
  // -----------------------------------------

  function setCloudStatus(message) {
    const status = document.getElementById("saveStatus");

    if (status) {
      status.textContent = message;
    }
  }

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
    return {
      id: note.id,
      owner_id: userId,
      title: note.title || "",
      content: note.content || "",
      color: note.color || "#171923",
      list_type: note.listType || "",
      created_at: new Date(note.created).toISOString(),
      updated_at: new Date(note.updated).toISOString()
    };
  }

  function backupLocalNotes(ownerId) {
    if (!ownerId || !Array.isArray(notes)) return;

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

      if (!backup) return false;

      const parsed = JSON.parse(backup);

      if (!Array.isArray(parsed)) return false;

      notes = parsed.map(normalizeNote);
      return true;
    } catch (error) {
      console.error("Błąd przywracania kopii:", error);
      return false;
    }
  }

  // -----------------------------------------
  // POBIERANIE NOTATEK Z CHMURY
  // -----------------------------------------

  async function fetchCloudNotes(userId) {
    const { data, error } = await client
      .from("notes")
      .select("*")
      .eq("owner_id", userId)
      .order("updated_at", { ascending: false });

    if (error) throw error;

    return (data || []).map(rowToNote);
  }

  // -----------------------------------------
  // ZAPIS NOTATEK W CHMURZE
  // -----------------------------------------

  async function uploadNotes(userId, list) {
    if (!list.length) return [];

    const prepared = list.map(note => {
      if (!validUuid(note.id)) {
        note.id = makeUuid();
      }

      return noteToRow(note, userId);
    });

    // Ograniczenie chroni przed bardzo dużymi
    // żądaniami zawierającymi obrazki base64.
    for (const row of prepared) {
      if (new Blob([row.content]).size > 700000) {
        throw new Error(
          'Notatka "' +
          (row.title || "Bez tytułu") +
          '" jest zbyt duża do tej wersji synchronizacji. Obrazki przeniesiemy do Supabase Storage w kolejnym etapie.'
        );
      }
    }

    const { data, error } = await client
      .from("notes")
      .upsert(prepared, { onConflict: "id" })
      .select("*");

    if (error) throw error;

    return (data || []).map(rowToNote);
  }

  // -----------------------------------------
  // PIERWSZA SYNCHRONIZACJA
  // -----------------------------------------

  async function initializeCloud(userId) {
    if (syncing) return;

    syncing = true;
    setCloudStatus("☁️ Łączenie z chmurą...");

    try {
      const previousOwner = localStorage.getItem(OWNER_KEY);

      // Jeśli zalogował się inny użytkownik,
      // zabezpieczamy poprzednie lokalne notatki.
      if (previousOwner && previousOwner !== userId) {
        backupLocalNotes(previousOwner);
        notes = [];
      }

      // Przy powrocie poprzedniego użytkownika
      // przywracamy jego lokalną kopię.
      if (
        previousOwner &&
        previousOwner !== userId
      ) {
        restoreLocalNotes(userId);
      }

      const cloudNotes = await fetchCloudNotes(userId);

      const localNotes = Array.isArray(notes)
        ? notes.map(normalizeNote)
        : [];

      const cloudMap = new Map(
        cloudNotes.map(note => [note.id, note])
      );

      // Lokalny pusty szablon nie trafia do chmury.
      const realLocalNotes = localNotes.filter(
        note => !isPlaceholder(note)
      );

      // Łączymy notatki lokalne z chmurowymi.
      // Lokalne wersje mają pierwszeństwo dla
      // identycznych identyfikatorów.
      const mergedMap = new Map(cloudMap);

      for (const note of realLocalNotes) {
        if (!validUuid(note.id)) {
          note.id = makeUuid();
        }

        mergedMap.set(note.id, note);
      }

      const merged = Array.from(mergedMap.values());

      // Najpierw zapisujemy połączony zestaw.
      const saved = await uploadNotes(userId, merged);

      // Dopiero po sukcesie podmieniamy lokalną listę.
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
      const localNotes = notes.map(normalizeNote);
      const localIds = new Set(
        localNotes.map(note => note.id)
      );

      // Usuwamy z chmury notatki, które zostały
      // usunięte z lokalnej listy.
      const deletedIds = [...knownCloudIds].filter(
        id => !localIds.has(id)
      );

      if (deletedIds.length) {
        const { error } = await client
          .from("notes")
          .delete()
          .eq("owner_id", activeUserId)
          .in("id", deletedIds);

        if (error) throw error;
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

      // Zapisujemy nowe identyfikatory UUID lokalnie.
      notes = localNotes.map(note => {
        const savedNote = saved.find(
          item => item.id === note.id
        );

        return savedNote || note;
      });

      saveNotes();
      renderNotes();

      setCloudStatus("☁️ Zsynchronizowano");
    } catch (error) {
      console.error("Cloud Sync:", error);
      setCloudStatus("☁️ Błąd synchronizacji");
    } finally {
      syncing = false;
    }
  }

  function scheduleCloudSync() {
    if (!activeUserId || syncing) return;

    clearTimeout(syncTimer);

    syncTimer = setTimeout(() => {
      syncQueue = syncQueue
        .then(performSync)
        .catch(error => {
          console.error("Kolejka synchronizacji:", error);
        });
    }, 1200);
  }

  // -----------------------------------------
  // PODŁĄCZENIE DO ISTNIEJĄCEGO ZAPISU
  // -----------------------------------------

  const originalSaveNotes = saveNotes;

  saveNotes = function () {
    const result = originalSaveNotes();

    if (result) {
      scheduleCloudSync();
    }

    return result;
  };

  // -----------------------------------------
  // LOGOWANIE I WYLOGOWANIE
  // -----------------------------------------

  async function handleSession(session) {
    const user = session?.user;

    if (!user) {
      activeUserId = null;
      knownCloudIds.clear();
      clearTimeout(syncTimer);
      setCloudStatus("Gotowy");
      return;
    }

    if (activeUserId === user.id) return;

    activeUserId = user.id;
    knownCloudIds.clear();

    await initializeCloud(user.id);
  }

  client.auth.onAuthStateChange((event, session) => {
    // Nie wykonujemy zapytań do bazy bezpośrednio
    // wewnątrz callbacku auth.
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

  // Dodatkowe sprawdzenie istniejącej sesji.
  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Odczyt sesji:", error);
      return;
    }

    if (data.session) {
      handleSession(data.session);
    }
  });

})();
