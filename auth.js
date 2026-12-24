
/* =========================================
   NOTATNIK — SYSTEM KONT
   Rejestracja i logowanie nazwą użytkownika
   Supabase Auth + Edge Function
   NOWA WERSJA
========================================= */

(() => {
  "use strict";

  // =========================================
  // KONFIGURACJA
  // =========================================

  const SUPABASE_URL =
    "https://aeequxecqwchrsuazolu.supabase.co";

  const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_oRuFkrgZTH9p1SC2wJT-Qw_a4Cd6G_";

  const FUNCTION_NAME = "account-manager";

  // =========================================
  // KLIENT SUPABASE
  // =========================================

  if (!window.supabase) {
    throw new Error("Nie załadowano biblioteki Supabase.");
  }

  if (window.accountClient) {
    console.warn("System kont jest już uruchomiony.");
    return;
  }

  const accountClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  window.accountClient = accountClient;

  let currentAccount = null;
  let accountIsBusy = false;

  const $ = id => document.getElementById(id);

  // =========================================
  // WALIDACJA
  // =========================================

  function validUsername(username) {
    return /^[a-zA-Z0-9_]{3,20}$/.test(username);
  }

  function getUsername() {
    return $("accountUsername").value.trim();
  }

  function getPassword() {
    return $("accountPassword").value;
  }

  // =========================================
  // KOMUNIKATY
  // =========================================

  function showMessage(message, type = "") {
    const element = $("accountMessage");

    if (!element) return;

    element.textContent = message;
    element.className = "account-message " + type;
  }

  function setBusy(busy) {
    accountIsBusy = busy;

    const register = $("accountRegister");
    const login = $("accountLogin");
    const logout = $("accountLogout");

    if (register) {
      register.disabled = busy;
      register.textContent = busy
        ? "CHWILKA..."
        : "UTWÓRZ KONTO";
    }

    if (login) {
      login.disabled = busy;
      login.textContent = busy
        ? "CHWILKA..."
        : "ZALOGUJ SIĘ";
    }

    if (logout) {
      logout.disabled = busy;
    }
  }

  // =========================================
  // OKNO KONTA
  // =========================================

  function openAccountModal() {
    $("accountModal").classList.remove("account-hidden");
  }

  function closeAccountModal() {
    $("accountModal").classList.add("account-hidden");
  }

  // =========================================
  // WYGLĄD
  // =========================================

  const styles = document.createElement("style");

  styles.textContent = `
    #accountButton {
      border: 1px solid var(--border);
      background: var(--active);
      color: var(--text);
      padding: 9px 14px;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
    }

    #accountButton:hover {
      border-color: var(--accent);
    }

    #accountModal {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20px;
      background: rgba(0,0,0,.72);
      backdrop-filter: blur(7px);
    }

    #accountModal.account-hidden {
      display: none;
    }

    .account-box {
      width: 100%;
      max-width: 420px;
      padding: 28px;
      border: 1px solid var(--border);
      border-radius: 18px;
      background: var(--sidebar);
      color: var(--text);
      box-shadow: 0 25px 80px rgba(0,0,0,.4);
    }

    .account-heading {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 22px;
    }

    .account-heading h2 {
      margin: 0;
      font-size: 23px;
    }

    .account-close {
      border: 0;
      background: transparent;
      color: var(--muted);
      font-size: 22px;
      cursor: pointer;
    }

    .account-subtitle {
      color: var(--muted);
      font-size: 13px;
      margin: 8px 0 22px;
    }

    .account-field {
      display: block;
      margin-bottom: 15px;
    }

    .account-field span {
      display: block;
      margin-bottom: 7px;
      font-size: 12px;
      color: var(--muted);
    }

    .account-field input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      outline: none;
      background: var(--panel);
      color: var(--text);
    }

    .account-field input:focus {
      border-color: var(--accent);
    }

    .account-primary,
    .account-secondary,
    .account-logout {
      width: 100%;
      padding: 12px;
      border: 0;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 700;
    }

    .account-primary {
      background: var(--accent);
      color: white;
      margin-top: 5px;
    }

    .account-primary:hover {
      background: var(--accent-hover);
    }

    .account-secondary {
      margin-top: 10px;
      background: var(--active);
      color: var(--text);
    }

    .account-logout {
      margin-top: 12px;
      background: rgba(228,107,117,.15);
      color: #e46b75;
    }

    .account-message {
      min-height: 20px;
      margin-top: 14px;
      font-size: 12px;
      line-height: 1.5;
      color: var(--muted);
      overflow-wrap: anywhere;
    }

    .account-message.error {
      color: #ff8585;
    }

    .account-message.success {
      color: #80d6ad;
    }

    .account-user {
      padding: 14px;
      margin-bottom: 16px;
      border-radius: 10px;
      background: var(--active);
    }

    .account-user strong {
      display: block;
      font-size: 18px;
    }

    .account-user small {
      color: var(--muted);
    }
  `;

  document.head.appendChild(styles);

  // =========================================
  // INTERFEJS
  // =========================================

  const topbar = document.querySelector(".topbar");

  if (!topbar) {
    throw new Error("Nie znaleziono elementu .topbar.");
  }

  const accountButton = document.createElement("button");

  accountButton.id = "accountButton";
  accountButton.type = "button";
  accountButton.textContent = "👤 Konto";

  topbar.appendChild(accountButton);

  const accountModal = document.createElement("div");

  accountModal.id = "accountModal";
  accountModal.className = "account-hidden";

  accountModal.innerHTML = `
    <div class="account-box">

      <div class="account-heading">
        <h2>👤 Twoje konto</h2>

        <button
          class="account-close"
          id="accountClose"
          type="button"
        >✕</button>
      </div>

      <div id="accountForm">

        <p class="account-subtitle">
          Zaloguj się lub utwórz konto Notatnika.
        </p>

        <label class="account-field">
          <span>Nazwa użytkownika</span>

          <input
            id="accountUsername"
            type="text"
            maxlength="20"
            placeholder="Twoja nazwa"
            autocomplete="username"
          >
        </label>

        <label class="account-field">
          <span>Hasło</span>

          <input
            id="accountPassword"
            type="password"
            placeholder="Minimum 8 znaków"
            autocomplete="current-password"
          >
        </label>

        <button
          class="account-primary"
          id="accountRegister"
          type="button"
        >
          UTWÓRZ KONTO
        </button>

        <button
          class="account-secondary"
          id="accountLogin"
          type="button"
        >
          ZALOGUJ SIĘ
        </button>

        <div
          class="account-message"
          id="accountMessage"
          aria-live="polite"
        ></div>

      </div>

      <div id="accountLogged" hidden>

        <div class="account-user">
          <strong id="accountLoggedName"></strong>
          <small>Zalogowano do Notatnika</small>
        </div>

        <p class="account-subtitle">
          Twoje konto jest aktywne.
        </p>

        <button
          class="account-logout"
          id="accountLogout"
          type="button"
        >
          WYLOGUJ SIĘ
        </button>

      </div>

    </div>
  `;

  document.body.appendChild(accountModal);

  // =========================================
  // OBSŁUGA OKNA
  // =========================================

  accountButton.addEventListener(
    "click",
    openAccountModal
  );

  $("accountClose").addEventListener(
    "click",
    closeAccountModal
  );

  accountModal.addEventListener("click", event => {
    if (event.target === accountModal) {
      closeAccountModal();
    }
  });

  document.addEventListener("keydown", event => {
    if (
      event.key === "Escape" &&
      !accountModal.classList.contains("account-hidden")
    ) {
      closeAccountModal();
    }
  });

  // =========================================
  // KOMUNIKACJA Z EDGE FUNCTION
  // =========================================

  async function callAccountFunction(body) {
    const { data, error } =
      await accountClient.functions.invoke(
        FUNCTION_NAME,
        { body }
      );

    if (error) {
      let message = error.message;

      try {
        if (error.context instanceof Response) {
          const details = await error.context.clone().json();
          message = details.error || message;
        }
      } catch (_) {
        // Pozostawiamy oryginalny komunikat.
      }

      throw new Error(
        message || "Błąd połączenia z serwerem."
      );
    }

    if (!data || !data.success) {
      throw new Error(
        data?.error || "Operacja nie powiodła się."
      );
    }

    return data;
  }

  // =========================================
  // ZAPISANIE SESJI Z EDGE FUNCTION
  // =========================================

  async function applyReturnedSession(result) {
    if (
      !result.session ||
      !result.session.access_token ||
      !result.session.refresh_token
    ) {
      throw new Error(
        "Serwer nie zwrócił sesji logowania. Wymagana jest aktualizacja funkcji account-manager."
      );
    }

    const { data, error } =
      await accountClient.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token
      });

    if (error) {
      throw error;
    }

    if (!data.user) {
      throw new Error(
        "Nie udało się odczytać danych konta."
      );
    }

    currentAccount = data.user;

    updateAccountInterface();

    return data.user;
  }

  // =========================================
  // AKTUALIZACJA INTERFEJSU
  // =========================================

  function updateAccountInterface() {
    const form = $("accountForm");
    const logged = $("accountLogged");

    if (currentAccount) {
      form.hidden = true;
      logged.hidden = false;

      const username =
        currentAccount.user_metadata?.username ||
        "Użytkownik";

      $("accountLoggedName").textContent = username;
      accountButton.textContent = "👤 " + username;
    } else {
      form.hidden = false;
      logged.hidden = true;
      accountButton.textContent = "👤 Konto";
    }
  }

  // =========================================
  // REJESTRACJA
  // =========================================

  async function registerAccount() {
    if (accountIsBusy) return;

    const username = getUsername();
    const password = getPassword();

    if (!validUsername(username)) {
      showMessage(
        "Nazwa musi mieć 3–20 znaków: litery, cyfry lub _.",
        "error"
      );
      return;
    }

    if (password.length < 8 || password.length > 128) {
      showMessage(
        "Hasło musi mieć od 8 do 128 znaków.",
        "error"
      );
      return;
    }

    setBusy(true);
    showMessage("Tworzenie konta...");

    try {
      const result = await callAccountFunction({
        action: "register",
        username,
        password
      });

      await applyReturnedSession(result);

      $("accountPassword").value = "";

      showMessage(
        "Konto utworzone! Zalogowano.",
        "success"
      );

    } catch (error) {
      console.error("Rejestracja konta:", error);

      showMessage(
        error.message || "Nie udało się utworzyć konta.",
        "error"
      );

    } finally {
      setBusy(false);
    }
  }

  // =========================================
  // LOGOWANIE
  // =========================================

  async function loginAccount() {
    if (accountIsBusy) return;

    const username = getUsername();
    const password = getPassword();

    if (!validUsername(username)) {
      showMessage(
        "Nieprawidłowa nazwa użytkownika.",
        "error"
      );
      return;
    }

    if (!password) {
      showMessage("Wpisz hasło.", "error");
      return;
    }

    setBusy(true);
    showMessage("Logowanie...");

    try {
      const result = await callAccountFunction({
        action: "login",
        username,
        password
      });

      await applyReturnedSession(result);

      $("accountPassword").value = "";

      showMessage(
        "Zalogowano pomyślnie!",
        "success"
      );

    } catch (error) {
      console.error("Logowanie konta:", error);

      showMessage(
        error.message || "Nieprawidłowa nazwa użytkownika lub hasło.",
        "error"
      );

    } finally {
      setBusy(false);
    }
  }

  // =========================================
  // WYLOGOWANIE
  // =========================================

  async function logoutAccount() {
    if (accountIsBusy) return;

    setBusy(true);

    try {
      const { error } =
        await accountClient.auth.signOut();

      if (error) {
        throw error;
      }

      currentAccount = null;
      updateAccountInterface();

      showMessage("Wylogowano.", "success");

    } catch (error) {
      console.error("Wylogowanie:", error);

      showMessage(
        error.message || "Nie udało się wylogować.",
        "error"
      );

    } finally {
      setBusy(false);
    }
  }

  // =========================================
  // PRZYCISKI
  // =========================================

  $("accountRegister").addEventListener(
    "click",
    registerAccount
  );

  $("accountLogin").addEventListener(
    "click",
    loginAccount
  );

  $("accountLogout").addEventListener(
    "click",
    logoutAccount
  );

  // =========================================
  // OBSŁUGA SESJI
  // =========================================

  accountClient.auth.onAuthStateChange(
    (event, session) => {
      if (event === "SIGNED_OUT") {
        currentAccount = null;
        updateAccountInterface();
      }

      if (
        (
          event === "SIGNED_IN" ||
          event === "INITIAL_SESSION" ||
          event === "TOKEN_REFRESHED"
        ) &&
        session?.user
      ) {
        currentAccount = session.user;
        updateAccountInterface();
      }
    }
  );

  // =========================================
  // URUCHOMIENIE
  // =========================================

  async function initAccount() {
    const { data, error } =
      await accountClient.auth.getSession();

    if (error) {
      console.error("Błąd odczytu sesji:", error);
      return;
    }

    if (data.session?.user) {
      currentAccount = data.session.user;
      updateAccountInterface();
    }
  }

  initAccount();

})();
