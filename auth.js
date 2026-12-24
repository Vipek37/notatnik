```javascript
(() => {
  "use strict";

  const SUPABASE_URL = "https://aeequxecqwchrsuazolu.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_oRuFkrgZTH9p1SC2wJT-Qw_a4Cd6G_";

  if (!window.supabase?.createClient) {
    console.error("Brak biblioteki Supabase.");
    return;
  }

  if (window.accountClient) return;

  const accountClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  window.accountClient = accountClient;

  let currentSession = null;
  let currentUsername = null;
  let currentMode = "login";
  let profile = {
    display_name: "",
    bio: "",
    avatar_path: "",
    banner_path: ""
  };

  const $ = id => document.getElementById(id);

  const style = document.createElement("style");

  style.textContent = `
    #notatnikAccountButton {
      display:inline-flex !important;
      align-items:center !important;
      gap:9px !important;
      padding:10px 16px !important;
      border:1px solid rgba(151,129,255,.4) !important;
      border-radius:13px !important;
      background:linear-gradient(135deg,#5965e9,#925de8) !important;
      color:white !important;
      font:inherit !important;
      font-size:13px !important;
      font-weight:700 !important;
      cursor:pointer !important;
      box-shadow:0 5px 18px rgba(100,83,225,.25) !important;
      transition:.2s ease !important;
    }

    #notatnikAccountButton::before {
      content:"♙";
      font-size:18px;
    }

    #notatnikAccountButton:hover {
      transform:translateY(-2px) !important;
      filter:brightness(1.13) !important;
      box-shadow:0 8px 25px rgba(100,83,225,.4) !important;
    }

    #notatnikAccountOverlay {
      position:fixed;
      inset:0;
      z-index:99999;
      display:none;
      align-items:center;
      justify-content:center;
      padding:18px;
      background:rgba(0,0,0,.76);
      backdrop-filter:blur(9px);
      overflow-y:auto;
    }

    #notatnikAccountOverlay.visible {
      display:flex;
    }

    #notatnikAccountModal {
      position:relative;
      box-sizing:border-box;
      width:min(480px,100%);
      max-height:92vh;
      overflow-y:auto;
      padding:25px;
      border:1px solid #343747;
      border-radius:19px;
      background:#171923;
      color:#f1f2f8;
      box-shadow:0 25px 80px rgba(0,0,0,.5);
      font-family:inherit;
    }

    #notatnikAccountModal h2 {
      margin:0 0 8px;
      font-size:23px;
    }

    #notatnikAccountDescription {
      color:#9da2b5;
      margin:0 0 20px;
      font-size:14px;
    }

    #notatnikAccountModal label {
      display:block;
      margin:14px 0 7px;
      color:#c9ccda;
      font-size:13px;
    }

    #notatnikAccountModal input,
    #notatnikAccountModal textarea {
      box-sizing:border-box;
      width:100%;
      padding:12px 13px;
      border:1px solid #343747;
      border-radius:9px;
      outline:none;
      background:#101116;
      color:white;
      font:inherit;
    }

    #notatnikAccountModal textarea {
      min-height:90px;
      resize:vertical;
    }

    #notatnikAccountModal input:focus,
    #notatnikAccountModal textarea:focus {
      border-color:#5965e9;
      box-shadow:0 0 0 3px rgba(89,101,233,.15);
    }

    #notatnikAccountMessage {
      min-height:20px;
      margin:14px 0;
      color:#ff8585;
      font-size:13px;
      line-height:1.5;
      overflow-wrap:anywhere;
    }

    #notatnikAccountSubmit,
    #notatnikProfileSave {
      width:100%;
      padding:12px;
      border:0;
      border-radius:10px;
      background:linear-gradient(135deg,#5965e9,#8258df);
      color:white;
      font:inherit;
      font-weight:700;
      cursor:pointer;
      transition:.2s;
    }

    #notatnikAccountSubmit:hover,
    #notatnikProfileSave:hover {
      filter:brightness(1.13);
    }

    #notatnikAccountSubmit:disabled,
    #notatnikProfileSave:disabled {
      opacity:.6;
      cursor:wait;
    }

    #notatnikAccountSwitch,
    #notatnikAccountLogout,
    #notatnikAccountClose {
      border:0;
      background:transparent;
      color:#aab1ff;
      font:inherit;
      cursor:pointer;
    }

    #notatnikAccountSwitch {
      display:block;
      margin:16px auto 0;
    }

    #notatnikAccountClose {
      position:absolute;
      top:12px;
      right:16px;
      color:#a0a4b5;
      font-size:25px;
      z-index:5;
    }

    #notatnikAccountLogout {
      display:block;
      margin:15px auto 0;
      color:#ff9292;
    }

    #notatnikProfileView {
      display:none;
    }

    #notatnikProfileBanner {
      position:relative;
      height:145px;
      margin:-25px -25px 0;
      background:linear-gradient(120deg,#30245f,#6550b8,#26365f);
      background-size:cover;
      background-position:center;
      border-radius:18px 18px 0 0;
    }

    #notatnikProfileAvatar {
      position:absolute;
      left:22px;
      bottom:-38px;
      width:88px;
      height:88px;
      border:4px solid #171923;
      border-radius:23px;
      background:#292d40;
      object-fit:cover;
    }

    #notatnikProfileIdentity {
      padding:48px 0 15px;
    }

    #notatnikProfileName {
      font-size:21px;
      font-weight:800;
      overflow-wrap:anywhere;
    }

    #notatnikProfileUsername {
      margin-top:4px;
      color:#969bb0;
      font-size:13px;
    }

    #notatnikProfileBio {
      margin-top:12px;
      color:#c6c9d6;
      font-size:14px;
      line-height:1.5;
      white-space:pre-wrap;
      overflow-wrap:anywhere;
    }

    .notatnikProfileSection {
      margin-top:17px;
      padding:15px;
      border:1px solid #303447;
      border-radius:13px;
      background:#1d202d;
    }

    .notatnikProfileSection h3 {
      margin:0 0 12px;
      font-size:14px;
    }

    .notatnikProfileUpload {
      display:block;
      width:100%;
      margin-top:9px;
      padding:11px;
      border:1px dashed #5965a5;
      border-radius:9px;
      background:#25283a;
      color:#d5d4ff;
      text-align:center;
      font-size:13px;
      cursor:pointer;
    }

    .notatnikProfileUpload input {
      display:none;
    }

    #notatnikProfileStatus {
      min-height:18px;
      margin:10px 0;
      color:#8de0a5;
      font-size:13px;
    }

    #notatnikProfileEdit {
      display:none;
    }

    .notatnikProfileBack {
      display:block;
      margin:13px auto 0;
      border:0;
      background:transparent;
      color:#aab1ff;
      font:inherit;
      cursor:pointer;
    }

    @media(max-width:500px) {
      #notatnikAccountModal {
        padding:19px;
      }

      #notatnikProfileBanner {
        margin:-19px -19px 0;
      }
    }
  `;

  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.id = "notatnikAccountOverlay";

  overlay.innerHTML = `
    <section id="notatnikAccountModal">
      <button id="notatnikAccountClose" type="button">×</button>

      <div id="notatnikAuthView">
        <h2 id="notatnikAccountTitle">Logowanie</h2>
        <p id="notatnikAccountDescription">
          Zaloguj się do swojego Notatnika.
        </p>

        <form id="notatnikAccountForm">
          <label for="notatnikAccountUsername">Nazwa użytkownika</label>
          <input id="notatnikAccountUsername"
            type="text" minlength="3" maxlength="20"
            autocomplete="username" required>

          <label for="notatnikAccountPassword">Hasło</label>
          <input id="notatnikAccountPassword"
            type="password" minlength="8" maxlength="128"
            autocomplete="current-password" required>

          <div id="notatnikAccountMessage" role="status"></div>

          <button id="notatnikAccountSubmit" type="submit">
            Zaloguj się
          </button>
        </form>

        <button id="notatnikAccountSwitch" type="button">
          Nie masz konta? Zarejestruj się
        </button>
      </div>

      <div id="notatnikProfileView">
        <div id="notatnikProfileBanner">
          <img id="notatnikProfileAvatar" alt="Zdjęcie profilowe">
        </div>

        <div id="notatnikProfileIdentity">
          <div id="notatnikProfileName">Użytkownik</div>
          <div id="notatnikProfileUsername"></div>
          <div id="notatnikProfileBio"></div>
        </div>

        <button id="notatnikProfileEditButton"
          type="button" class="notatnikProfileUpload">
          Edytuj profil
        </button>

        <div id="notatnikProfileEdit">
          <div class="notatnikProfileSection">
            <h3>Zdjęcie profilowe</h3>
            <label class="notatnikProfileUpload">
              Wybierz zdjęcie
              <input id="notatnikAvatarFile" type="file"
                accept="image/png,image/jpeg,image/webp,image/gif">
            </label>
          </div>

          <div class="notatnikProfileSection">
            <h3>Baner profilu</h3>
            <label class="notatnikProfileUpload">
              Wybierz baner
              <input id="notatnikBannerFile" type="file"
                accept="image/png,image/jpeg,image/webp,image/gif">
            </label>
          </div>

          <div class="notatnikProfileSection">
            <h3>Dane profilu</h3>

            <label for="notatnikDisplayName">Nazwa wyświetlana</label>
            <input id="notatnikDisplayName"
              maxlength="30" placeholder="Twoja nazwa">

            <label for="notatnikProfileBioInput">Opis profilu</label>
            <textarea id="notatnikProfileBioInput"
              maxlength="250" placeholder="Napisz coś o sobie..."></textarea>
          </div>

          <div id="notatnikProfileStatus"></div>

          <button id="notatnikProfileSave" type="button">
            Zapisz profil
          </button>

          <button id="notatnikProfileBack"
            type="button" class="notatnikProfileBack">
            Wróć do profilu
          </button>
        </div>

        <button id="notatnikAccountLogout" type="button">
          Wyloguj się
        </button>
      </div>
    </section>
  `;

  document.body.appendChild(overlay);

  function setMessage(message, success = false) {
    $("notatnikAccountMessage").textContent = message || "";
    $("notatnikAccountMessage").style.color =
      success ? "#8de0a5" : "#ff8585";
  }

  function showAuthView() {
    $("notatnikAuthView").style.display = "block";
    $("notatnikProfileView").style.display = "none";
  }

  function showProfileView() {
    $("notatnikAuthView").style.display = "none";
    $("notatnikProfileView").style.display = "block";
    $("notatnikProfileEdit").style.display = "none";
    $("notatnikProfileEditButton").style.display = "block";
    renderProfile();
  }

  function openModal() {
    overlay.classList.add("visible");

    if (currentSession) {
      showProfileView();
      loadProfile();
    } else {
      showAuthView();
      updateMode();
      setMessage("");
    }
  }

  function closeModal() {
    overlay.classList.remove("visible");
  }

  function updateMode() {
    const register = currentMode === "register";

    $("notatnikAccountTitle").textContent =
      register ? "Utwórz konto" : "Logowanie";

    $("notatnikAccountDescription").textContent =
      register
        ? "Utwórz konto, aby korzystać z synchronizacji."
        : "Zaloguj się do swojego Notatnika.";

    $("notatnikAccountSubmit").textContent =
      register ? "Utwórz konto" : "Zaloguj się";

    $("notatnikAccountSwitch").textContent =
      register
        ? "Masz już konto? Zaloguj się"
        : "Nie masz konta? Zarejestruj się";

    $("notatnikAccountPassword").autocomplete =
      register ? "new-password" : "current-password";

    setMessage("");
  }

  async function readFunctionError(error) {
    let message = error?.message || "Nie udało się połączyć z serwerem.";

    try {
      const context = error?.context;

      if (context) {
        const response =
          typeof context.clone === "function" ? context.clone() : context;

        if (typeof response.json === "function") {
          const body = await response.json();
          message = body?.error || body?.message || message;
        }
      }
    } catch (e) {
      console.warn("Nie udało się odczytać błędu:", e);
    }

    return message;
  }

  async function callAccountFunction(body) {
    const { data, error } = await accountClient.functions.invoke(
      "account-manager",
      { body }
    );

    if (error) {
      throw new Error(await readFunctionError(error));
    }

    if (!data) throw new Error("Serwer nie zwrócił odpowiedzi.");
    if (!data.success) {
      throw new Error(data.error || "Operacja nie powiodła się.");
    }

    return data;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const username = $("notatnikAccountUsername").value.trim();
    const password = $("notatnikAccountPassword").value;

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      setMessage("Nazwa musi mieć 3–20 znaków: litery, cyfry lub _.");
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setMessage("Hasło musi mieć od 8 do 128 znaków.");
      return;
    }

    const button = $("notatnikAccountSubmit");
    button.disabled = true;
    button.textContent = "Proszę czekać…";
    setMessage("");

    try {
      const action = currentMode === "register" ? "register" : "login";

      const result = await callAccountFunction({
        action,
        username,
        password
      });

      if (!result.session?.access_token ||
          !result.session?.refresh_token) {
        throw new Error("Serwer nie zwrócił prawidłowej sesji.");
      }

      const { data, error } = await accountClient.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token
      });

      if (error) throw error;

      currentSession = data.session;
      currentUsername = result.username || username;

      updateAccountButton();

      setMessage(
        action === "register"
          ? "Konto zostało utworzone."
          : "Zalogowano pomyślnie.",
        true
      );

      setTimeout(() => {
        showProfileView();
        loadProfile();
      }, 500);

    } catch (error) {
      console.error("Błąd konta:", error);
      setMessage(error.message || "Wystąpił nieznany błąd.");
    } finally {
      button.disabled = false;
      button.textContent =
        currentMode === "register" ? "Utwórz konto" : "Zaloguj się";
    }
  }

  function getPublicUrl(path) {
    if (!path) return "";

    const { data } = accountClient.storage
      .from("profile-media")
      .getPublicUrl(path);

    return data.publicUrl;
  }

  function renderProfile() {
    const displayName =
      profile.display_name || currentUsername || "Użytkownik";

    $("notatnikProfileName").textContent = displayName;
    $("notatnikProfileUsername").textContent =
      "@" + (currentUsername || "użytkownik");

    $("notatnikProfileBio").textContent =
      profile.bio || "Ten użytkownik nie dodał jeszcze opisu.";

    const avatar = getPublicUrl(profile.avatar_path);
    const banner = getPublicUrl(profile.banner_path);

    $("notatnikProfileAvatar").src =
      avatar || "data:image/svg+xml," + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100%" height="100%" fill="#292d40"/><text x="50%" y="58%" text-anchor="middle" font-size="48" fill="#aaaaff">♙</text></svg>'
      );

    $("notatnikProfileBanner").style.backgroundImage = banner
      ? `url("${banner}")`
      : "linear-gradient(120deg,#30245f,#6550b8,#26365f)";
  }

  async function loadProfile() {
    if (!currentSession?.user?.id) return;

    $("notatnikProfileStatus").textContent = "Ładowanie profilu...";

    const { data, error } = await accountClient
      .from("user_profiles")
      .select("display_name,bio,avatar_path,banner_path")
      .eq("user_id", currentSession.user.id)
      .maybeSingle();

    if (error) {
      console.error("Błąd pobierania profilu:", error);
      $("notatnikProfileStatus").textContent =
        "Nie udało się pobrać profilu: " + error.message;
      return;
    }

    if (data) {
      profile = {
        display_name: data.display_name || "",
        bio: data.bio || "",
        avatar_path: data.avatar_path || "",
        banner_path: data.banner_path || ""
      };
    } else {
      profile = {
        display_name: currentUsername || "",
        bio: "",
        avatar_path: "",
        banner_path: ""
      };
    }

    $("notatnikDisplayName").value = profile.display_name;
    $("notatnikProfileBioInput").value = profile.bio;

    $("notatnikProfileStatus").textContent = "";
    renderProfile();
  }

  async function uploadProfileImage(file, kind) {
    if (!currentSession?.user?.id) {
      throw new Error("Najpierw zaloguj się na konto.");
    }

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      throw new Error("Wybierz plik graficzny.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Obraz może mieć maksymalnie 5 MB.");
    }

    const extensionMap = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif"
    };

    const extension = extensionMap[file.type];

    if (!extension) {
      throw new Error("Dozwolone formaty: JPG, PNG, WEBP i GIF.");
    }

    const path =
      currentSession.user.id + "/" + kind + "-" +
      Date.now() + "." + extension;

    const { error } = await accountClient.storage
      .from("profile-media")
      .upload(path, file, {
        contentType: file.type,
        upsert: false
      });

    if (error) throw error;

    if (kind === "avatar") {
      profile.avatar_path = path;
    } else {
      profile.banner_path = path;
    }

    renderProfile();
  }

  async function saveProfile() {
    if (!currentSession?.user?.id) {
      $("notatnikProfileStatus").textContent = "Zaloguj się ponownie.";
      return;
    }

    const button = $("notatnikProfileSave");
    button.disabled = true;
    button.textContent = "Zapisywanie...";
    $("notatnikProfileStatus").textContent = "";

    try {
      const displayName = $("notatnikDisplayName").value.trim();
      const bio = $("notatnikProfileBioInput").value.trim();

      if (displayName.length > 30) {
        throw new Error("Nazwa może mieć maksymalnie 30 znaków.");
      }

      if (bio.length > 250) {
        throw new Error("Opis może mieć maksymalnie 250 znaków.");
      }

      const updatedProfile = {
        user_id: currentSession.user.id,
        display_name: displayName,
        bio,
        avatar_path: profile.avatar_path,
        banner_path: profile.banner_path,
        updated_at: new Date().toISOString()
      };

      const { error } = await accountClient
        .from("user_profiles")
        .upsert(updatedProfile, { onConflict: "user_id" });

      if (error) throw error;

      profile = {
        display_name: displayName,
        bio,
        avatar_path: profile.avatar_path,
        banner_path: profile.banner_path
      };

      renderProfile();

      $("notatnikProfileStatus").textContent =
        "Profil został zapisany!";

    } catch (error) {
      console.error("Błąd zapisywania profilu:", error);
      $("notatnikProfileStatus").textContent =
        "Błąd: " + error.message;
    } finally {
      button.disabled = false;
      button.textContent = "Zapisz profil";
    }
  }

  async function logout() {
    const { error } = await accountClient.auth.signOut();

    if (error) {
      $("notatnikProfileStatus").textContent = error.message;
      return;
    }

    currentSession = null;
    currentUsername = null;

    profile = {
      display_name: "",
      bio: "",
      avatar_path: "",
      banner_path: ""
    };

    updateAccountButton();
    closeModal();
  }

  function updateAccountButton() {
    const button = $("notatnikAccountButton");
    if (!button) return;

    button.textContent = currentSession
      ? "Mój profil"
      : "Konto";
  }

  function createAccountButton() {
    const existing = $("notatnikAccountButton");
    if (existing) return;

    const button = document.createElement("button");
    button.id = "notatnikAccountButton";
    button.type = "button";
    button.textContent = "Konto";
    button.addEventListener("click", openModal);

    const topbar =
      document.querySelector(".topbar") ||
      document.querySelector("header");

    if (topbar) {
      topbar.appendChild(button);
    } else {
      document.body.appendChild(button);
    }
  }

  $("notatnikAccountForm").addEventListener(
    "submit",
    handleSubmit
  );

  $("notatnikAccountSwitch").addEventListener("click", () => {
    currentMode =
      currentMode === "login" ? "register" : "login";

    updateMode();
  });

  $("notatnikAccountClose").addEventListener("click", closeModal);

  $("notatnikAccountLogout").addEventListener("click", logout);

  $("notatnikProfileEditButton").addEventListener("click", () => {
    $("notatnikProfileEdit").style.display = "block";
    $("notatnikProfileEditButton").style.display = "none";
    $("notatnikProfileStatus").textContent = "";
  });

  $("notatnikProfileBack").addEventListener("click", () => {
    $("notatnikProfileEdit").style.display = "none";
    $("notatnikProfileEditButton").style.display = "block";
    renderProfile();
  });

  $("notatnikProfileSave").addEventListener("click", saveProfile);

  $("notatnikAvatarFile").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;

    $("notatnikProfileStatus").textContent = "Wgrywanie zdjęcia...";

    try {
      await uploadProfileImage(file, "avatar");
      $("notatnikProfileStatus").textContent =
        "Zdjęcie wgrane. Kliknij Zapisz profil.";
    } catch (error) {
      $("notatnikProfileStatus").textContent =
        "Błąd zdjęcia: " + error.message;
    }

    event.target.value = "";
  });

  $("notatnikBannerFile").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;

    $("notatnikProfileStatus").textContent = "Wgrywanie baneru...";

    try {
      await uploadProfileImage(file, "banner");
      $("notatnikProfileStatus").textContent =
        "Baner wgrany. Kliknij Zapisz profil.";
    } catch (error) {
      $("notatnikProfileStatus").textContent =
        "Błąd baneru: " + error.message;
    }

    event.target.value = "";
  });

  overlay.addEventListener("click", event => {
    if (event.target === overlay) closeModal();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeModal();
  });

  createAccountButton();

  accountClient.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Błąd odczytu sesji:", error);
      return;
    }

    currentSession = data.session;
    currentUsername =
      data.session?.user?.user_metadata?.username || null;

    updateAccountButton();
  });

  accountClient.auth.onAuthStateChange((_event, session) => {
    currentSession = session;
    currentUsername =
      session?.user?.user_metadata?.username || currentUsername;

    if (!session) currentUsername = null;

    updateAccountButton();
  });
})();
```
