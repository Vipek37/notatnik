(() => {
  "use strict";

  const ACCOUNTS_KEY = "notatnik_local_accounts_v1";
  const CURRENT_KEY = "notatnik_local_current_user";

  const $ = id => document.getElementById(id);

  let currentUsername = null;
  let currentMode = "login";
  let activeDrag = null;

  const DEFAULT_PROFILE = {
    display_name: "",
    bio: "",
    avatar_data: "",
    banner_data: "",
    avatar_position_x: 50,
    avatar_position_y: 50,
    banner_position_x: 50,
    banner_position_y: 50
  };

  let profile = { ...DEFAULT_PROFILE };
  let savedProfile = { ...profile };

  const DEFAULT_AVATAR =
    "data:image/svg+xml," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
        <rect width="100%" height="100%" rx="50" fill="#252630"/>
        <text x="50%" y="60%" text-anchor="middle"
          font-size="48" fill="#aeb0bd">♙</text>
      </svg>
    `);

  const style = document.createElement("style");

  style.textContent = `
    #notatnikAccountOverlay {
      --profile-accent: var(--accent, #5965e9);
      --profile-accent-hover: var(--accent-hover, var(--profile-accent));
      --profile-bg: var(--bg, #101116);
      --profile-panel: var(--panel, #171820);
      --profile-sidebar: var(--sidebar, #171820);
      --profile-border: var(--border, #30313b);
      --profile-text: var(--text, #f1f1f5);
      --profile-muted: var(--muted, #9293a0);
      color: var(--profile-text);
    }

    #notatnikAccountButton {
      display:inline-flex !important;
      align-items:center !important;
      justify-content:center !important;
      gap:9px !important;
      padding:10px 16px !important;
      border:1px solid var(--accent) !important;
      border-radius:9px !important;
      background:var(--accent) !important;
      color:white !important;
      font:inherit !important;
      font-size:13px !important;
      font-weight:800 !important;
      cursor:pointer !important;
      transition:.2s ease !important;
    }

    #notatnikAccountButton::before {
      content:"♙";
      font-size:17px;
    }

    #notatnikAccountButton:hover {
      transform:translateY(-2px);
      filter:brightness(1.08);
    }

    #notatnikAccountOverlay {
      position:fixed;
      inset:0;
      z-index:99999;
      display:none;
      align-items:center;
      justify-content:center;
      padding:18px;
      background:rgba(0,0,0,.78);
      backdrop-filter:blur(10px);
      overflow-y:auto;
    }

    #notatnikAccountOverlay.visible {
      display:flex;
    }

    #notatnikAccountModal {
      position:relative;
      box-sizing:border-box;
      width:min(900px,96vw);
      max-height:92vh;
      overflow:hidden;
      padding:0;
      border:1px solid var(--profile-border);
      border-radius:16px;
      background:var(--profile-bg);
      color:var(--profile-text);
      box-shadow:0 25px 90px rgba(0,0,0,.65);
      font-family:inherit;
    }

    #notatnikAccountClose {
      position:absolute;
      top:15px;
      right:17px;
      z-index:20;
      width:34px;
      height:34px;
      border:1px solid var(--profile-border);
      border-radius:8px;
      background:var(--profile-panel);
      color:var(--profile-text);
      font-size:23px;
      cursor:pointer;
    }

    #notatnikAccountClose:hover {
      background:var(--profile-accent);
      color:white;
    }

    #notatnikAuthView {
      max-width:440px;
      margin:auto;
      padding:35px;
    }

    #notatnikAuthView h2 {
      margin:0 0 8px;
      font-size:25px;
    }

    #notatnikAccountDescription {
      margin:0 0 22px;
      color:var(--profile-muted);
      font-size:13px;
      line-height:1.6;
    }

    #notatnikAccountModal label {
      display:block;
      margin:14px 0 7px;
      color:var(--profile-text);
      font-size:13px;
    }

    #notatnikAccountModal input,
    #notatnikAccountModal textarea {
      box-sizing:border-box;
      width:100%;
      padding:12px 13px;
      border:1px solid var(--profile-border);
      border-radius:8px;
      outline:none;
      background:var(--profile-panel);
      color:var(--profile-text);
      font:inherit;
    }

    #notatnikAccountModal textarea {
      min-height:100px;
      resize:vertical;
    }

    #notatnikAccountModal input:focus,
    #notatnikAccountModal textarea:focus {
      border-color:var(--profile-accent);
      box-shadow:0 0 0 3px color-mix(in srgb, var(--profile-accent) 18%, transparent);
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
      border:1px solid var(--profile-accent);
      border-radius:8px;
      background:var(--profile-accent);
      color:white;
      font:inherit;
      font-weight:850;
      cursor:pointer;
      transition:.2s;
    }

    #notatnikAccountSubmit:hover,
    #notatnikProfileSave:hover {
      background:var(--profile-accent-hover);
      filter:brightness(1.08);
    }

    #notatnikAccountSubmit:disabled,
    #notatnikProfileSave:disabled {
      opacity:.6;
      cursor:wait;
    }

    #notatnikAccountSwitch {
      display:block;
      margin:17px auto 0;
      border:0;
      background:transparent;
      color:var(--profile-accent);
      font:inherit;
      font-size:13px;
      cursor:pointer;
    }

    #notatnikProfileView {
      display:none;
      min-height:570px;
    }

    .medal-profile-layout {
      display:grid;
      grid-template-columns:210px minmax(0,1fr);
      min-height:570px;
    }

    .medal-profile-sidebar {
      padding:26px 14px;
      background:var(--profile-sidebar);
      border-right:1px solid var(--profile-border);
    }

    .medal-profile-brand {
      padding:5px 12px 29px;
      font-size:20px;
      font-weight:950;
      letter-spacing:-.7px;
      color:var(--profile-text);
    }

    .medal-profile-brand span {
      color:var(--profile-accent);
    }

    .medal-profile-nav-title {
      padding:12px;
      color:var(--profile-muted);
      font-size:10px;
      font-weight:900;
      letter-spacing:1.3px;
    }

    .medal-profile-tab {
      display:flex;
      align-items:center;
      gap:12px;
      width:100%;
      margin:4px 0;
      padding:12px;
      border:1px solid transparent;
      border-radius:8px;
      background:transparent;
      color:var(--profile-muted);
      text-align:left;
      font:inherit;
      font-size:13px;
      cursor:pointer;
      transition:.18s;
    }

    .medal-profile-tab:hover {
      background:color-mix(in srgb, var(--profile-accent) 10%, var(--profile-panel));
      color:var(--profile-text);
    }

    .medal-profile-tab.active {
      background:color-mix(in srgb, var(--profile-accent) 17%, var(--profile-panel));
      border-color:color-mix(in srgb, var(--profile-accent) 30%, var(--profile-border));
      color:var(--profile-text);
      box-shadow:inset 3px 0 var(--profile-accent);
    }

    .medal-profile-tab-icon {
      width:20px;
      text-align:center;
      font-size:17px;
    }

    .medal-profile-content {
      min-width:0;
      max-height:92vh;
      overflow-y:auto;
      padding:32px;
      background:var(--profile-bg);
    }

    .medal-profile-heading {
      margin:0 0 7px;
      color:var(--profile-text);
      font-size:24px;
      font-weight:850;
    }

    .medal-profile-subtitle {
      margin:0 0 25px;
      color:var(--profile-muted);
      font-size:13px;
      line-height:1.6;
    }

    .medal-profile-panel {
      display:none;
    }

    .medal-profile-panel.active {
      display:block;
      animation:medalPanelIn .2s ease;
    }

    @keyframes medalPanelIn {
      from {opacity:0;transform:translateY(5px)}
      to {opacity:1;transform:translateY(0)}
    }

    .medal-profile-card,
    .notatnikProfileSection {
      margin:15px 0;
      padding:19px;
      border:1px solid var(--profile-border);
      border-radius:11px;
      background:var(--profile-panel);
    }

    .medal-profile-card h3,
    .notatnikProfileSection h3 {
      margin:0 0 8px;
      color:var(--profile-text);
      font-size:14px;
    }

    .medal-profile-card p {
      margin:0;
      color:var(--profile-muted);
      font-size:12px;
      line-height:1.6;
      overflow-wrap:anywhere;
    }

    .medal-profile-preview {
      overflow:hidden;
      border:1px solid var(--profile-border);
      border-radius:12px;
      background:var(--profile-panel);
    }

    #notatnikProfileBanner {
      position:relative;
      height:175px;
      margin:0;
      background:linear-gradient(
        120deg,
        var(--profile-panel),
        color-mix(in srgb, var(--profile-accent) 35%, var(--profile-panel)),
        var(--profile-bg)
      );
      background-size:cover;
      background-position:50% 50%;
      cursor:grab;
      touch-action:none;
      user-select:none;
    }

    #notatnikProfileAvatar {
      position:absolute;
      left:23px;
      bottom:-40px;
      width:100px;
      height:100px;
      box-sizing:border-box;
      border:5px solid var(--profile-panel);
      border-radius:50%;
      background:var(--profile-bg);
      object-fit:cover;
      object-position:50% 50%;
      cursor:grab;
      touch-action:none;
      user-select:none;
      -webkit-user-drag:none;
      z-index:2;
    }

    #notatnikProfileBanner:active,
    #notatnikProfileAvatar:active {
      cursor:grabbing;
    }

    #notatnikProfileIdentity {
      padding:50px 22px 22px;
    }

    #notatnikProfileName {
      color:var(--profile-text);
      font-size:23px;
      font-weight:850;
      overflow-wrap:anywhere;
    }

    #notatnikProfileUsername {
      margin-top:5px;
      color:var(--profile-muted);
      font-size:13px;
    }

    #notatnikProfileBio {
      margin-top:15px;
      color:var(--profile-text);
      font-size:13px;
      line-height:1.6;
      white-space:pre-wrap;
      overflow-wrap:anywhere;
    }

    #notatnikProfileEditButton {
      margin-top:16px;
      padding:11px 17px;
      border:1px solid var(--profile-accent);
      border-radius:8px;
      background:var(--profile-accent);
      color:white;
      font:inherit;
      font-size:13px;
      font-weight:850;
      cursor:pointer;
    }

    #notatnikProfileEditButton:hover {
      filter:brightness(1.1);
    }

    #notatnikProfileEdit {
      display:none;
    }

    .notatnikProfileUpload {
      display:block;
      width:100%;
      margin-top:9px;
      padding:12px;
      border:1px dashed var(--profile-accent);
      border-radius:8px;
      background:color-mix(in srgb, var(--profile-accent) 8%, var(--profile-panel));
      color:var(--profile-text);
      text-align:center;
      font-size:13px;
      cursor:pointer;
    }

    .notatnikProfileUpload:hover {
      background:color-mix(in srgb, var(--profile-accent) 16%, var(--profile-panel));
    }

    .notatnikProfileUpload input {
      display:none !important;
    }

    .notatnikProfileActions {
      display:grid;
      grid-template-columns:1fr 1fr;
      gap:8px;
      margin-top:9px;
    }

    .notatnikProfileSmallButton {
      padding:10px;
      border:1px solid var(--profile-border);
      border-radius:8px;
      background:var(--profile-panel);
      color:var(--profile-text);
      font:inherit;
      font-size:12px;
      cursor:pointer;
    }

    .notatnikProfileSmallButton:hover {
      border-color:var(--profile-accent);
    }

    .notatnikProfileSmallButton.danger {
      color:#ffaaaa;
      border-color:#654040;
    }

    #notatnikProfilePreviewHint {
      margin-top:12px;
      color:var(--profile-muted);
      font-size:12px;
      line-height:1.5;
    }

    #notatnikProfileStatus {
      min-height:20px;
      margin:12px 0;
      color:var(--profile-accent);
      font-size:13px;
    }

    #notatnikProfileStatus[data-error="true"] {
      color:#ff9292;
    }

    #notatnikProfileStatus[data-success="true"] {
      color:var(--profile-accent);
    }

    .notatnikProfileBack {
      display:block;
      margin:14px auto 0;
      border:0;
      background:transparent;
      color:var(--profile-accent);
      font:inherit;
      font-size:13px;
      cursor:pointer;
    }

    #notatnikAccountLogout {
      margin-top:12px;
      padding:11px 15px;
      border:1px solid #633b3b;
      border-radius:8px;
      background:#2b1d1d;
      color:#ff9999;
      font:inherit;
      font-size:13px;
      cursor:pointer;
    }

    #notatnikAccountLogout:hover {
      background:#422424;
    }

    .medal-account-badge {
      display:inline-flex;
      align-items:center;
      gap:7px;
      padding:6px 10px;
      border:1px solid var(--profile-accent);
      border-radius:6px;
      background:color-mix(in srgb, var(--profile-accent) 15%, var(--profile-panel));
      color:var(--profile-text);
      font-size:11px;
      font-weight:800;
    }

    @media(max-width:650px) {
      #notatnikAccountModal {
        width:96vw;
        max-height:95vh;
      }

      .medal-profile-layout {
        grid-template-columns:1fr;
      }

      .medal-profile-sidebar {
        display:flex;
        flex-wrap:wrap;
        gap:5px;
        padding:12px;
        border-right:0;
        border-bottom:1px solid var(--profile-border);
      }

      .medal-profile-brand,
      .medal-profile-nav-title {
        display:none;
      }

      .medal-profile-tab {
        flex:1;
        justify-content:center;
        width:auto;
        gap:5px;
        padding:10px 6px;
        font-size:11px;
      }

      .medal-profile-tab-icon {
        display:none;
      }

      .medal-profile-content {
        padding:20px;
      }

      #notatnikAuthView {
        padding:28px 20px;
      }
    }
  `;

  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.id = "notatnikAccountOverlay";

  overlay.innerHTML = `
    <section id="notatnikAccountModal">
      <button id="notatnikAccountClose" type="button" aria-label="Zamknij">×</button>

      <div id="notatnikAuthView">
        <h2 id="notatnikAccountTitle">Logowanie</h2>

        <p id="notatnikAccountDescription">
          Zaloguj się do swojego lokalnego Notatnika.
        </p>

        <form id="notatnikAccountForm">
          <label for="notatnikAccountUsername">Nazwa użytkownika</label>
          <input id="notatnikAccountUsername"
            type="text"
            minlength="3"
            maxlength="20"
            autocomplete="username"
            required>

          <label for="notatnikAccountPassword">Hasło</label>
          <input id="notatnikAccountPassword"
            type="password"
            minlength="8"
            maxlength="128"
            autocomplete="current-password"
            required>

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
        <div class="medal-profile-layout">
          <aside class="medal-profile-sidebar">
            <div class="medal-profile-brand">NOTATNIK<span>.</span></div>

            <div class="medal-profile-nav-title">USTAWIENIA KONTA</div>

            <button class="medal-profile-tab active" type="button" data-tab="profile">
              <span class="medal-profile-tab-icon">♙</span>
              Mój profil
            </button>

            <button class="medal-profile-tab" type="button" data-tab="custom">
              <span class="medal-profile-tab-icon">✦</span>
              Personalizacja
            </button>

            <button class="medal-profile-tab" type="button" data-tab="account">
              <span class="medal-profile-tab-icon">⚙</span>
              Konto
            </button>
          </aside>

          <main class="medal-profile-content">
            <section class="medal-profile-panel active" data-panel="profile">
              <h2 class="medal-profile-heading">Mój profil</h2>
              <p class="medal-profile-subtitle">
                Tak wygląda Twój profil w Notatniku.
              </p>

              <div class="medal-profile-preview">
                <div id="notatnikProfileBanner">
                  <img id="notatnikProfileAvatar" alt="Zdjęcie profilowe">
                </div>

                <div id="notatnikProfileIdentity">
                  <div id="notatnikProfileName">Użytkownik</div>
                  <div id="notatnikProfileUsername"></div>
                  <div id="notatnikProfileBio"></div>
                </div>
              </div>

              <div id="notatnikProfilePreviewHint">
                Przeciągnij zdjęcie profilowe lub baner, aby ustawić kadr.
              </div>

              <button id="notatnikProfileEditButton" type="button">
                ✎ Edytuj profil
              </button>
            </section>

            <section class="medal-profile-panel" data-panel="custom">
              <h2 class="medal-profile-heading">Personalizacja</h2>
              <p class="medal-profile-subtitle">
                Zmień zdjęcie, baner i informacje wyświetlane na Twoim profilu.
              </p>

              <div id="notatnikProfileEdit">
                <div class="notatnikProfileSection">
                  <h3>Zdjęcie profilowe</h3>

                  <label class="notatnikProfileUpload">
                    Wybierz zdjęcie
                    <input id="notatnikAvatarFile" type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif">
                  </label>

                  <div class="notatnikProfileActions">
                    <button id="notatnikAvatarRemove" type="button"
                      class="notatnikProfileSmallButton danger">
                      Usuń zdjęcie
                    </button>

                    <button id="notatnikAvatarRestore" type="button"
                      class="notatnikProfileSmallButton">
                      Przywróć zapisane
                    </button>
                  </div>
                </div>

                <div class="notatnikProfileSection">
                  <h3>Baner profilu</h3>

                  <label class="notatnikProfileUpload">
                    Wybierz baner
                    <input id="notatnikBannerFile" type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif">
                  </label>

                  <div class="notatnikProfileActions">
                    <button id="notatnikBannerRemove" type="button"
                      class="notatnikProfileSmallButton danger">
                      Usuń baner
                    </button>

                    <button id="notatnikBannerRestore" type="button"
                      class="notatnikProfileSmallButton">
                      Przywróć zapisane
                    </button>
                  </div>
                </div>

                <div class="notatnikProfileSection">
                  <h3>Dane profilu</h3>

                  <label for="notatnikDisplayName">Nazwa wyświetlana</label>
                  <input id="notatnikDisplayName"
                    maxlength="30"
                    placeholder="Twoja nazwa">

                  <label for="notatnikProfileBioInput">Opis profilu</label>
                  <textarea id="notatnikProfileBioInput"
                    maxlength="250"
                    placeholder="Napisz coś o sobie..."></textarea>
                </div>

                <div id="notatnikProfilePreviewHint">
                  Przeciągnij zdjęcie lub baner w podglądzie, aby ustawić jego kadr.
                  Zmiany zapiszą się po kliknięciu przycisku.
                </div>

                <div id="notatnikProfileStatus" role="status" aria-live="polite"></div>

                <button id="notatnikProfileSave" type="button">
                  Zapisz profil
                </button>

                <button id="notatnikProfileBack" type="button"
                  class="notatnikProfileBack">
                  Cofnij zmiany
                </button>
              </div>
            </section>

            <section class="medal-profile-panel" data-panel="account">
              <h2 class="medal-profile-heading">Konto</h2>
              <p class="medal-profile-subtitle">
                Zarządzaj swoim lokalnym kontem.
              </p>

              <div class="medal-profile-card">
                <h3>Nazwa użytkownika</h3>
                <p id="medalAccountUsername"></p>
              </div>

              <div class="medal-profile-card">
                <h3>Typ konta</h3>
                <p>
                  <span class="medal-account-badge">● KONTO LOKALNE</span>
                </p>
                <p style="margin-top:10px">
                  Konto zapisane w pamięci tej przeglądarki.
                  Nie synchronizuje się automatycznie z innymi urządzeniami.
                </p>
              </div>

              <div class="medal-profile-card">
                <h3>Sesja</h3>
                <p>Wyloguj się z aktualnego konta na tym urządzeniu.</p>
                <button id="notatnikAccountLogout" type="button">
                  Wyloguj się
                </button>
              </div>
            </section>
          </main>
        </div>
      </div>
    </section>
  `;

  document.body.appendChild(overlay);

  function readAccounts() {
    try {
      return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function writeAccounts(accounts) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }

  function accountKey(name) {
    return String(name || "").trim().toLowerCase();
  }

  function normalizeProfile(source = {}) {
    return {
      ...DEFAULT_PROFILE,
      ...(source || {}),
      avatar_position_x: clamp(Number(source.avatar_position_x ?? 50), 0, 100),
      avatar_position_y: clamp(Number(source.avatar_position_y ?? 50), 0, 100),
      banner_position_x: clamp(Number(source.banner_position_x ?? 50), 0, 100),
      banner_position_y: clamp(Number(source.banner_position_y ?? 50), 0, 100)
    };
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function setMessage(message, success = false) {
    const el = $("notatnikAccountMessage");
    el.textContent = message || "";
    el.style.color = success
      ? "var(--accent, #5965e9)"
      : "#ff8585";
  }

  function setProfileStatus(message, kind = "") {
    const el = $("notatnikProfileStatus");
    el.textContent = message || "";
    el.dataset.error = kind === "error" ? "true" : "false";
    el.dataset.success = kind === "success" ? "true" : "false";
  }

  function switchProfileTab(name) {
    document.querySelectorAll(".medal-profile-tab").forEach(button => {
      button.classList.toggle("active", button.dataset.tab === name);
    });

    document.querySelectorAll(".medal-profile-panel").forEach(panel => {
      panel.classList.toggle("active", panel.dataset.panel === name);
    });

    if (name === "account") {
      $("medalAccountUsername").textContent = "@" + (currentUsername || "");
    }

    if (name === "custom") {
      $("notatnikDisplayName").value = profile.display_name || "";
      $("notatnikProfileBioInput").value = profile.bio || "";
      renderProfile();
    }
  }

  function showAuthView() {
    $("notatnikAuthView").style.display = "block";
    $("notatnikProfileView").style.display = "none";
  }

  function showProfileView() {
    $("notatnikAuthView").style.display = "none";
    $("notatnikProfileView").style.display = "block";

    $("notatnikProfileEdit").style.display = "block";

    $("notatnikDisplayName").value = profile.display_name || "";
    $("notatnikProfileBioInput").value = profile.bio || "";

    setProfileStatus("");
    switchProfileTab("profile");
    renderProfile();
  }

  function openModal() {
    overlay.classList.add("visible");

    if (currentUsername) {
      showProfileView();
    } else {
      showAuthView();
      updateMode();
      setMessage("");
    }
  }

  function closeModal() {
    overlay.classList.remove("visible");
    stopDragging();
  }

  function updateMode() {
    const register = currentMode === "register";

    $("notatnikAccountTitle").textContent =
      register ? "Utwórz konto" : "Logowanie";

    $("notatnikAccountDescription").textContent = register
      ? "Utwórz lokalne konto na tym urządzeniu."
      : "Zaloguj się do swojego lokalnego Notatnika.";

    $("notatnikAccountSubmit").textContent =
      register ? "Utwórz konto" : "Zaloguj się";

    $("notatnikAccountSwitch").textContent = register
      ? "Masz już konto? Zaloguj się"
      : "Nie masz konta? Zarejestruj się";

    $("notatnikAccountPassword").autocomplete =
      register ? "new-password" : "current-password";

    setMessage("");
  }

  async function passwordHash(password, saltHex) {
    const enc = new TextEncoder();

    const salt = saltHex
      ? Uint8Array.from(
          saltHex.match(/.{1,2}/g).map(x => parseInt(x, 16))
        )
      : crypto.getRandomValues(new Uint8Array(16));

    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );

    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt,
        iterations: 150000,
        hash: "SHA-256"
      },
      key,
      256
    );

    const hash = Array.from(
      new Uint8Array(bits),
      b => b.toString(16).padStart(2, "0")
    ).join("");

    const saltOut = Array.from(
      salt,
      b => b.toString(16).padStart(2, "0")
    ).join("");

    return { hash, salt: saltOut };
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

    if (!window.crypto?.subtle) {
      setMessage("Ta przeglądarka nie obsługuje bezpiecznego zapisu hasła.");
      return;
    }

    const button = $("notatnikAccountSubmit");
    button.disabled = true;
    button.textContent = "Proszę czekać…";
    setMessage("");

    try {
      const accounts = readAccounts();
      const key = accountKey(username);

      if (currentMode === "register") {
        if (accounts[key]) {
          throw new Error("Ta nazwa użytkownika jest już zajęta.");
        }

        const credentials = await passwordHash(password);

        accounts[key] = {
          username,
          passwordHash: credentials.hash,
          salt: credentials.salt,
          profile: {
            ...DEFAULT_PROFILE,
            display_name: username
          },
          createdAt: new Date().toISOString()
        };

        writeAccounts(accounts);

        setMessage("Konto zostało utworzone. Możesz się zalogować.", true);

        currentMode = "login";
        updateMode();

        $("notatnikAccountUsername").value = username;
        $("notatnikAccountPassword").value = "";

      } else {
        const account = accounts[key];

        if (!account) {
          throw new Error("Nie znaleziono takiego konta na tym urządzeniu.");
        }

        const credentials = await passwordHash(password, account.salt);

        if (credentials.hash !== account.passwordHash) {
          throw new Error("Nieprawidłowa nazwa użytkownika lub hasło.");
        }

        currentUsername = account.username;

        localStorage.setItem(CURRENT_KEY, currentUsername);

        profile = normalizeProfile({
          display_name: "",
          bio: "",
          avatar_data: "",
          banner_data: "",
          ...(account.profile || {})
        });

        savedProfile = { ...profile };

        updateAccountButton();
        setMessage("Zalogowano pomyślnie.", true);

        setTimeout(() => {
          showProfileView();
        }, 250);
      }

    } catch (error) {
      setMessage(error.message || "Wystąpił błąd.");
    } finally {
      button.disabled = false;
      button.textContent =
        currentMode === "register" ? "Utwórz konto" : "Zaloguj się";
    }
  }

  function renderProfile() {
    const displayName = $("notatnikDisplayName")
      ? (
          $("notatnikDisplayName").value.trim() ||
          profile.display_name ||
          currentUsername ||
          "Użytkownik"
        )
      : (
          profile.display_name ||
          currentUsername ||
          "Użytkownik"
        );

    const bio = $("notatnikProfileBioInput")
      ? $("notatnikProfileBioInput").value
      : profile.bio;

    $("notatnikProfileName").textContent = displayName;

    $("notatnikProfileUsername").textContent =
      "@" + (currentUsername || "użytkownik");

    $("notatnikProfileBio").textContent =
      bio || "Ten użytkownik nie dodał jeszcze opisu.";

    const avatar = $("notatnikProfileAvatar");
    avatar.src = profile.avatar_data || DEFAULT_AVATAR;
    avatar.style.objectPosition =
      `${profile.avatar_position_x}% ${profile.avatar_position_y}%`;

    const banner = $("notatnikProfileBanner");

    banner.style.backgroundImage = profile.banner_data
      ? `url("${profile.banner_data}")`
      : "linear-gradient(120deg,var(--panel),var(--accent),var(--bg))";

    banner.style.backgroundPosition =
      `${profile.banner_position_x}% ${profile.banner_position_y}%`;

    avatar.title = profile.avatar_data
      ? "Przeciągnij, aby przesunąć zdjęcie"
      : "Dodaj zdjęcie profilowe w Personalizacji";

    banner.title = profile.banner_data
      ? "Przeciągnij, aby przesunąć baner"
      : "Dodaj baner w Personalizacji";
  }

  function saveAccountProfile() {
    const accounts = readAccounts();
    const account = accounts[accountKey(currentUsername)];

    if (!account) {
      throw new Error("Nie znaleziono lokalnego konta.");
    }

    account.profile = { ...profile };

    writeAccounts(accounts);
    savedProfile = { ...profile };
  }

  async function fileToDataUrl(file) {
    if (!file || !file.type.startsWith("image/")) {
      throw new Error("Wybierz plik graficzny.");
    }

    if (file.size > 2 * 1024 * 1024) {
      throw new Error("Obraz może mieć maksymalnie 2 MB.");
    }

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif"
    ];

    if (!allowed.includes(file.type)) {
      throw new Error("Dozwolone formaty: JPG, PNG, WEBP i GIF.");
    }

    return await new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(reader.result);
      reader.onerror = () =>
        reject(new Error("Nie udało się odczytać obrazu."));

      reader.readAsDataURL(file);
    });
  }

  async function uploadProfileImage(file, kind) {
    const data = await fileToDataUrl(file);

    if (kind === "avatar") {
      profile.avatar_data = data;
      profile.avatar_position_x = 50;
      profile.avatar_position_y = 50;
    } else {
      profile.banner_data = data;
      profile.banner_position_x = 50;
      profile.banner_position_y = 50;
    }

    renderProfile();
  }

  function removeProfileImage(kind) {
    if (kind === "avatar") {
      profile.avatar_data = "";
      profile.avatar_position_x = 50;
      profile.avatar_position_y = 50;
    } else {
      profile.banner_data = "";
      profile.banner_position_x = 50;
      profile.banner_position_y = 50;
    }

    renderProfile();

    setProfileStatus(
      "Obraz usunięty z podglądu. Zapisz profil, aby zatwierdzić."
    );
  }

  function restoreProfileImage(kind) {
    if (kind === "avatar") {
      profile.avatar_data = savedProfile.avatar_data || "";
      profile.avatar_position_x = savedProfile.avatar_position_x ?? 50;
      profile.avatar_position_y = savedProfile.avatar_position_y ?? 50;
    } else {
      profile.banner_data = savedProfile.banner_data || "";
      profile.banner_position_x = savedProfile.banner_position_x ?? 50;
      profile.banner_position_y = savedProfile.banner_position_y ?? 50;
    }

    renderProfile();
    setProfileStatus("Przywrócono zapisany obraz.");
  }

  // Ustalanie, ile obrazu wystaje poza obszar podglądu.
  function getImageOverflow(element, kind) {
    const rect = element.getBoundingClientRect();

    if (kind === "avatar") {
      const image = element;

      if (!image.complete || !image.naturalWidth || !image.naturalHeight) {
        return { x: 0, y: 0 };
      }

      const scale = Math.max(
        rect.width / image.naturalWidth,
        rect.height / image.naturalHeight
      );

      return {
        x: Math.max(0, image.naturalWidth * scale - rect.width),
        y: Math.max(0, image.naturalHeight * scale - rect.height)
      };
    }

    if (!profile.banner_data) {
      return { x: 0, y: 0 };
    }

    const image = new Image();

    image.src = profile.banner_data;

    if (!image.complete || !image.naturalWidth || !image.naturalHeight) {
      return { x: rect.width * 0.5, y: rect.height * 0.5 };
    }

    const scale = Math.max(
      rect.width / image.naturalWidth,
      rect.height / image.naturalHeight
    );

    return {
      x: Math.max(0, image.naturalWidth * scale - rect.width),
      y: Math.max(0, image.naturalHeight * scale - rect.height)
    };
  }

  function getPositionKeys(kind) {
    if (kind === "avatar") {
      return {
        x: "avatar_position_x",
        y: "avatar_position_y"
      };
    }

    return {
      x: "banner_position_x",
      y: "banner_position_y"
    };
  }

  function startDragging(event, kind) {
    if (event.button !== undefined && event.button !== 0) return;

    if (kind === "avatar" && !profile.avatar_data) return;
    if (kind === "banner" && !profile.banner_data) return;

    event.preventDefault();
    event.stopPropagation();

    const element = event.currentTarget;
    const overflow = getImageOverflow(element, kind);

    if (overflow.x < 1 && overflow.y < 1) {
      setProfileStatus("To zdjęcie nie wymaga przesuwania kadru.");
      return;
    }

    const keys = getPositionKeys(kind);

    activeDrag = {
      element,
      kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPositionX: profile[keys.x],
      startPositionY: profile[keys.y],
      overflow,
      moved: false
    };

    element.setPointerCapture?.(event.pointerId);
    element.style.cursor = "grabbing";
  }

  function moveDragging(event) {
    if (!activeDrag) return;
    if (event.pointerId !== activeDrag.pointerId) return;

    const drag = activeDrag;
    const keys = getPositionKeys(drag.kind);

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;

    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
      drag.moved = true;
    }

    // Przesunięcie kursora w prawo przesuwa obraz w prawo.
    const percentX = drag.overflow.x > 0
      ? (deltaX / drag.overflow.x) * 100
      : 0;

    const percentY = drag.overflow.y > 0
      ? (deltaY / drag.overflow.y) * 100
      : 0;

    profile[keys.x] = clamp(
      drag.startPositionX - percentX,
      0,
      100
    );

    profile[keys.y] = clamp(
      drag.startPositionY - percentY,
      0,
      100
    );

    renderProfile();
  }

  function stopDragging() {
    if (!activeDrag) return;

    const drag = activeDrag;

    try {
      if (drag.element.hasPointerCapture?.(drag.pointerId)) {
        drag.element.releasePointerCapture(drag.pointerId);
      }
    } catch {
      // Przeglądarka mogła już zwolnić przechwycenie.
    }

    drag.element.style.cursor = "grab";

    if (drag.moved) {
      setProfileStatus(
        "Kadr zmieniony. Kliknij „Zapisz profil”, aby zachować ustawienie."
      );
    }

    activeDrag = null;
  }

  function saveProfile() {
    const button = $("notatnikProfileSave");

    button.disabled = true;
    button.textContent = "Zapisywanie...";

    try {
      const displayName = $("notatnikDisplayName").value.trim();
      const bio = $("notatnikProfileBioInput").value.trim();

      if (displayName.length > 30) {
        throw new Error("Nazwa może mieć maksymalnie 30 znaków.");
      }

      if (bio.length > 250) {
        throw new Error("Opis może mieć maksymalnie 250 znaków.");
      }

      profile.display_name = displayName;
      profile.bio = bio;

      saveAccountProfile();
      renderProfile();

      setProfileStatus(
        "Profil został zapisany na tym urządzeniu.",
        "success"
      );

      switchProfileTab("profile");

    } catch (error) {
      setProfileStatus("Błąd: " + error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Zapisz profil";
    }
  }

  function cancelProfileChanges() {
    profile = normalizeProfile(savedProfile);

    $("notatnikDisplayName").value =
      savedProfile.display_name || "";

    $("notatnikProfileBioInput").value =
      savedProfile.bio || "";

    renderProfile();

    setProfileStatus("Niezapisane zmiany zostały cofnięte.");

    switchProfileTab("profile");
  }

  function logout() {
    currentUsername = null;

    localStorage.removeItem(CURRENT_KEY);

    profile = { ...DEFAULT_PROFILE };
    savedProfile = { ...profile };

    updateAccountButton();
    closeModal();
  }

  function updateAccountButton() {
    const button = $("notatnikAccountButton");

    if (button) {
      button.textContent = currentUsername
        ? "Mój profil"
        : "Konto";
    }
  }

  function createAccountButton() {
    if ($("notatnikAccountButton")) return;

    const button = document.createElement("button");

    button.id = "notatnikAccountButton";
    button.type = "button";
    button.textContent = "Konto";

    button.addEventListener("click", openModal);

    const topbar =
      $("notatnikAccountArea") ||
      document.querySelector(".topbar") ||
      document.querySelector("header");

    (topbar || document.body).appendChild(button);
  }

  // ZDARZENIA

  $("notatnikAccountForm").addEventListener(
    "submit",
    handleSubmit
  );

  $("notatnikAccountSwitch").addEventListener("click", () => {
    currentMode =
      currentMode === "login" ? "register" : "login";

    updateMode();
  });

  $("notatnikAccountClose").addEventListener(
    "click",
    closeModal
  );

  $("notatnikAccountLogout").addEventListener(
    "click",
    logout
  );

  $("notatnikProfileEditButton").addEventListener("click", () => {
    $("notatnikDisplayName").value =
      profile.display_name || "";

    $("notatnikProfileBioInput").value =
      profile.bio || "";

    $("notatnikProfileEdit").style.display = "block";

    setProfileStatus("");

    switchProfileTab("custom");
  });

  document.querySelectorAll(".medal-profile-tab").forEach(button => {
    button.addEventListener("click", () => {
      switchProfileTab(button.dataset.tab);
    });
  });

  $("notatnikProfileBack").addEventListener(
    "click",
    cancelProfileChanges
  );

  $("notatnikProfileSave").addEventListener(
    "click",
    saveProfile
  );

  $("notatnikDisplayName").addEventListener(
    "input",
    renderProfile
  );

  $("notatnikProfileBioInput").addEventListener(
    "input",
    renderProfile
  );

  $("notatnikAvatarRemove").addEventListener(
    "click",
    () => removeProfileImage("avatar")
  );

  $("notatnikBannerRemove").addEventListener(
    "click",
    () => removeProfileImage("banner")
  );

  $("notatnikAvatarRestore").addEventListener(
    "click",
    () => restoreProfileImage("avatar")
  );

  $("notatnikBannerRestore").addEventListener(
    "click",
    () => restoreProfileImage("banner")
  );

  $("notatnikAvatarFile").addEventListener("change", async event => {
    try {
      await uploadProfileImage(
        event.target.files?.[0],
        "avatar"
      );

      setProfileStatus(
        "Zdjęcie dodane. Możesz przeciągnąć je w podglądzie i zapisać profil.",
        "success"
      );
    } catch (error) {
      setProfileStatus(
        "Błąd zdjęcia: " + error.message,
        "error"
      );
    }

    event.target.value = "";
  });

  $("notatnikBannerFile").addEventListener("change", async event => {
    try {
      await uploadProfileImage(
        event.target.files?.[0],
        "banner"
      );

      setProfileStatus(
        "Baner dodany. Możesz przeciągnąć go w podglądzie i zapisać profil.",
        "success"
      );
    } catch (error) {
      setProfileStatus(
        "Błąd baneru: " + error.message,
        "error"
      );
    }

    event.target.value = "";
  });

  // Przeciąganie zdjęcia profilowego i baneru.
  $("notatnikProfileAvatar").addEventListener(
    "pointerdown",
    event => startDragging(event, "avatar")
  );

  $("notatnikProfileBanner").addEventListener(
    "pointerdown",
    event => {
      if (event.target === $("notatnikProfileAvatar")) return;
      startDragging(event, "banner");
    }
  );

  document.addEventListener("pointermove", moveDragging);
  document.addEventListener("pointerup", stopDragging);
  document.addEventListener("pointercancel", stopDragging);

  overlay.addEventListener("click", event => {
    if (event.target === overlay) {
      closeModal();
    }
  });

  document.addEventListener("keydown", event => {
    if (
      event.key === "Escape" &&
      overlay.classList.contains("visible")
    ) {
      closeModal();
    }
  });

  // START

  createAccountButton();

  const remembered = localStorage.getItem(CURRENT_KEY);

  if (remembered) {
    const account = readAccounts()[accountKey(remembered)];

    if (account) {
      currentUsername = account.username;
      profile = normalizeProfile(account.profile || {});
      savedProfile = { ...profile };
    } else {
      localStorage.removeItem(CURRENT_KEY);
    }
  }

  updateAccountButton();

})();