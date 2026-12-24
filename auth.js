
/* =========================================
   NOTATNIK — SYSTEM KONT
   Supabase Auth + profiles
========================================= */

// 1. UZUPEŁNIJ SWOJE DANE SUPABASE
const SUPABASE_URL = "https://aeequxecqwchrsuazolu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oRuFkrgZTH9p1SC2wJT-Qw_aD4Cd6G_";

// 2. POŁĄCZENIE
if (!window.supabase) {
  throw new Error("Nie załadowano biblioteki Supabase.");
}

if (
  !SUPABASE_PUBLISHABLE_KEY ||
  SUPABASE_PUBLISHABLE_KEY.includes("WKLEJ_TUTAJ")
) {
  throw new Error("Uzupełnij klucz Supabase w pliku auth.js.");
}

const accountClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
window.accountClient = accountClient;

let currentAccount = null;

// 3. STYLE OKNA KONTA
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

// 4. TWORZENIE INTERFEJSU
const accountButton = document.createElement("button");
accountButton.id = "accountButton";
accountButton.textContent = "👤 Konto";

document.querySelector(".topbar").appendChild(accountButton);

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
        Zaloguj się lub utwórz nowe konto Notatnika.
      </p>

      <label class="account-field" id="usernameField">
        <span>Nazwa użytkownika</span>
        <input id="accountUsername"
          type="text"
          maxlength="20"
          placeholder="Twoja Nazwa"
          autocomplete="username">
      </label>

      <label class="account-field">
        <span>Adres e-mail</span>
        <input id="accountEmail"
          type="email"
          placeholder="twoj@email.com"
          autocomplete="email">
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

      <button class="account-secondary" id="accountResend">
        WYŚLIJ PONOWNIE LINK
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

// 5. POMOCNICZE FUNKCJE
const accountEl = id => document.getElementById(id);

function accountMessage(message, type = "") {
  const element = accountEl("accountMessage");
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

accountButton.addEventListener("click", openAccountModal);
accountEl("accountClose").addEventListener("click", closeAccountModal);

accountModal.addEventListener("click", event => {
  if (event.target === accountModal) {
    closeAccountModal();
  }
});

// 6. PROFIL UŻYTKOWNIKA
async function ensureAccountProfile(user) {
  const username = user.user_metadata?.username;

  if (!username) {
    throw new Error("Brak nazwy użytkownika w profilu.");
  }

  const { data: existing, error: readError } =
    await accountClient
      .from("profiles")
      .select("id, username")
      .eq("id", user.id)
      .maybeSingle();

  if (readError) throw readError;

  if (existing) {
    return existing.username;
  }

  const { data, error } = await accountClient
    .from("profiles")
    .insert({
      id: user.id,
      username: username
    })
    .select("username")
    .single();

  if (error) throw error;

  return data.username;
}

// 7. REJESTRACJA

async function registerAccount() {
  const username = accountEl("accountUsername").value.trim();
  const email = accountEl("accountEmail").value.trim();
  const password = accountEl("accountPassword").value;

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    accountMessage(
      "Nazwa musi mieć 3–20 znaków: litery, cyfry lub _.",
      "error"
    );
    return;
  }

  if (!email || !email.includes("@")) {
    accountMessage("Wpisz poprawny adres e-mail.", "error");
    return;
  }

  if (password.length < 8) {
    accountMessage("Hasło musi mieć minimum 8 znaków.", "error");
    return;
  }

  accountBusy(true);
  accountMessage("Tworzenie konta...");

  try {
    const { data, error } = await accountClient.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: "https://vipek37.github.io/notatnik/",
        data: {
          username
        }
      }
    });

    if (error) throw error;

    if (data.session && data.user) {
      await ensureAccountProfile(data.user);
      await refreshAccount(data.user);
      accountMessage("Konto utworzone!", "success");
    } else {
      accountMessage(
        "Konto utworzone! Sprawdź Gmail i potwierdź adres e-mail. Następnie zaloguj się.",
        "success"
      );
    }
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

// PONOWNE WYSŁANIE LINKU POTWIERDZAJĄCEGO
async function resendConfirmation() {
  const email = accountEl("accountEmail").value.trim();

  if (!email || !email.includes("@")) {
    accountMessage("Wpisz poprawny adres e-mail.", "error");
    return;
  }

  accountMessage("Wysyłanie nowego linku...");

  try {
    const { error } = await accountClient.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: "https://vipek37.github.io/notatnik/"
      }
    });

    if (error) throw error;

    accountMessage(
      "Wysłaliśmy nowy link. Sprawdź Gmail.",
      "success"
    );
  } catch (error) {
    console.error("Ponowne wysyłanie:", error);
    accountMessage(error.message, "error");
  }
}

// 8. LOGOWANIE
async function loginAccount() {
  const email = accountEl("accountEmail").value.trim();
  const password = accountEl("accountPassword").value;

  if (!email || !password) {
    accountMessage("Wpisz e-mail i hasło.", "error");
    return;
  }

  accountBusy(true);
  accountMessage("Logowanie...");

  try {
    const { data, error } = await accountClient.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await ensureAccountProfile(data.user);
    await refreshAccount(data.user);

    accountMessage("Zalogowano pomyślnie!", "success");
  } catch (error) {
    console.error("Logowanie:", error);
    accountMessage(error.message || "Nie udało się zalogować.", "error");
  } finally {
    accountBusy(false);
  }
}

// 9. WYLOGOWANIE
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

// 10. AKTUALIZACJA INTERFEJSU
async function refreshAccount(user) {
  currentAccount = user;
  updateAccountInterface();
}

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

// 11. OBSŁUGA PRZYCISKÓW

accountEl("accountResend").addEventListener(
  "click",
  resendConfirmation
);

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

// 12. ODTWARZANIE SESJI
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

(async function initAccount() {
  const { data, error } = await accountClient.auth.getSession();

  if (error) {
    console.error("Sesja:", error);
    return;
  }

  if (data.session?.user) {
    currentAccount = data.session.user;
    updateAccountInterface();
  }
})();
