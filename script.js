/* =====================================================
   AI STUDYMATE - MAIN JAVASCRIPT
   Connects to Flask backend at http://127.0.0.1:5000
===================================================== */

const API = "http://127.0.0.1:5000";

/* ---- Utility: Show toast notification ---- */
function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.classList.add("show"), 10);
    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

/* ---- Utility: Simple loading state on button ---- */
function setLoading(btn, loading, label) {
    if (!btn) return;
    btn.disabled = loading;
    if (loading) { btn._orig = btn.textContent; btn.textContent = "⏳ Loading..."; }
    else { btn.textContent = label || btn._orig || btn.textContent; }
}

/* ---- Utility: API fetch wrapper ---- */
async function apiFetch(path, options = {}) {
    const defaults = {
        credentials: "include",
        headers: { "Content-Type": "application/json" }
    };
    const merged = { ...defaults, ...options };
    if (options.headers) merged.headers = { ...defaults.headers, ...options.headers };
    const res = await fetch(API + path, merged);
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
}

/* =====================================================
   NAVIGATION — Single-page navigation between sections
===================================================== */
const sections = ["dashboard","chatbot","notes","summarizer","quiz","planner","progress","pdf"];

function showSection(name) {
    sections.forEach(s => {
        const el = document.getElementById("section-" + s);
        if (el) el.classList.toggle("hidden", s !== name);
    });
    document.querySelectorAll(".nav-link").forEach(a => {
        a.classList.toggle("active", a.dataset.section === name);
    });
    const titles = {
        dashboard: ["Dashboard", "Welcome back! Ready to learn?"],
        chatbot:   ["AI Chatbot", "Ask your AI tutor anything"],
        notes:     ["My Notes", "Create and manage your study notes"],
        summarizer:["Summarizer", "Turn long notes into concise summaries"],
        quiz:      ["Quiz Generator", "Test your knowledge with AI quizzes"],
        planner:   ["Study Planner", "Organize your study schedule"],
        progress:  ["Progress Tracker", "Monitor your learning journey"],
        pdf:       ["PDF Assistant", "Ask questions from your PDF files"]
    };
    const [t, s] = titles[name] || ["AI StudyMate", ""];
    document.getElementById("pageTitle").textContent = t;
    document.getElementById("pageSubtitle").textContent = s;

    // Load data when switching to a section
    if (name === "progress") loadProgress();
    if (name === "notes")    loadNotes();
    if (name === "planner")  loadTasks();
    if (name === "dashboard") loadDashboardStats();
}

// Attach nav clicks
document.querySelectorAll(".nav-link").forEach(a => {
    a.addEventListener("click", function (e) {
        e.preventDefault();
        const sec = this.dataset.section;
        if (sec) showSection(sec);
        // Close mobile menu
        document.getElementById("sidebar").classList.remove("open");
    });
});

// Mobile menu toggle
document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
});

// Show dashboard by default
showSection("dashboard");


/* =====================================================
   AUTH STATUS — Check if logged in
===================================================== */
async function checkAuth() {
    try {
        const { data } = await apiFetch("/api/auth/status");
        if (data.success && data.data && data.data.logged_in) {
            const user = data.data.user;
            document.getElementById("profileBadge").textContent = `👤 ${user.name}`;
            document.getElementById("sidebarUserName").textContent = `👤 ${user.name}`;
            document.getElementById("logoutBtn").style.display = "block";
        }
    } catch (e) { /* Ignore — user may not be logged in */ }
}

// Logout
document.getElementById("logoutBtn").addEventListener("click", async () => {
    try {
        await apiFetch("/api/auth/logout", { method: "POST" });
        showToast("Logged out successfully.", "success");
        setTimeout(() => window.location.href = "auth.html", 1000);
    } catch (e) {
        showToast("Could not log out. Please try again.", "error");
    }
});

checkAuth();


