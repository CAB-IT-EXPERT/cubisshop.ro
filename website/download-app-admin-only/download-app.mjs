const API_URL = "/shop-api/api-v2.php";
const TOKEN_KEY = "cubisshop.admin.downloadToken.v1";

const gate = document.querySelector("[data-admin-gate]");
const content = document.querySelector("[data-admin-content]");
const loginForm = document.querySelector("[data-admin-login]");
const loginStatus = document.querySelector("[data-login-status]");
const loginSubmit = document.querySelector("[data-login-submit]");
const logoutButton = document.querySelector("[data-admin-logout]");
const passwordToggle = document.querySelector("[data-password-toggle]");
const passwordInput = loginForm?.elements?.password;
const account = document.querySelector("[data-admin-account]");
const adminName = document.querySelector("[data-admin-name]");
const initials = document.querySelector("[data-admin-initials]");
const sessionCheck = document.querySelector("[data-session-check]");
const storeLink = document.querySelector("[data-store-link]");
const downloads = document.querySelectorAll("[data-download-form]");
const mobileScreen = matchMedia("(max-width: 760px)");
const mobileCard = document.querySelector("[data-mobile-card]");
const cards = mobileCard.parentElement;
let storageUnavailable = false;
let tabToken = "";

// Keep the tab sequence in the same order as the cards on screen.
function orderCards() {
  if (mobileScreen.matches) cards.prepend(mobileCard);
  else cards.append(mobileCard);
}
orderCards();
mobileScreen.addEventListener("change", orderCards);

function readToken() {
  if (storageUnavailable) return tabToken;
  try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return tabToken; }
}

function writeToken(value) {
  tabToken = value;
  try {
    if (value) sessionStorage.setItem(TOKEN_KEY, value);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch { storageUnavailable = true; }
}

async function adminRequest(action, { method = "GET", body, token = "" } = {}) {
  const response = await fetch(`${API_URL}?action=${encodeURIComponent(action)}`, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { "X-Auth-Token": token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || "Autentificarea nu a putut fi verificată.");
  return payload;
}

function setPasswordVisible(reveal) {
  passwordInput.type = reveal ? "text" : "password";
  passwordToggle.setAttribute("aria-label", reveal ? "Ascunde parola" : "Afișează parola");
  passwordToggle.classList.toggle("is-active", reveal);
}

function showGate(message = "", signedOut = false) {
  const returning = !content.hidden;
  writeToken("");
  downloads.forEach(form => { form.elements.auth_token.value = ""; });
  if (returning) loginForm.reset();
  setPasswordVisible(false);
  adminName.textContent = "";
  initials.textContent = "";
  sessionCheck.hidden = true;
  gate.hidden = false;
  content.hidden = true;
  account.hidden = true;
  storeLink.hidden = false;
  loginStatus.classList.toggle("success", signedOut);
  loginStatus.textContent = message;
  if (returning) gate.querySelector("h1").focus();
}

function showContent(user, token) {
  if (user?.role !== "admin" || !token) {
    showGate("Această pagină este rezervată administratorilor.");
    return;
  }
  const name = String(user.display_name || "").trim() || String(user.username || "").trim() || "Administrator";
  adminName.textContent = name;
  const parts = name.split(/\s+/);
  initials.textContent = (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : "")).toLocaleUpperCase("ro");
  sessionCheck.hidden = true;
  gate.hidden = true;
  content.hidden = false;
  account.hidden = false;
  storeLink.hidden = true;
  content.querySelector("h1").focus();
}

async function validateSession() {
  const token = readToken();
  if (!token) { showGate(); return; }
  try {
    const user = await adminRequest("adminMe", { token });
    showContent(user, token);
  } catch {
    showGate("Sesiunea a expirat. Autentifică-te din nou.");
  }
}

loginForm?.addEventListener("submit", async event => {
  event.preventDefault();
  if (loginSubmit.disabled) return;
  loginStatus.classList.remove("success");
  loginStatus.textContent = "";
  loginSubmit.disabled = true;
  loginSubmit.querySelector("span").textContent = "Se verifică…";
  try {
    const username = String(loginForm.elements.username.value || "").trim();
    const password = String(loginForm.elements.password.value || "");
    if (!username || !password) {
      (username ? passwordInput : loginForm.elements.username).focus();
      throw new Error("Completează utilizatorul și parola.");
    }
    const result = await adminRequest("adminLogin", {
      method: "POST",
      body: { username, password, platform: "desktop" },
    });
    if (result?.user?.role !== "admin") {
      if (result?.token) await adminRequest("adminLogout", { method: "POST", token: result.token }).catch(() => {});
      throw new Error("Această pagină este rezervată administratorilor.");
    }
    if (!result.token) throw new Error("Autentificarea nu a putut fi verificată. Încearcă din nou.");
    writeToken(result.token);
    loginForm.elements.password.value = "";
    setPasswordVisible(false);
    showContent(result.user, result.token);
  } catch (error) {
    loginStatus.textContent = error instanceof TypeError
      ? "Conexiunea a eșuat. Verifică internetul și încearcă din nou."
      : error?.message || "Autentificarea nu a reușit.";
  } finally {
    loginSubmit.disabled = false;
    loginSubmit.querySelector("span").textContent = "Autentifică-te";
  }
});

passwordToggle?.addEventListener("click", () => {
  setPasswordVisible(passwordInput.type === "password");
});

logoutButton?.addEventListener("click", async () => {
  const token = readToken();
  showGate("Te-ai deconectat.", true);
  if (token) await adminRequest("adminLogout", { method: "POST", token }).catch(() => {});
});

downloads.forEach(form => {
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    if (button.disabled || content.hidden) return;
    const token = readToken();
    button.disabled = true;
    try {
      const user = token && await adminRequest("adminMe", { token });
      if (token !== readToken() || content.hidden) return;
      if (user?.role !== "admin") {
        showGate("Sesiunea a expirat. Autentifică-te din nou.");
        return;
      }
      // Let the browser stream the installer. Keep the token out of the URL.
      form.elements.auth_token.value = token;
      form.submit();
    } catch {
      if (token === readToken()) showGate("Sesiunea nu a putut fi verificată. Autentifică-te din nou.");
    } finally {
      form.elements.auth_token.value = "";
      button.disabled = false;
    }
  });
});

validateSession();
