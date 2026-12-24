
(() => {
  "use strict";

  const client = window.accountClient;

  if (!client) {
    console.error("Notatnik: brak accountClient. Sprawdź kolejność skryptów.");
    return;
  }

  const OWNER_KEY = "notatnik_cloud_owner";
  const BACKUP_PREFIX = "notatnik_notes_backup_";
  const ID_MAP_PREFIX = "notatnik_cloud_id_map_";
  const PLACEHOLDER_TITLE = "Pierwsza notatka";
  const MAX_NOTE_SIZE = 700000;

  let activeUserId = null;
  let syncing = false;
  let syncTimer = null;
  let knownCloudIds = new Set();
  let syncQueue = Promise.resolve();
  let idMap = {};
  let suppressSync = false;

  function storageGet(key, fallback = null) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error("Błąd zapisu kopii synchronizacji:", error);
      return false;
    }
  }

  function backupKey(userId) {
    return BACKUP_PREFIX + userId;
  }

  function mapKey(userId) {
    return ID_MAP_PREFIX + userId;
  }

  function loadIdMap(userId) {
    idMap = storageGet(mapKey(userId), {}) || {};
  }

  function saveIdMap() {
    if (activeUserId) {
      storageSet(mapKey(activeUserId), idMap);
    }
  }

  function isUuid(value) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(value || "")
    );
  }

  function cloudIdFor(localId) {
    const key = String(localId);

    if (isUuid(key)) {
      return key;
    }

    if (!idMap[key]) {
      idMap[key] = crypto.randomUUID();
      saveIdMap();
    }

    return idMap[key];
  }

  function localIdFor(cloudId) {
    for (const [localId, mappedCloudId] of Object.entries(idMap)) {
      if (mappedCloudId === cloudId) {
        return localId;
      }
    }

    return cloudId;
  }

  function currentNotes() {
    return Array.isArray(notes) ? notes : [];
  }

  function cloneNotes(source) {
    return structuredClone(
      Array.isArray(source) ? source : []
    );
  }

  function rowToNote(row) {
    return normalizeNote({
      id: localIdFor(row.id),
      title: row.title ?? "",
      content: row.content ?? "",
      color: row.color ?? "#171923",
      listType: row.list_type ?? "",
      created: row.created_at
        ? new Date(row.created_at).getTime()
        : Date.now(),
      updated: row.updated_at
        ? new Date(row.updated_at).getTime()
        : Date.now(),
      locked: row.locked === true
    });
  }

  function noteToRow(note) {
    const content = String(note.content ?? "");

    if (content.length > MAX_NOTE_SIZE) {
      throw new Error(
        `Notatka „${note.title || "Bez tytułu"}” jest za duża do synchronizacji.`
      );
    }

    const cloudId = cloudIdFor(note.id);

    return {
      id: cloudId,
      owner_id: activeUserId,
      title: String(note.title ?? ""),
      content,
      color: String(note.color ?? "#171923"),
      list_type: String(note.listType ?? ""),
      locked: note.locked === true,
      created_at: new Date(
        Number(note.created) || Date.now()
      ).toISOString(),
      updated_at: new Date(
        Number(note.updated) || Date.now()
      ).toISOString()
    };
  }

  function saveLocalBackup(userId) {
    if (!userId) return;

    storageSet(
      backupKey(userId),
      cloneNotes(currentNotes())
    );
  }

  function restoreLocalBackup(userId) {
    const backup = storageGet(backupKey(userId), null);

    if (Array.isArray(backup)) {
      notes = backup.map(note => normalizeNote(note));
      return true;
    }

    return false;
  }

  async function fetchCloudNotes(userId) {
    const { data, error } = await client
      .from("notes")
      .select(
        "id,owner_id,title,content,color,list_type,created_at,updated_at,locked"
      )
      .eq("owner_id", userId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    return Array.isArray(data) ? data : [];
  }

  async function uploadNotes(list) {
    const realNotes = list.filter(note => {
      return !(
        note.title === PLACEHOLDER_TITLE &&
        !note.content
      );
    });

    if (!realNotes.length) return;

    const rows = realNotes.map(noteToRow);

    const { error } = await client
      .from("notes")
      .upsert(rows, { onConflict: "id" });

    if (error) throw error;
  }

  async function initializeCloud(userId) {
    if (!userId) return;

    if (activeUserId && activeUserId !== userId) {
      saveLocalBackup(activeUserId);
    }

    activeUserId = userId;
    loadIdMap(userId);
    knownCloudIds.clear();

    suppressSync = true;
    syncing = true;

    try {
      const previousOwner = localStorage.getItem(OWNER_KEY);

      if (previousOwner && previousOwner !== userId) {
        saveLocalBackup(previousOwner);
        notes = [];
        restoreLocalBackup(userId);
      }
      
      // Przy pierwszym logowaniu zachowujemy dotychczasowe
      // lokalne notatki — zostaną połączone z notatkami z chmury.
      localStorage.setItem(OWNER_KEY, userId);
      }

      const localBeforeFetch = cloneNotes(currentNotes());
      const cloudRows = await fetchCloudNotes(userId);

      cloudRows.forEach(row => knownCloudIds.add(row.id));

      const cloudNotes = cloudRows.map(rowToNote);
      const merged = new Map();

      cloudNotes.forEach(note => {
        merged.set(String(note.id), note);
      });

      localBeforeFetch.forEach(note => {
        merged.set(String(note.id), normalizeNote(note));
      });

      notes = Array.from(merged.values()).map(note =>
        normalizeNote(note)
      );

      if (!notes.length) {
        notes = [
          normalizeNote({
            title: PLACEHOLDER_TITLE,
            content: "",
            color: "#171923"
          })
        ];
      }

      saveLocalBackup(userId);

      if (typeof saveNotes === "function") {
        saveNotes();
      }

      if (typeof renderNotes === "function") {
        renderNotes();
      }

      if (typeof openNote === "function" && notes.length) {
        openNote(notes[0].id);
      }

      await uploadNotes(notes);

      const refreshedRows = await fetchCloudNotes(userId);
      knownCloudIds = new Set(refreshedRows.map(row => row.id));

      saveLocalBackup(userId);
      console.info("Notatnik: synchronizacja konta zakończona.");
    } catch (error) {
      console.error("Błąd inicjalizacji synchronizacji:", error);
      showSyncError(error);
    } finally {
      syncing = false;
      suppressSync = false;
    }
  }

  async function performSync() {
    if (!activeUserId || syncing || suppressSync) return;

    syncing = true;

    try {
      const list = cloneNotes(currentNotes());

      const localCloudIds = new Set(
        list
          .filter(note => !(
            note.title === PLACEHOLDER_TITLE &&
            !note.content
          ))
          .map(note => cloudIdFor(note.id))
      );

      const idsToDelete = Array.from(knownCloudIds).filter(
        id => !localCloudIds.has(id)
      );

      if (idsToDelete.length) {
        const { error } = await client
          .from("notes")
          .delete()
          .eq("owner_id", activeUserId)
          .in("id", idsToDelete);

        if (error) throw error;
      }

      await uploadNotes(list);

      const rows = await fetchCloudNotes(activeUserId);
      knownCloudIds = new Set(rows.map(row => row.id));

      saveLocalBackup(activeUserId);

      console.info("Notatnik: synchronizacja zakończona.");
    } catch (error) {
      console.error("Błąd synchronizacji Notatnika:", error);
      showSyncError(error);
    } finally {
      syncing = false;
    }
  }

  function showSyncError(error) {
    const message =
      error?.message ||
      error?.details ||
      "Nie udało się zsynchronizować notatek.";

    console.error("Szczegóły synchronizacji:", message);

    if (typeof window.setSaveStatus === "function") {
      window.setSaveStatus("Błąd synchronizacji — notatki zapisane lokalnie");
    }
  }

  function scheduleCloudSync() {
    if (!activeUserId || syncing || suppressSync) return;

    clearTimeout(syncTimer);

    syncTimer = setTimeout(() => {
      syncQueue = syncQueue
        .then(() => performSync())
        .catch(error => {
          console.error("Kolejka synchronizacji:", error);
        });
    }, 1200);
  }

  // Kopia oryginalnego zapisu lokalnego.
  const originalSaveNotes = window.saveNotes;

  if (typeof originalSaveNotes === "function") {
    window.saveNotes = function (...args) {
      const result = originalSaveNotes.apply(this, args);

      if (activeUserId && !suppressSync) {
        saveLocalBackup(activeUserId);
        scheduleCloudSync();
      }

      return result;
    };
  }

  // Obsługa sesji Supabase.
  client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      if (activeUserId) {
        saveLocalBackup(activeUserId);
      }

      activeUserId = null;
      knownCloudIds.clear();
      clearTimeout(syncTimer);
      return;
    }

    if (
      session?.user?.id &&
      ["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event)
    ) {
      const userId = session.user.id;

      if (activeUserId !== userId) {
        setTimeout(() => {
          initializeCloud(userId);
        }, 0);
      }
    }
  });

  // Dodatkowe sprawdzenie istniejącej sesji po uruchomieniu.
  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Nie udało się pobrać sesji:", error);
      return;
    }

    const userId = data?.session?.user?.id;

    if (userId && activeUserId !== userId) {
      initializeCloud(userId);
    }
  });

  window.notatnikCloudSync = {
    sync: scheduleCloudSync,
    syncNow: () => {
      syncQueue = syncQueue.then(() => performSync());
      return syncQueue;
    },
    getUserId: () => activeUserId
  };
})();