/* =====================================================
   DASHBOARD STATS
===================================================== */
async function loadDashboardStats() {
    try {
        const { data } = await apiFetch("/api/progress");
        if (data.success && data.data) {
            const d = data.data;
            document.getElementById("statNotesCount").textContent = d.notes_count || 0;
            document.getElementById("statQuizCount").textContent  = d.total_quizzes || 0;
            document.getElementById("statAvgScore").textContent   = (d.average_score || 0) + "%";
            document.getElementById("statTasksDone").textContent  = d.completed_tasks || 0;
        }
    } catch (e) { /* Silently ignore — user may not be logged in */ }
}


/* =====================================================
   AI CHATBOT
===================================================== */
const chatForm     = document.getElementById("chatForm");
const chatInput    = document.getElementById("chatInput");
const chatMessages = document.getElementById("chatMessages");
const chatStatus   = document.getElementById("chatStatus");
const clearChatBtn = document.getElementById("clearChatBtn");

function addMessage(html, sender) {
    const wrap = document.createElement("div");
    wrap.className = "message " + sender + "-message";
    const inner = document.createElement("div");
    inner.className = "msg-content";
    inner.innerHTML = html;
    wrap.appendChild(inner);
    chatMessages.appendChild(wrap);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return wrap;
}

function escapeHtml(text) {
    return text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

chatForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const question = chatInput.value.trim();
    if (!question) return;

    addMessage(escapeHtml(question), "user");
    chatInput.value = "";
    chatStatus.textContent = "Thinking...";
    chatStatus.style.color = "#fbbf24";

    // Add loading bubble
    const loadingMsg = addMessage('<span class="typing-dots"><span>.</span><span>.</span><span>.</span></span>', "bot");

    const sendBtn = document.getElementById("sendButton");
    setLoading(sendBtn, true);

    try {
        const { data, ok } = await apiFetch("/api/chat", {
            method: "POST",
            body: JSON.stringify({ message: question })
        });

        loadingMsg.remove();

        if (ok && data.success) {
            // Render markdown
            const rendered = typeof marked !== "undefined"
                ? marked.parse(data.data.reply)
                : escapeHtml(data.data.reply).replace(/\n/g, "<br>");
            addMessage(rendered, "bot");
            chatStatus.textContent = "AI Ready";
            chatStatus.style.color = "";
        } else {
            addMessage(`⚠️ ${data.error || "Something went wrong. Please try again."}`, "bot");
            chatStatus.textContent = "Error";
            chatStatus.style.color = "#ef4444";
        }
    } catch (err) {
        loadingMsg.remove();
        addMessage("⚠️ Cannot connect to the backend. Make sure Flask is running on port 5000.", "bot");
        chatStatus.textContent = "Offline";
        chatStatus.style.color = "#ef4444";
    } finally {
        setLoading(sendBtn, false, "Send ➤");
    }
});

// Allow Enter key to submit (Shift+Enter for new line)
chatInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        chatForm.dispatchEvent(new Event("submit"));
    }
});

// Clear chat
clearChatBtn.addEventListener("click", () => {
    chatMessages.innerHTML = `
        <div class="message bot-message">
            <div class="msg-content">Chat cleared! Ask me anything about your studies 🎓</div>
        </div>`;
    showToast("Chat cleared.", "info");
});


/* =====================================================
   NOTES MANAGEMENT
===================================================== */
let currentFilter = { search: "", subject: "" };

