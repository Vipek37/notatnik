```javascript
(() => {
  "use strict";

  const SUPABASE_URL = "https://aeequxecqwchrsuazolu.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oRuFkrgZTH9p1SC2wJT-Qw_a4Cd6G_";

  if (!window.supabase?.createClient) {
    console.error("Brak biblioteki Supabase. Sprawdź index.html.");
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

  const style = document.createElement("style");

  style.textContent = `
    #notatnikAccountButton {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 10px !important;
      min-height: 43px !important;
      padding: 0 17px !important;
      border: 1px solid rgba(164,155,255,.55) !important;
      border-radius: 13px !important;
      background: linear-gradient(135deg,#5965e9 0%,#7957e8 55%,#985fe9 100%) !important;
      color: #fff !important;
      font: inherit !important;
      font-size: 13px !important;
      font-weight: 750 !important;
      letter-spacing: .2px !important;
      cursor: pointer !important;
      box-shadow: 0 5px 18px rgba(100,83,225,.28), inset 0 1px 0 rgba(255,255,255,.2) !important;
      transition: transform .22s ease, box-shadow .22s ease, filter .22s ease !important;
    }

    #notatnikAccountButton::before {
      content: "♙";
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 23px;
      height: 23px;
      border-radius: 8px;
      background: rgba(255,255,255,.17);
      font-size: 17px;
    }

    #notatnikAccountButton:hover {
      transform: translateY(-2px) !important;
      filter: brightness(1.12) !important;
      box-shadow: 0 9px 26px rgba(100,83,225,.43), inset 0 1px 0 rgba(255,255,255,.25) !important;
    }

    #notatnikAccountButton:active {
      transform: scale(.96) !important;
    }

    #notatnikAccountButton:focus-visible {
      outline: 2px solid #a9afff !important;
      outline-offset: 3px !important;
    }

    #notatnikAccountOverlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(0,0,0,.72);
      backdrop-filter: blur(8px);
    }

    #notatnikAccountOverlay.visible {
      display: flex;
    }

    #notatnikAccountModal {
      width: min(420px, 100%);
      padding: 25px;
      border: 1px solid #343747;
      border-radius: 18px;
      background: #171923;
      color: #f1f2f8;
      box-shadow: 0 25px 80px rgba(0,0,0,.45);
      font-family: inherit;
    }

    #notatnikAccountModal h2 {
      margin: 0 0 8px;
      font-size: 23px;
    }

    #notatnikAccountDescription {
      color: #9da2b5;
      margin: 0 0 22px;
      font-size: 14px;
    }

    #notatnikAccountModal label {
      display: block;
      margin: 14px 0 7px;
      color: #c9ccda;
      font-size: 13px;
    }

    #notatnikAccountModal input {
      box-sizing: border-box;
      width: 100%;
      padding: 12px 13px;
      border: 1px solid #343747;
      border-radius: 9px;
      outline: none;
      background: #101116;
      color: white;
      font: inherit;
    }

    #notatnikAccountModal input:focus {
      border-color: #5965e9;
      box-shadow: 0 0 0 3px rgba(89,101,233,.15);
    }

    #notatnikAccountMessage {
      min-height: 20px;
      margin: 14px 0;
      color: #ff8585;
      font-size: 13px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    #notatnikAccountSubmit {
      width: 100%;
      padding: 12px;
      border: 0;
      border-radius: 9px;
      background: #5965e9;
      color: white;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }

    #notatnikAccountSubmit:hover {
      background: #6975f5;
    }

    #notatnikAccountSubmit:disabled {
      opacity: .6;
      cursor: wait;
    }

    #notatnikAccountSwitch,
    #notatnikAccountLogout,
    #notatnikAccountClose {
      border: 0;
      background: transparent;
      color: #aab1ff;
      font: inherit;
      cursor: pointer;
    }

    #notatnikAccountSwitch {
      display: block;
      margin: 16px auto 0;
    }

    #notatnikAccountClose {
      float: right;
      color: #a0a4b5;
      font-size: 22px;
    }

    #notatnikAccountLogout {
      display: none;
      margin-top: 15px;
      color: #ff9292;
    }
  `;

  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.id = "notatnikAccountOverlay";

  overlay.innerHTML = `
    <section id="notatnikAccountModal">
      <button id="notatnikAccountClose" type="button" aria-label="Zamknij">×</button>
      <h2 id="notatnikAccountTitle">Logowanie</h2>
      <p id="notatnikAccountDescription">Zaloguj się do swojego Notatnika.</p>

      <form id="notatnikAccountForm">
        <label for="notatnikAccountUsername">Nazwa użytkownika</label>
        <input id="notatnikAccountUsername" type="text" minlength="3" maxlength="20" autocomplete="username" required>

        <label for="notatnikAccountPassword">Hasło</label>
        <input id="notatnikAccountPassword" type="password" minlength="8" maxlength="128" autocomplete="current-password" required>

        <div id="notatnikAccountMessage" role="status"></div>
        <button id="notatnikAccountSubmit" type="submit">Zaloguj się</button>
      </form>

      <button id="notatnikAccountSwitch" type="button">Nie masz konta? Zarejestruj się</button>
      <button id="notatnikAccountLogout" type="button">Wyloguj się</button>
    </section>
  `;

  document.body.appendChild(overlay);

  const $ = id => document.getElementById(id);

  function setMessage(message, success = false) {
    const element = $("notatnikAccountMessage");
    element.textContent = message || "";
    element.style.color = success ? "#8de0a5" : "#ff8585";
  }

  function openModal() {
    overlay.classList.add("visible");
    setMessage("");

    if (currentSession) {
      $("notatnikAccountTitle").textContent = "Twoje konto";
      $("notatnikAccountDescription").textContent =
        `Zalogowano jako ${currentUsername || "użytkownik"}.`;

      $("notatnikAccountForm").style.display = "none";
      $("notatnikAccountSwitch").style.display = "none";
      $("notatnikAccountLogout").style.display = "block";
    } else {
      updateMode();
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

    $("notatnikAccountForm").style.display = "block";
    $("notatnikAccountSwitch").style.display = "block";
    $("notatnikAccountLogout").style.display = "none";
  }

  async function readFunctionError(error) {
    let message = error?.message || "Nie udało się połączyć z serwerem.";

    try {
      const context = error?.context;

      if (context) {
        let response = context;

        if (typeof context.clone === "function") {
          response = context.clone();
        }

        if (typeof response.json === "function") {
          const body = await response.json();
          if (body?.error) message = body.error;
          else if (body?.message) message = body.message;
        } else if (typeof response.text === "function") {
          const text = await response.text();

          if (text) {
            try {
              const body = JSON.parse(text);
              message = body.error || body.message || text;
            } catch {
              message = text;
            }
          }
        }
      }
    } catch (parseError) {
      console.warn("Nie udało się odczytać błędu funkcji:", parseError);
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
    if (!data.success) throw new Error(data.error || "Operacja nie powiodła się.");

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

      if (!result.session?.access_token || !result.session?.refresh_token) {
        throw new Error("Serwer nie zwrócił prawidłowej sesji.");
      }

      const { data, error } = await accountClient.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token
      });

      if (error) throw error;

      currentSession = data.session;
      currentUsername = result.username || username;

      setMessage(
        action === "register"
          ? "Konto zostało utworzone."
          : "Zalogowano pomyślnie.",
        true
      );

      updateAccountButton();
      setTimeout(closeModal, 500);
    } catch (error) {
      console.error("Błąd konta:", error);
      setMessage(error.message || "Wystąpił nieznany błąd.");
    } finally {
      button.disabled = false;
      button.textContent =
        currentMode === "register" ? "Utwórz konto" : "Zaloguj się";
    }
  }

  async function logout() {
    const { error } = await accountClient.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    currentSession = null;
    currentUsername = null;
    updateAccountButton();
    closeModal();
  }

  function updateAccountButton() {
    const button = $("notatnikAccountButton");
    if (!button) return;

    button.textContent = currentSession
      ? `Konto: ${currentUsername || "zalogowano"}`
      : "Konto";
  }

  function createAccountButton() {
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

  $("notatnikAccountForm").addEventListener("submit", handleSubmit);

  $("notatnikAccountSwitch").addEventListener("click", () => {
    currentMode = currentMode === "login" ? "register" : "login";
    setMessage("");
    updateMode();
  });

  $("notatnikAccountClose").addEventListener("click", closeModal);
  $("notatnikAccountLogout").addEventListener("click", logout);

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

    updateAccountButton();
  });
})();
```
