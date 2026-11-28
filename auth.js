/* =====================================================
   AI STUDYMATE - AUTH JavaScript
   Connects to Flask backend at http://127.0.0.1:5000
===================================================== */

const API = "http://127.0.0.1:5000";

// ---- Select HTML elements ----
const loginForm    = document.getElementById("loginForm");
const signupForm   = document.getElementById("signupForm");
const loginTab     = document.getElementById("loginTab");
const signupTab    = document.getElementById("signupTab");
const openSignup   = document.getElementById("openSignup");
const openLogin    = document.getElementById("openLogin");
const loginMessage = document.getElementById("loginMessage");
const signupMessage = document.getElementById("signupMessage");

// ---- Switch between Login and Signup ----

function showLogin() {
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
    loginTab.classList.add("active");
    signupTab.classList.remove("active");
    loginMessage.textContent = "";
    signupMessage.textContent = "";
}

function showSignup() {
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
    signupTab.classList.add("active");
    loginTab.classList.remove("active");
    loginMessage.textContent = "";
    signupMessage.textContent = "";
}

loginTab.addEventListener("click", showLogin);
signupTab.addEventListener("click", showSignup);
openSignup.addEventListener("click", showSignup);
openLogin.addEventListener("click", showLogin);

// ---- Show/hide password ----

const showLoginPassword  = document.getElementById("showLoginPassword");
const showSignupPassword = document.getElementById("showSignupPassword");
const loginPassword      = document.getElementById("loginPassword");
const signupPassword     = document.getElementById("signupPassword");
const confirmPassword    = document.getElementById("confirmPassword");

showLoginPassword.addEventListener("change", () => {
    loginPassword.type = showLoginPassword.checked ? "text" : "password";
});

showSignupPassword.addEventListener("change", () => {
    const t = showSignupPassword.checked ? "text" : "password";
    signupPassword.type = t;
    confirmPassword.type = t;
});

// ---- Helper: Show message ----

function setMessage(el, text, isError) {
    el.textContent = text;
    el.style.color = isError ? "#ff6b6b" : "#4ade80";
}

function setBtn(btn, loading) {
    btn.disabled = loading;
    btn.textContent = loading ? "Please wait..." : btn._label;
}

// ---- Helper: Call API ----

async function callAPI(path, body) {
    const res  = await fetch(API + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
}

// ---- Check if already logged in ----

async function checkAlreadyLoggedIn() {
    try {
        const res = await fetch(API + "/api/auth/status", { credentials: "include" });
        const data = await res.json();
        if (data.success && data.data && data.data.logged_in) {
            window.location.href = "index.html";
        }
    } catch (e) {
        // Backend not running — allow using auth page anyway
    }
}

checkAlreadyLoggedIn();

// ---- SIGNUP ----

signupForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const name     = document.getElementById("signupName").value.trim();
    const email    = document.getElementById("signupEmail").value.trim().toLowerCase();
    const password = signupPassword.value;
    const confirm  = confirmPassword.value;

    if (!name)                    { setMessage(signupMessage, "Full name is required.", true); return; }
    if (!email || !email.includes("@")) { setMessage(signupMessage, "Enter a valid email address.", true); return; }
    if (password !== confirm)     { setMessage(signupMessage, "Passwords do not match.", true); return; }
    if (password.length < 8)      { setMessage(signupMessage, "Password must be at least 8 characters.", true); return; }

    const btn = this.querySelector("button");
    btn._label = btn.textContent;
    setBtn(btn, true);
    setMessage(signupMessage, "Creating account...", false);

    try {
        const { status, data } = await callAPI("/api/auth/register", { name, email, password });

        if (data.success) {
            setMessage(signupMessage, "Account created! Redirecting to dashboard...", false);
            setTimeout(() => window.location.href = "index.html", 1000);
        } else {
            setMessage(signupMessage, data.error || "Registration failed.", true);
            setBtn(btn, false);
        }
    } catch (err) {
        setMessage(signupMessage, "Cannot connect to the backend. Please make sure Flask is running on port 5000.", true);
        setBtn(btn, false);
    }
});

// ---- LOGIN ----

loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const email    = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = loginPassword.value;

    if (!email)    { setMessage(loginMessage, "Email is required.", true); return; }
    if (!password) { setMessage(loginMessage, "Password is required.", true); return; }

    const btn = this.querySelector("button");
    btn._label = btn.textContent;
    setBtn(btn, true);
    setMessage(loginMessage, "Logging in...", false);

    try {
        const { status, data } = await callAPI("/api/auth/login", { email, password });

        if (data.success) {
            setMessage(loginMessage, `Welcome back! Redirecting...`, false);
            setTimeout(() => window.location.href = "index.html", 800);
        } else {
            setMessage(loginMessage, data.error || "Login failed.", true);
            setBtn(btn, false);
        }
    } catch (err) {
        setMessage(loginMessage, "Cannot connect to the backend. Please make sure Flask is running on port 5000.", true);
        setBtn(btn, false);
    }
});

// ---- Initial state ----
showLogin();
