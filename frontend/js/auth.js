/**
 * Authentication guards and login/register page handlers for SOCIAL.
 */

async function requireAuth() {
  const token = getStoredToken();
  if (!token) {
    window.location.href = "login.html";
    return null;
  }

  try {
    const freshUser = await SocialAPI.getMe();
    updateStoredUser(freshUser);
    return freshUser;
  } catch {
    clearSession();
    window.location.href = "login.html";
    return null;
  }
}

async function performLogout() {
  try {
    await SocialAPI.logout();
  } catch {
    // Proceed with clearing local session even if token already expired
  } finally {
    clearSession();
    window.location.href = "login.html";
  }
}

function bindPasswordToggles() {
  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-toggle-password");
      const input = document.getElementById(targetId);
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.textContent = showing ? "Show" : "Hide";
    });
  });
}

function initLoginPage() {
  if (getStoredToken()) {
    window.location.href = "index.html";
    return;
  }

  bindPasswordToggles();

  const form = document.getElementById("login-form");
  const errorBox = document.getElementById("login-error");
  const submitBtn = document.getElementById("login-submit-btn");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.classList.add("hidden");

    const identifier = document.getElementById("identifier").value.trim();
    const password = document.getElementById("password").value;

    if (!identifier || !password) {
      errorBox.textContent = "Please enter your username/email and password.";
      errorBox.classList.remove("hidden");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";

    try {
      const result = await SocialAPI.login({ identifier, password });
      saveSession(result.access_token, result.user);
      window.location.href = "index.html";
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In to SOCIAL";
    }
  });
}

function initRegisterPage() {
  if (getStoredToken()) {
    window.location.href = "index.html";
    return;
  }

  bindPasswordToggles();

  const form = document.getElementById("register-form");
  const errorBox = document.getElementById("register-error");
  const submitBtn = document.getElementById("register-submit-btn");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.classList.add("hidden");

    const full_name = document.getElementById("full_name").value.trim();
    const username = document.getElementById("username").value.trim();
    const email = document.getElementById("email").value.trim();
    const department = document.getElementById("department").value.trim() || "General";
    const job_title = document.getElementById("job_title").value.trim() || "Team Member";
    const password = document.getElementById("reg_password").value;
    const confirmPassword = document.getElementById("confirm_password").value;

    if (password !== confirmPassword) {
      errorBox.textContent = "Passwords do not match.";
      errorBox.classList.remove("hidden");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Creating Account...";

    try {
      const result = await SocialAPI.register({
        full_name,
        username,
        email,
        department,
        job_title,
        password,
      });
      saveSession(result.access_token, result.user);
      window.location.href = "index.html";
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Create Account";
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("login-form")) {
    initLoginPage();
  }
  if (document.getElementById("register-form")) {
    initRegisterPage();
  }
});
