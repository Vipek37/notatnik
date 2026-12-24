
/* =========================================
   NOTATNIK — SYSTEM KONT
   Logowanie nazwą użytkownika i hasłem
   Supabase Auth + Edge Function
========================================= */

const SUPABASE_URL = "https://aeequxecqwchrsuazolu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oRuFkrgZTH9p1SC2wJT-Qw_a4Cd6G_";

if (!window.supabase) {
  throw new Error("Nie załadowano biblioteki Supabase.");
}

const accountClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

window.accountClient = accountClient;

let currentAccount = null;

const accountEl = id => document.getElementById(id);

function usernameToEmail(username) {
  return username.toLowerCase() + "@notatnik.local";
}

function accountMessage(message, type = "") {
  const element = accountEl("accountMessage");
  if (!element) return;

  element.textContent = message;
  element.className = "account-message " + type;
}

function accountBusy(busy) {
  accountEl("accountRegister").disabled = busy;
  accountEl("accountLogin").disabled = busy;

  accountEl("accountRegister").textContent =
    busy ? "CHWILKA..." : "UTWÓRZ KONTO";

  accountEl("accountLogin").textContent =
    busy ? "CHWILKA..." : "ZALOGUJ SIĘ";
}

function openAccountModal() {
  accountModal.classList.remove("account-hidden");
}

function closeAccountModal() {
  accountModal.classList.add("account-hidden");
}

/* STYLE */

const accountStyles = document.createElement("style");

accountStyles.textContent = `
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

document.head.appendChild(accountStyles);

/* INTERFEJS */

const accountButton = document.createElement("button");
accountButton.id = "accountButton";
accountButton.textContent = "👤 Konto";

const topbar = document.querySelector(".topbar");

if (!topbar) {
  throw new Error("Nie znaleziono elementu .topbar.");
}

topbar.appendChild(accountButton);

const accountModal = document.createElement("div");
accountModal.id = "accountModal";
accountModal.className = "account-hidden";

accountModal.innerHTML = `
  <div class="account-box">
    <div class="account-heading">
      <h2>👤 Twoje konto</h2>
      <button class="account-close" id="accountClose">✕</button>
    </div>

    <div id="accountForm">
      <p class="account-subtitle">
        Zaloguj się lub utwórz konto Notatnika.
      </p>

      <label class="account-field">
        <span>Nazwa użytkownika</span>
        <input id="accountUsername"
          type="text"
          maxlength="20"
          placeholder="Twoja nazwa"
          autocomplete="username">
      </label>

      <label class="account-field">
        <span>Hasło</span>
        <input id="accountPassword"
          type="password"
          placeholder="Minimum 8 znaków"
          autocomplete="current-password">
      </label>

      <button class="account-primary" id="accountRegister">
        UTWÓRZ KONTO
      </button>

      <button class="account-secondary" id="accountLogin">
        ZALOGUJ SIĘ
      </button>

      <div class="account-message" id="accountMessage"></div>
    </div>

    <div id="accountLogged" hidden>
      <div class="account-user">
        <strong id="accountLoggedName"></strong>
        <small>Zalogowano do Notatnika</small>
      </div>

      <p class="account-subtitle">
        Twoje konto jest aktywne.
      </p>

      <button class="account-logout" id="accountLogout">
        WYLOGUJ SIĘ
      </button>
    </div>
  </div>