async function loadNotes() {
    const params = new URLSearchParams();
    if (currentFilter.search)  params.append("search", currentFilter.search);
    if (currentFilter.subject) params.append("subject", currentFilter.subject);

    const grid = document.getElementById("notesGrid");
    grid.innerHTML = `<p class="loading-text">Loading notes...</p>`;

    try {
        const { data, ok } = await apiFetch("/api/notes?" + params.toString());
        if (!ok) {
            if (data.error && data.error.includes("log in")) {
                grid.innerHTML = `<div class="empty-state"><p>🔐</p><p>Please <a href="auth.html">login</a> to access your notes.</p></div>`;
            } else {
                grid.innerHTML = `<div class="empty-state"><p>❌</p><p>${data.error || "Could not load notes."}</p></div>`;
            }
            return;
        }
        const notes = data.data.notes;
        if (notes.length === 0) {
            grid.innerHTML = `<div class="empty-state"><p>📝</p><p>No notes found. Click <strong>+ New Note</strong> to create one!</p></div>`;
            return;
        }
        grid.innerHTML = "";
        notes.forEach(note => renderNoteCard(note));
    } catch (e) {
        grid.innerHTML = `<div class="empty-state"><p>❌</p><p>Cannot connect to backend. Is Flask running?</p></div>`;
    }
}

function renderNoteCard(note) {
    const card = document.createElement("div");
    card.className = "note-card";
    card.innerHTML = `
        <div class="note-card-header">
            <h4>${escapeHtml(note.title)}</h4>
            ${note.subject ? `<span class="note-subject-tag">${escapeHtml(note.subject)}</span>` : ""}
        </div>
        <p class="note-preview">${escapeHtml(note.content.substring(0, 150))}${note.content.length > 150 ? "..." : ""}</p>
        <div class="note-card-footer">
            <span class="note-date">${new Date(note.updated_at).toLocaleDateString()}</span>
            <div class="note-actions">
                <button class="btn-icon" onclick="editNote(${note.id})" title="Edit">✏️</button>
                <button class="btn-icon btn-danger" onclick="deleteNote(${note.id}, '${escapeHtml(note.title)}')" title="Delete">🗑️</button>
            </div>
        </div>`;
    document.getElementById("notesGrid").appendChild(card);
}

// New note button
document.getElementById("newNoteBtn").addEventListener("click", () => {
    document.getElementById("editingNoteId").value = "";
    document.getElementById("noteTitle").value = "";
    document.getElementById("noteContent").value = "";
    document.getElementById("noteSubject").value = "";
    document.getElementById("editorTitle").textContent = "New Note";
    document.getElementById("noteEditor").classList.remove("hidden");
    document.getElementById("noteTitle").focus();
});

// Cancel note editor
document.getElementById("cancelNoteBtn").addEventListener("click", () => {
    document.getElementById("noteEditor").classList.add("hidden");
});

// Save note
document.getElementById("saveNoteBtn").addEventListener("click", async () => {
    const id      = document.getElementById("editingNoteId").value;
    const title   = document.getElementById("noteTitle").value.trim();
    const content = document.getElementById("noteContent").value.trim();
    const subject = document.getElementById("noteSubject").value;

    if (!title) { showToast("Please enter a title.", "error"); return; }
    if (!content) { showToast("Please enter some content.", "error"); return; }

    const saveBtn = document.getElementById("saveNoteBtn");
    setLoading(saveBtn, true);

    try {
        const isEdit = !!id;
        const path   = isEdit ? `/api/notes/${id}` : "/api/notes";
        const method = isEdit ? "PUT" : "POST";
        const { data, ok } = await apiFetch(path, {
            method,
            body: JSON.stringify({ title, content, subject })
        });

        if (ok && data.success) {
            showToast(isEdit ? "Note updated!" : "Note saved!", "success");
            document.getElementById("noteEditor").classList.add("hidden");
            loadNotes();
            loadDashboardStats();
        } else {
            showToast(data.error || "Could not save note.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend.", "error");
    } finally {
        setLoading(saveBtn, false, "💾 Save Note");
    }
});

// Edit note — load data into editor
async function editNote(id) {
    try {
        const { data, ok } = await apiFetch("/api/notes?search=");
        if (!ok) return;
        const note = data.data.notes.find(n => n.id === id);
        if (!note) return;
        document.getElementById("editingNoteId").value = id;
        document.getElementById("noteTitle").value     = note.title;
        document.getElementById("noteContent").value   = note.content;
        document.getElementById("noteSubject").value   = note.subject || "";
        document.getElementById("editorTitle").textContent = "Edit Note";
        document.getElementById("noteEditor").classList.remove("hidden");
        document.getElementById("noteTitle").focus();
    } catch (e) {
        showToast("Could not load note.", "error");
    }
}

// Delete note
async function deleteNote(id, title) {
    if (!confirm(`Delete note "${title}"?`)) return;
    try {
        const { data, ok } = await apiFetch(`/api/notes/${id}`, { method: "DELETE" });
        if (ok && data.success) {
            showToast("Note deleted.", "success");
            loadNotes();
            loadDashboardStats();
        } else {
            showToast(data.error || "Could not delete note.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend.", "error");
    }
}

// Search notes
let searchTimer;
document.getElementById("notesSearch").addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        currentFilter.search = this.value.trim();
        loadNotes();
    }, 400);
});

