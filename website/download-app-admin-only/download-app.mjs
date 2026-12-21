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

function readToken() {
  try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
}

function writeToken(value) {
  try {
    if (value) sessionStorage.setItem(TOKEN_KEY, value);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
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

function showGate(message = "") {
  gate.hidden = false;
  content.hidden = true;
  logoutButton.hidden = true;
  loginStatus.textContent = message;
  requestAnimationFrame(() => gate.classList.add("is-visible"));
}

function showContent(user, token) {
  if (user?.role !== "admin") {
    writeToken("");
    showGate("Această pagină este rezervată administratorilor.");
    return;
  }
  document.querySelector("[data-admin-name]").textContent = user.display_name || user.username || "Administrator";
  document.querySelectorAll("[data-download-form] input[name='auth_token']").forEach(input => { input.value = token; });
  gate.classList.remove("is-visible");
  gate.hidden = true;
  content.hidden = false;
  logoutButton.hidden = false;
  requestAnimationFrame(() => content.classList.add("is-visible"));
}

async function validateSession() {
  const token = readToken();
  if (!token) { showGate(); return; }
  try {
    const user = await adminRequest("adminMe", { token });
    showContent(user, token);
  } catch {
    writeToken("");
    showGate("Sesiunea a expirat. Autentifică-te din nou.");
  }
}

loginForm?.addEventListener("submit", async event => {
  event.preventDefault();
  loginStatus.textContent = "";
  loginSubmit.disabled = true;
  loginSubmit.classList.add("is-loading");
  try {
    const username = String(loginForm.elements.username.value || "").trim();
    const password = String(loginForm.elements.password.value || "");
    if (!username || !password) throw new Error("Completează utilizatorul și parola.");
    const result = await adminRequest("adminLogin", {
      method: "POST",
      body: { username, password, platform: "desktop" },
    });
    if (result?.user?.role !== "admin") {
      if (result?.token) await adminRequest("adminLogout", { method: "POST", token: result.token }).catch(() => {});
      throw new Error("Această pagină este rezervată administratorilor.");
    }
    writeToken(result.token);
    loginForm.elements.password.value = "";
    showContent(result.user, result.token);
  } catch (error) {
    loginStatus.textContent = error?.message || "Autentificarea nu a reușit.";
  } finally {
    loginSubmit.disabled = false;
    loginSubmit.classList.remove("is-loading");
  }
});

passwordToggle?.addEventListener("click", () => {
  const reveal = passwordInput.type === "password";
  passwordInput.type = reveal ? "text" : "password";
  passwordToggle.setAttribute("aria-label", reveal ? "Ascunde parola" : "Afișează parola");
  passwordToggle.classList.toggle("is-active", reveal);
});

logoutButton?.addEventListener("click", async () => {
  const token = readToken();
  writeToken("");
  if (token) await adminRequest("adminLogout", { method: "POST", token }).catch(() => {});
  showGate("Ai ieșit în siguranță din centrul de download.");
});

document.querySelectorAll("[data-download-form]").forEach(form => {
  form.addEventListener("submit", event => {
    const token = readToken();
    if (!token) {
      event.preventDefault();
      showGate("Sesiunea a expirat. Autentifică-te din nou.");
      return;
    }
    form.querySelector("input[name='auth_token']").value = token;
    const button = form.querySelector("button");
    button.classList.add("is-downloading");
    setTimeout(() => button.classList.remove("is-downloading"), 2800);
  });
});

validateSession();