`;

document.body.appendChild(accountModal);

/* OKNO */

accountButton.addEventListener("click", openAccountModal);

accountEl("accountClose").addEventListener(
  "click",
  closeAccountModal
);

accountModal.addEventListener("click", event => {
  if (event.target === accountModal) {
    closeAccountModal();
  }
});

/* EDGE FUNCTION */

async function callAccountFunction(body) {
  const { data, error } = await accountClient.functions.invoke(
    "account-manager",
    { body }
  );

  if (error) {
    throw new Error(
      data?.error || error.message || "Błąd połączenia z serwerem."
    );
  }

  if (!data?.success) {
    throw new Error(data?.error || "Operacja nie powiodła się.");
  }

  return data;
}

/* REJESTRACJA */

async function registerAccount() {
  const username = accountEl("accountUsername").value.trim();
  const password = accountEl("accountPassword").value;

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    accountMessage(
      "Nazwa musi mieć 3–20 znaków: litery, cyfry lub _.",
      "error"
    );
    return;
  }

  if (password.length < 8) {
    accountMessage("Hasło musi mieć minimum 8 znaków.", "error");
    return;
  }

  accountBusy(true);
  accountMessage("Tworzenie konta...");

  try {
    const result = await callAccountFunction({
      action: "register",
      username,
      password
    });

    const { data, error } =
      await accountClient.auth.signInWithPassword({
        email: result.loginEmail,
        password
      });

    if (error) throw error;

    currentAccount = data.user;
    updateAccountInterface();

    accountMessage("Konto utworzone! Zalogowano.", "success");
    accountEl("accountPassword").value = "";
  } catch (error) {
    console.error("Rejestracja:", error);
    accountMessage(
      error.message || "Nie udało się utworzyć konta.",
      "error"
    );
  } finally {
    accountBusy(false);
  }
}

/* LOGOWANIE */

async function loginAccount() {
  const username = accountEl("accountUsername").value.trim();
  const password = accountEl("accountPassword").value;

  if (!username || !password) {
    accountMessage("Wpisz nazwę użytkownika i hasło.", "error");
    return;
  }

  if (
    !username.includes("@") &&
    !/^[a-zA-Z0-9_]{3,20}$/.test(username)
  ) {
    accountMessage("Nieprawidłowa nazwa użytkownika.", "error");
    return;
  }

  accountBusy(true);
  accountMessage("Logowanie...");

  try {
    let email;

    if (username.includes("@")) {
      email = username;
    } else {
      try {
        const result = await callAccountFunction({
          action: "login",
          username
        });

        email = result.loginEmail;
      } catch (lookupError) {
        // Obsługa kont utworzonych przez wcześniejszą wersję.
        email = usernameToEmail(username);
      }
    }

    const { data, error } =
      await accountClient.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    currentAccount = data.user;
    updateAccountInterface();

    accountMessage("Zalogowano pomyślnie!", "success");
    accountEl("accountPassword").value = "";
  } catch (error) {
    console.error("Logowanie:", error);
    accountMessage(
      "Nieprawidłowa nazwa użytkownika lub hasło.",
      "error"
    );
  } finally {
    accountBusy(false);
  }
}

/* WYLOGOWANIE */

async function logoutAccount() {
  const { error } = await accountClient.auth.signOut();

  if (error) {
    accountMessage(error.message, "error");
    return;
  }

  currentAccount = null;
  updateAccountInterface();
  accountMessage("Wylogowano.", "success");
}

/* INTERFEJS ZALOGOWANEGO */

function updateAccountInterface() {
  const form = accountEl("accountForm");
  const logged = accountEl("accountLogged");

  if (currentAccount) {
    form.hidden = true;
    logged.hidden = false;

    const username =
      currentAccount.user_metadata?.username || "Użytkownik";

    accountEl("accountLoggedName").textContent = username;
    accountButton.textContent = "👤 " + username;
  } else {
    form.hidden = false;
    logged.hidden = true;
    accountButton.textContent = "👤 Konto";
  }
}

/* PRZYCISKI */

accountEl("accountRegister").addEventListener(
  "click",
  registerAccount
);

accountEl("accountLogin").addEventListener(
  "click",
  loginAccount
);

accountEl("accountLogout").addEventListener(
  "click",
  logoutAccount
);

/* SESJA */

accountClient.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    currentAccount = null;
    updateAccountInterface();
  }

  if (event === "SIGNED_IN" && session?.user) {
    currentAccount = session.user;
    updateAccountInterface();
  }
});

/* START */

(async function initAccount() {
  const { data, error } = await accountClient.auth.getSession();

  if (error) {
    console.error("Błąd sesji:", error);
    return;
  }

  if (data.session?.user) {
    currentAccount = data.session.user;
    updateAccountInterface();
  }
})();
