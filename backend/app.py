
# =============================================================
# AI STUDYMATE - COMPLETE FLASK BACKEND
# =============================================================

import os
import json
import sqlite3
import io
import time
import re
from flask import Flask, jsonify, request, session
from flask_cors import CORS
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash
from google import genai

try:
    from pypdf import PdfReader
    PDF_AVAILABLE = True
except ImportError:
    PDF_AVAILABLE = False

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "studymate-demo-secret-2026")
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = False

CORS(app, supports_credentials=True, origins=["*"])

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

gemini_client = None
if GEMINI_API_KEY:
    try:
        gemini_client = genai.Client(api_key=GEMINI_API_KEY)
    except Exception as e:
        print(f"WARNING: Could not create Gemini client: {e}")

DB_PATH = os.path.join(os.path.dirname(__file__), "studymate.db")


# ---- DATABASE ----

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            name        TEXT    NOT NULL,
            email       TEXT    NOT NULL UNIQUE,
            password    TEXT    NOT NULL,
            created_at  TEXT    DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS notes (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL,
            title       TEXT    NOT NULL,
            content     TEXT    NOT NULL,
            subject     TEXT    DEFAULT '',
            created_at  TEXT    DEFAULT (datetime('now')),
            updated_at  TEXT    DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS tasks (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL,
            name        TEXT    NOT NULL,
            date        TEXT    NOT NULL,
            time        TEXT    NOT NULL,
            completed   INTEGER DEFAULT 0,
            created_at  TEXT    DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS quiz_attempts (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL,
            topic       TEXT    NOT NULL,
            difficulty  TEXT    DEFAULT 'medium',
            score       INTEGER NOT NULL,
            total       INTEGER NOT NULL,
            created_at  TEXT    DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
    """)
    # Guest account: allows Notes and Study Planner to work without login.
    # Guest data is shared by visitors who are not signed in on this installation.
    conn.execute("""
        INSERT OR IGNORE INTO users (id, name, email, password)
        VALUES (0, 'Guest', 'guest@studymate.local', 'guest-account')
    """)

    conn.commit()
    conn.close()
    print("Database ready:", DB_PATH)


# ---- GEMINI HELPER WITH RETRY ----

def call_gemini(prompt, retries=3):
    if not gemini_client:
        return None, "Gemini API key is missing. Check your .env file."
    delay = 2
    for attempt in range(1, retries + 1):
        try:
            response = gemini_client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt
            )
            return response.text, None
        except Exception as e:
            err = str(e)
            print(f"Gemini attempt {attempt} failed: {err}")
            is_retry = any(c in err for c in ["503", "429", "overloaded", "timeout"])
            if is_retry and attempt < retries:
                print(f"Retrying in {delay}s...")
                time.sleep(delay)
                delay *= 2
            else:
                if "503" in err or "overloaded" in err.lower():
                    return None, "The AI service is temporarily overloaded. Please wait a moment and try again."
                elif "429" in err or "quota" in err.lower():
                    return None, "AI quota limit reached. Please try again later."
                elif "API key" in err or "auth" in err.lower():
                    return None, "Invalid API key. Please check your .env file."
                else:
                    return None, f"AI error: {err[:200]}"
    return None, "Could not connect to AI after multiple attempts. Please try again."


# ---- HELPERS ----

def ok(data=None, message="Success"):
    r = {"success": True, "message": message}
    if data is not None:
        r["data"] = data
    return jsonify(r)

def err(message, code=400):
    return jsonify({"success": False, "error": message}), code

def uid():
    return session.get("user_id")


# ---- GENERAL ----

@app.route("/")
def home():
    return "AI StudyMate Backend is running!"

@app.route("/api/health")
def health():
    return ok({"gemini": "ready" if gemini_client else "missing key", "pdf": PDF_AVAILABLE, "model": GEMINI_MODEL}, "Backend healthy!")


# ---- AUTH ----

@app.route("/api/auth/register", methods=["POST"])
def register():
    d = request.get_json() or {}
    name     = (d.get("name") or "").strip()
    email    = (d.get("email") or "").strip().lower()
    password = (d.get("password") or "")
    if not name: return err("Full name is required.")
    if not email or "@" not in email: return err("A valid email is required.")
    if len(password) < 8: return err("Password must be at least 8 characters.")
    hashed = generate_password_hash(password)
    try:
        conn = get_db()
        conn.execute("INSERT INTO users (name, email, password) VALUES (?, ?, ?)", (name, email, hashed))
        conn.commit()
        user = conn.execute("SELECT id, name, email FROM users WHERE email = ?", (email,)).fetchone()
        conn.close()
        session["user_id"] = user["id"]
        session["user_name"] = user["name"]
        return ok({"id": user["id"], "name": user["name"], "email": user["email"]}, "Account created!")
    except sqlite3.IntegrityError:
        return err("An account with this email already exists.")
    except Exception as e:
        print("Register error:", e)
        return err("Could not create account.", 500)

@app.route("/api/auth/login", methods=["POST"])
def login():
    d = request.get_json() or {}
    email    = (d.get("email") or "").strip().lower()
    password = (d.get("password") or "")
    if not email or not password: return err("Email and password are required.")
    try:
        conn = get_db()
        user = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        conn.close()
        if not user or not check_password_hash(user["password"], password):
            return err("Incorrect email or password.")
        session["user_id"] = user["id"]
        session["user_name"] = user["name"]
        return ok({"id": user["id"], "name": user["name"], "email": user["email"]}, f"Welcome back, {user['name']}!")
    except Exception as e:
        print("Login error:", e)
        return err("Login failed.", 500)

@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.clear()
    return ok(message="Logged out.")

@app.route("/api/auth/status")
def auth_status():
    user_id = uid()
    if not user_id:
        return ok({"logged_in": False})
    try:
        conn = get_db()
        user = conn.execute("SELECT id, name, email FROM users WHERE id = ?", (user_id,)).fetchone()
        conn.close()
        if not user:
            session.clear()
            return ok({"logged_in": False})
        return ok({"logged_in": True, "user": {"id": user["id"], "name": user["name"], "email": user["email"]}})
    except:
        return ok({"logged_in": False})


# ---- CHATBOT ----

@app.route("/api/chat", methods=["POST"])
def chat():
    d = request.get_json() or {}
    message = (d.get("message") or "").strip()
    if not message: return err("Message cannot be empty.")
    prompt = (
        "You are StudyMate AI, a friendly and knowledgeable academic tutor. "
        "Help students understand concepts clearly and simply. "
        "Explain things step-by-step with examples. Format answers with line breaks for readability.\n\n"
        f"Student question: {message}"
    )
    text, e = call_gemini(prompt)
    if e: return err(e, 503)
    return ok({"reply": text})


# ---- SUMMARIZER ----

@app.route("/api/summarize", methods=["POST"])
def summarize():
    d = request.get_json() or {}
    text = (d.get("text") or "").strip()
    if not text: return err("Please provide text to summarize.")
    if len(text) < 50: return err("Text is too short to summarize.")
    prompt = (
        "You are an expert academic tutor. Summarize these study notes into a clear, concise revision guide.\n"
        "Use bullet points for key points. Highlight key terms. Keep it short and exam-ready.\n\n"
        f"Notes:\n{text[:8000]}\n\nSummary:"
    )
    result, e = call_gemini(prompt)
    if e: return err(e, 503)
    return ok({"summary": result})


# ---- QUIZ ----

@app.route("/api/quiz/generate", methods=["POST"])
def generate_quiz():
    d = request.get_json() or {}
    topic      = (d.get("topic") or "").strip()
    difficulty = (d.get("difficulty") or "medium").lower()
    count      = max(3, min(int(d.get("count", 5)), 10))
    if not topic: return err("Please enter a topic.")
    if difficulty not in ["easy", "medium", "hard"]: difficulty = "medium"

    prompt = f"""Generate exactly {count} multiple-choice questions about "{topic}" at {difficulty} difficulty.
Return ONLY valid JSON (no extra text, no markdown fences):
{{
  "questions": [
    {{
      "question": "Question text?",
      "options": ["A", "B", "C", "D"],
      "answer": 0,
      "explanation": "Why this is correct."
    }}
  ]
}}
Rules: answer is index 0-3. Exactly 4 options per question. Topic: {topic}"""

    text, e = call_gemini(prompt)
    if e: return err(e, 503)

    try:
        clean = re.sub(r"```(?:json)?", "", text).strip().rstrip("`").strip()
        start = clean.find("{")
        end   = clean.rfind("}") + 1
        if start < 0 or end <= 0: raise ValueError("No JSON found")
        data = json.loads(clean[start:end])
        questions = data.get("questions", [])
        valid = []
        for q in questions:
            if (isinstance(q.get("question"), str) and
                isinstance(q.get("options"), list) and len(q["options"]) == 4 and
                isinstance(q.get("answer"), int) and 0 <= q["answer"] <= 3):
                valid.append({"question": q["question"], "options": q["options"],
                              "answer": q["answer"], "explanation": q.get("explanation", "")})
        if not valid: raise ValueError("No valid questions")
        return ok({"questions": valid, "topic": topic, "difficulty": difficulty})
    except Exception as ex:
        print("Quiz parse error:", ex, "\nRaw:", text[:300])
        return err("AI returned unexpected format. Please try again.", 500)

@app.route("/api/quiz/save", methods=["POST"])
def save_quiz():
    user_id = uid()
    if not user_id:
        return ok(message="Quiz noted (login to save permanently).")
    d = request.get_json() or {}
    try:
        conn = get_db()
        conn.execute("INSERT INTO quiz_attempts (user_id, topic, difficulty, score, total) VALUES (?,?,?,?,?)",
                     (user_id, d.get("topic","Unknown"), d.get("difficulty","medium"),
                      int(d.get("score",0)), int(d.get("total",0))))
        conn.commit()
        conn.close()
        return ok(message="Quiz saved!")
    except Exception as e:
        print("Save quiz error:", e)
        return err("Could not save quiz.", 500)


# ---- NOTES ----

@app.route("/api/notes", methods=["GET"])
def get_notes():
    user_id = uid() or 0
    search  = request.args.get("search", "").strip()
    subject = request.args.get("subject", "").strip()
    try:
        conn   = get_db()
        q      = "SELECT * FROM notes WHERE user_id = ?"
        params = [user_id]
        if search:
            q += " AND (title LIKE ? OR content LIKE ?)"
            params += [f"%{search}%", f"%{search}%"]
        if subject:
            q += " AND subject = ?"
            params.append(subject)
        q += " ORDER BY updated_at DESC"
        rows = conn.execute(q, params).fetchall()
        conn.close()
        return ok({"notes": [dict(r) for r in rows]})
    except Exception as e:
        print("Get notes error:", e)
        return err("Could not load notes.", 500)

@app.route("/api/notes", methods=["POST"])
def create_note():
    user_id = uid() or 0
    d = request.get_json() or {}
    title   = (d.get("title") or "").strip()
    content = (d.get("content") or "").strip()
    subject = (d.get("subject") or "").strip()
    if not title: return err("Note title is required.")
    if not content: return err("Note content is required.")
    try:
        conn = get_db()
        cur  = conn.execute("INSERT INTO notes (user_id, title, content, subject) VALUES (?,?,?,?)",
                            (user_id, title, content, subject))
        note = conn.execute("SELECT * FROM notes WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit(); conn.close()
        return ok({"note": dict(note)}, "Note saved!")
    except Exception as e:
        print("Create note error:", e)
        return err("Could not save note.", 500)

@app.route("/api/notes/<int:nid>", methods=["PUT"])
def update_note(nid):
    user_id = uid() or 0
    d = request.get_json() or {}
    title   = (d.get("title") or "").strip()
    content = (d.get("content") or "").strip()
    subject = (d.get("subject") or "").strip()
    if not title or not content: return err("Title and content required.")
    try:
        conn = get_db()
        r = conn.execute(
            "UPDATE notes SET title=?, content=?, subject=?, updated_at=datetime('now') WHERE id=? AND user_id=?",
            (title, content, subject, nid, user_id))
        conn.commit()
        if r.rowcount == 0: conn.close(); return err("Note not found.", 404)
        note = conn.execute("SELECT * FROM notes WHERE id = ?", (nid,)).fetchone()
        conn.close()
        return ok({"note": dict(note)}, "Note updated!")
    except Exception as e:
        print("Update note error:", e)
        return err("Could not update note.", 500)

@app.route("/api/notes/<int:nid>", methods=["DELETE"])
def delete_note(nid):
    user_id = uid() or 0
    try:
        conn = get_db()
        r = conn.execute("DELETE FROM notes WHERE id=? AND user_id=?", (nid, user_id))
        conn.commit(); conn.close()
        if r.rowcount == 0: return err("Note not found.", 404)
        return ok(message="Note deleted.")
    except Exception as e:
        print("Delete note error:", e)
        return err("Could not delete note.", 500)


# ---- TASKS ----

@app.route("/api/tasks", methods=["GET"])
def get_tasks():
    user_id = uid() or 0
    try:
        conn = get_db()
        rows = conn.execute("SELECT * FROM tasks WHERE user_id=? ORDER BY date, time", (user_id,)).fetchall()
        conn.close()
        return ok({"tasks": [dict(r) for r in rows]})
    except Exception as e:
        print("Get tasks error:", e)
        return err("Could not load tasks.", 500)

@app.route("/api/tasks", methods=["POST"])
def create_task():
    user_id = uid() or 0
    d = request.get_json() or {}
    name = (d.get("name") or "").strip()
    date = (d.get("date") or "").strip()
    t    = (d.get("time") or "").strip()
    if not name or not date or not t: return err("Name, date and time required.")
    try:
        conn = get_db()
        cur  = conn.execute("INSERT INTO tasks (user_id, name, date, time) VALUES (?,?,?,?)", (user_id, name, date, t))
        task = conn.execute("SELECT * FROM tasks WHERE id=?", (cur.lastrowid,)).fetchone()
        conn.commit(); conn.close()
        return ok({"task": dict(task)}, "Task added!")
    except Exception as e:
        print("Create task error:", e)
        return err("Could not add task.", 500)

@app.route("/api/tasks/<int:tid>", methods=["PUT"])
def update_task(tid):
    user_id = uid() or 0
    d = request.get_json() or {}
    try:
        conn = get_db()
        if "completed" in d:
            r = conn.execute("UPDATE tasks SET completed=? WHERE id=? AND user_id=?",
                             (1 if d["completed"] else 0, tid, user_id))
        else:
            name = (d.get("name") or "").strip()
            date = (d.get("date") or "").strip()
            t    = (d.get("time") or "").strip()
            if not name or not date or not t: conn.close(); return err("All fields required.")
            r = conn.execute("UPDATE tasks SET name=?, date=?, time=? WHERE id=? AND user_id=?",
                             (name, date, t, tid, user_id))
        conn.commit()
        if r.rowcount == 0: conn.close(); return err("Task not found.", 404)
        task = conn.execute("SELECT * FROM tasks WHERE id=?", (tid,)).fetchone()
        conn.close()
        return ok({"task": dict(task)}, "Task updated!")
    except Exception as e:
        print("Update task error:", e)
        return err("Could not update task.", 500)

@app.route("/api/tasks/<int:tid>", methods=["DELETE"])
def delete_task(tid):
    user_id = uid() or 0
    try:
        conn = get_db()
        r = conn.execute("DELETE FROM tasks WHERE id=? AND user_id=?", (tid, user_id))
        conn.commit(); conn.close()
        if r.rowcount == 0: return err("Task not found.", 404)
        return ok(message="Task deleted.")
    except Exception as e:
        print("Delete task error:", e)
        return err("Could not delete task.", 500)


# ---- PDF ASSISTANT ----

@app.route("/api/pdf", methods=["POST"])
def pdf_question():
    if not PDF_AVAILABLE:
        return err("PDF support not available. Please install pypdf.", 500)
    if "pdf" not in request.files:
        return err("Please upload a PDF file.")
    pdf_file = request.files["pdf"]
    question = (request.form.get("question") or "").strip()
    if not pdf_file or not pdf_file.filename:
        return err("No PDF selected.")
    if not question:
        return err("Please enter a question.")
    if not pdf_file.filename.lower().endswith(".pdf"):
        return err("Only PDF files are supported.")
    try:
        pdf_bytes = pdf_file.read()
        if len(pdf_bytes) > 10 * 1024 * 1024:
            return err("PDF too large (max 10MB).")
        reader   = PdfReader(io.BytesIO(pdf_bytes))
        all_text = ""
        for page in reader.pages:
            pt = page.extract_text()
            if pt: all_text += pt + "\n"
        if not all_text.strip():
            return err("Could not extract text from this PDF. It may be a scanned image PDF.")
    except Exception as e:
        print("PDF read error:", e)
        return err("Could not read PDF. Please check the file is a valid PDF.")

    prompt = (
        "You are a helpful tutor who has read a student's study document. "
        "Based ONLY on the content below, answer the student's question clearly.\n\n"
        f"Document:\n{all_text[:12000]}\n\nQuestion: {question}\n\n"
        "If the answer is not in the document, say so clearly."
    )
    text, e = call_gemini(prompt)
    if e: return err(e, 503)
    return ok({"answer": text, "pages": len(reader.pages)})


# ---- PROGRESS ----

@app.route("/api/progress")
def get_progress():
    # Allow visitors who are not signed in to view Guest progress.
    user_id = uid() or 0
    try:
        conn = get_db()
        tasks   = conn.execute("SELECT completed FROM tasks WHERE user_id=?", (user_id,)).fetchall()
        quizzes = conn.execute("SELECT score, total FROM quiz_attempts WHERE user_id=?", (user_id,)).fetchall()
        notes_count = conn.execute("SELECT COUNT(*) as cnt FROM notes WHERE user_id=?", (user_id,)).fetchone()["cnt"]
        conn.close()
        total_tasks     = len(tasks)
        completed_tasks = sum(1 for t in tasks if t["completed"])
        pending_tasks   = total_tasks - completed_tasks
        task_pct        = round(completed_tasks / total_tasks * 100) if total_tasks else 0
        total_quizzes   = len(quizzes)
        avg_score       = 0
        if total_quizzes:
            pcts      = [q["score"] / q["total"] * 100 for q in quizzes if q["total"] > 0]
            avg_score = round(sum(pcts) / len(pcts)) if pcts else 0
        return ok({
            "total_tasks": total_tasks, "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks, "task_completion": task_pct,
            "total_quizzes": total_quizzes, "average_score": avg_score,
            "notes_count": notes_count
        })
    except Exception as e:
        print("Progress error:", e)
        return err("Could not load progress.", 500)


# ---- STARTUP ----

init_db()

if __name__ == "__main__":
    print("=" * 50)
    print("   AI StudyMate Backend Starting...")
    print(f"   Model: {GEMINI_MODEL}")
    print(f"   PDF support: {PDF_AVAILABLE}")
    print(f"   API key: {'SET' if GEMINI_API_KEY else 'MISSING'}")
    print("=" * 50)
    app.run(debug=True, port=5000)