// Filter by subject
document.getElementById("notesSubjectFilter").addEventListener("change", function () {
    currentFilter.subject = this.value;
    loadNotes();
});


/* =====================================================
   AI NOTES SUMMARIZER
===================================================== */
document.getElementById("summarizeButton").addEventListener("click", async function () {
    const text = document.getElementById("notesInput").value.trim();
    const resultBox  = document.getElementById("summaryResult");
    const summaryDiv = document.getElementById("summaryText");

    if (!text) { showToast("Please paste your study notes first.", "error"); return; }
    if (text.length < 50) { showToast("Text is too short. Please paste more content.", "error"); return; }

    setLoading(this, true);
    resultBox.classList.add("hidden");

    try {
        const { data, ok } = await apiFetch("/api/summarize", {
            method: "POST",
            body: JSON.stringify({ text })
        });

        if (ok && data.success) {
            const html = typeof marked !== "undefined"
                ? marked.parse(data.data.summary)
                : data.data.summary.replace(/\n/g, "<br>");
            summaryDiv.innerHTML = html;
            resultBox.classList.remove("hidden");
            showToast("Summary generated!", "success");
        } else {
            showToast(data.error || "Could not summarize. Please try again.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend. Is Flask running?", "error");
    } finally {
        setLoading(this, false, "✨ Summarize with AI");
    }
});

// Copy summary
document.getElementById("copySummaryBtn").addEventListener("click", () => {
    const text = document.getElementById("summaryText").innerText;
    navigator.clipboard.writeText(text).then(() => showToast("Summary copied!", "success"));
});


/* =====================================================
   AI QUIZ GENERATOR
===================================================== */
let currentQuizData = { questions: [], topic: "", difficulty: "" };

document.getElementById("generateQuiz").addEventListener("click", async function () {
    const topic      = document.getElementById("quizTopic").value.trim();
    const difficulty = document.getElementById("quizDifficulty").value;
    const count      = document.getElementById("quizCount").value;
    const container  = document.getElementById("quizContainer");
    const scoreDiv   = document.getElementById("quizScore");

    if (!topic) { showToast("Please enter a topic for the quiz.", "error"); return; }

    setLoading(this, true);
    container.innerHTML = `<p class="loading-text">🧠 Generating ${count} ${difficulty} questions about "${topic}"...</p>`;
    scoreDiv.innerHTML  = "";

    try {
        const { data, ok } = await apiFetch("/api/quiz/generate", {
            method: "POST",
            body: JSON.stringify({ topic, difficulty, count: parseInt(count) })
        });

        if (ok && data.success) {
            currentQuizData = data.data;
            renderQuiz(currentQuizData.questions);
            showToast(`Quiz ready! ${currentQuizData.questions.length} questions generated.`, "success");
        } else {
            container.innerHTML = `<p class="error-text">❌ ${data.error || "Could not generate quiz. Please try again."}</p>`;
        }
    } catch (e) {
        container.innerHTML = `<p class="error-text">❌ Cannot connect to backend. Is Flask running?</p>`;
    } finally {
        setLoading(this, false, "⚡ Generate Quiz");
    }
});

function renderQuiz(questions) {
    const container = document.getElementById("quizContainer");
    container.innerHTML = "";

    questions.forEach((item, index) => {
        const qDiv = document.createElement("div");
        qDiv.className = "quiz-question";
        qDiv.innerHTML = `<h3>${index + 1}. ${escapeHtml(item.question)}</h3>`;

        item.options.forEach((opt, oi) => {
            const label = document.createElement("label");
            label.className = "quiz-option";
            label.innerHTML = `<input type="radio" name="q${index}" value="${oi}"> ${escapeHtml(opt)}`;
            qDiv.appendChild(label);
        });

        container.appendChild(qDiv);
    });

    const submitBtn = document.createElement("button");
    submitBtn.textContent = "✅ Submit Quiz";
    submitBtn.className   = "btn-primary";
    submitBtn.id          = "submitQuiz";
    submitBtn.addEventListener("click", () => checkQuizAnswers(questions));
    container.appendChild(submitBtn);
}

function checkQuizAnswers(questions) {
    let score = 0, answered = 0;
    const container = document.getElementById("quizContainer");
    const scoreDiv  = document.getElementById("quizScore");

    questions.forEach((item, index) => {
        const selected = document.querySelector(`input[name="q${index}"]:checked`);
        const qDiv     = document.querySelectorAll(".quiz-question")[index];

        if (selected) {
            answered++;
            const isCorrect = parseInt(selected.value) === item.answer;
            if (isCorrect) score++;

            // Highlight answers
            qDiv.querySelectorAll(".quiz-option").forEach((label, oi) => {
                if (oi === item.answer) label.classList.add("correct");
                else if (oi === parseInt(selected.value) && !isCorrect) label.classList.add("wrong");
            });

            // Show explanation
            if (item.explanation) {
                const exp = document.createElement("div");
                exp.className = "quiz-explanation";
                exp.innerHTML = `💡 ${escapeHtml(item.explanation)}`;
                qDiv.appendChild(exp);
            }
        }
    });

    if (answered < questions.length) {
        showToast("Please answer all questions before submitting.", "error");
        return;
    }

    const pct = Math.round(score / questions.length * 100);
    const emoji = pct >= 80 ? "🏆" : pct >= 60 ? "👍" : "📚";
    scoreDiv.innerHTML = `
        <div class="quiz-result">
            <div class="quiz-result-score">${emoji} ${score}/${questions.length} — ${pct}%</div>
            <p>${pct >= 80 ? "Excellent work!" : pct >= 60 ? "Good job! Keep practicing." : "Keep studying and try again!"}</p>
            <button class="btn-secondary" onclick="location.reload()">🔄 New Quiz</button>
        </div>`;

    document.getElementById("submitQuiz").disabled = true;
    document.querySelectorAll(".quiz-option input").forEach(r => r.disabled = true);

    // Save result
    apiFetch("/api/quiz/save", {
        method: "POST",
        body: JSON.stringify({
            topic: currentQuizData.topic,
            difficulty: currentQuizData.difficulty,
            score, total: questions.length
        })
    }).then(() => {
        loadDashboardStats();
    }).catch(() => {});
}


/* =====================================================
   STUDY PLANNER
===================================================== */
let taskFilter = "all";

async function loadTasks() {
    const list = document.getElementById("taskList");
    list.innerHTML = `<p class="loading-text">Loading tasks...</p>`;

    try {
        const { data, ok } = await apiFetch("/api/tasks");
        if (!ok) {
            if (data.error && data.error.includes("log in")) {
                list.innerHTML = `<div class="empty-state"><p>🔐</p><p>Please <a href="auth.html">login</a> to manage tasks.</p></div>`;
            } else {
                list.innerHTML = `<div class="empty-state"><p>❌</p><p>${data.error || "Could not load tasks."}</p></div>`;
            }
            return;
        }

        let tasks = data.data.tasks;
        if (taskFilter === "pending")   tasks = tasks.filter(t => !t.completed);
        if (taskFilter === "completed") tasks = tasks.filter(t => t.completed);

        if (tasks.length === 0) {
            const msg = taskFilter === "all" ? "No tasks yet. Add your first study task!" :
                        taskFilter === "pending" ? "No pending tasks. Great job! 🎉" : "No completed tasks yet.";
            list.innerHTML = `<div class="empty-state"><p>📅</p><p>${msg}</p></div>`;
            return;
        }

        list.innerHTML = "";
        tasks.forEach(task => renderTaskItem(task));
    } catch (e) {
        list.innerHTML = `<div class="empty-state"><p>❌</p><p>Cannot connect to backend.</p></div>`;
    }
}

function renderTaskItem(task) {
    const item = document.createElement("div");
    item.className = "task-item" + (task.completed ? " completed" : "");
    item.innerHTML = `
        <div class="task-info">
            <strong>${escapeHtml(task.name)}</strong>
            <p>📅 ${task.date} at ${task.time}</p>
        </div>
        <div class="task-actions">
            <button class="btn-icon" onclick="toggleTask(${task.id}, ${!task.completed})" title="${task.completed ? "Undo" : "Complete"}">
                ${task.completed ? "↩️" : "✅"}
            </button>
            <button class="btn-icon btn-danger" onclick="deleteTask(${task.id})" title="Delete">🗑️</button>
        </div>`;
    document.getElementById("taskList").appendChild(item);
}

document.getElementById("plannerForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    const name = document.getElementById("taskInput").value.trim();
    const date = document.getElementById("taskDate").value;
    const time = document.getElementById("taskTime").value;
    if (!name || !date || !time) return;

    const btn = this.querySelector("button");
    setLoading(btn, true);

    try {
        const { data, ok } = await apiFetch("/api/tasks", {
            method: "POST",
            body: JSON.stringify({ name, date, time })
        });
        if (ok && data.success) {
            showToast("Task added!", "success");
            this.reset();
            loadTasks();
        } else {
            showToast(data.error || "Could not add task.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend.", "error");
    } finally {
        setLoading(btn, false, "+ Add Task");
    }
});

async function toggleTask(id, completed) {
    try {
        const { data, ok } = await apiFetch(`/api/tasks/${id}`, {
            method: "PUT",
            body: JSON.stringify({ completed })
        });
        if (ok && data.success) {
            loadTasks();
            loadDashboardStats();
        } else {
            showToast(data.error || "Could not update task.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend.", "error");
    }
}

async function deleteTask(id) {
    if (!confirm("Delete this task?")) return;
    try {
        const { data, ok } = await apiFetch(`/api/tasks/${id}`, { method: "DELETE" });
        if (ok && data.success) {
            showToast("Task deleted.", "success");
            loadTasks();
        } else {
            showToast(data.error || "Could not delete task.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend.", "error");
    }
}

// Planner tabs
document.querySelectorAll(".planner-tab").forEach(tab => {
    tab.addEventListener("click", function () {
        document.querySelectorAll(".planner-tab").forEach(t => t.classList.remove("active"));
        this.classList.add("active");
        taskFilter = this.dataset.filter;
        loadTasks();
    });
});


/* =====================================================
   PROGRESS TRACKER
===================================================== */
async function loadProgress() {
    try {
        const { data, ok } = await apiFetch("/api/progress");
        if (!ok) {
            if (data.error && data.error.includes("log in")) {
                document.getElementById("progressPercentage").textContent = "Please login to see progress.";
            }
            return;
        }
        const d = data.data;
        document.getElementById("completedTasks").textContent   = d.completed_tasks;
        document.getElementById("pendingTasks").textContent     = d.pending_tasks;
        document.getElementById("totalQuizzes").textContent     = d.total_quizzes;
        document.getElementById("progressQuizScore").textContent = d.average_score + "%";
        document.getElementById("progressNotes").textContent    = d.notes_count;

        const pct = d.task_completion;
        document.getElementById("progressFill").style.width = pct + "%";
        document.getElementById("progressPercentage").textContent = pct + "% Tasks Completed";
    } catch (e) {
        console.error("Progress load error:", e);
    }
}

document.getElementById("refreshProgress").addEventListener("click", () => {
    loadProgress();
    showToast("Progress refreshed!", "info");
});


/* =====================================================
   PDF ASSISTANT
===================================================== */
let selectedPDFFile = null;

document.getElementById("pdfInput").addEventListener("change", function () {
    const file = this.files[0];
    const nameEl = document.getElementById("pdfFileName");
    if (!file) { selectedPDFFile = null; nameEl.textContent = "No PDF selected."; return; }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
        selectedPDFFile = null;
        this.value = "";
        nameEl.textContent = "⚠️ Please select a valid PDF file.";
        return;
    }
    if (file.size > 10 * 1024 * 1024) {
        selectedPDFFile = null;
        this.value = "";
        nameEl.textContent = "⚠️ File too large (max 10MB).";
        return;
    }
    selectedPDFFile = file;
    nameEl.textContent = `✅ ${file.name} (${(file.size / 1024).toFixed(0)} KB)`;
});

document.getElementById("askPdfButton").addEventListener("click", async function () {
    const question  = document.getElementById("pdfQuestion").value.trim();
    const answerBox = document.getElementById("pdfAnswerBox");
    const answerDiv = document.getElementById("pdfAnswer");

    if (!selectedPDFFile) { showToast("Please upload a PDF first.", "error"); return; }
    if (!question)         { showToast("Please enter a question.", "error"); return; }

    setLoading(this, true);
    answerBox.classList.add("hidden");

    try {
        const formData = new FormData();
        formData.append("pdf", selectedPDFFile);
        formData.append("question", question);

        const res  = await fetch(API + "/api/pdf", {
            method: "POST",
            credentials: "include",
            body: formData
            // No Content-Type header — browser sets it automatically with boundary
        });
        const data = await res.json();

        if (res.ok && data.success) {
            const html = typeof marked !== "undefined"
                ? marked.parse(data.data.answer)
                : data.data.answer.replace(/\n/g, "<br>");
            answerDiv.innerHTML = html;
            answerBox.classList.remove("hidden");
            showToast(`Answer generated from ${data.data.pages} page(s).`, "success");
        } else {
            showToast(data.error || "Could not get answer. Please try again.", "error");
        }
    } catch (e) {
        showToast("Cannot connect to backend. Is Flask running?", "error");
    } finally {
        setLoading(this, false, "Ask AI ➤");
    }
});

// Copy answer
document.getElementById("copyAnswerBtn").addEventListener("click", () => {
    const text = document.getElementById("pdfAnswer").innerText;
    navigator.clipboard.writeText(text).then(() => showToast("Answer copied!", "success"));
});

// Drag and drop for PDF
const dropArea = document.getElementById("pdfDropArea");
["dragenter","dragover"].forEach(e => dropArea.addEventListener(e, ev => { ev.preventDefault(); dropArea.classList.add("drag-over"); }));
["dragleave","drop"].forEach(e => dropArea.addEventListener(e, ev => { ev.preventDefault(); dropArea.classList.remove("drag-over"); }));
dropArea.addEventListener("drop", (ev) => {
    const file = ev.dataTransfer.files[0];
    if (file) {
        const input = document.getElementById("pdfInput");
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        input.files = dataTransfer.files;
        input.dispatchEvent(new Event("change"));
    }
});

// Make editNote and deleteNote globally accessible
window.editNote   = editNote;
window.deleteNote = deleteNote;
window.toggleTask = toggleTask;
window.deleteTask = deleteTask;
