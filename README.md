# 🎓 AI StudyMate – Your Personal AI-Powered Study Companion

**AI StudyMate** is an AI-powered smart study assistant designed to make learning easier, smarter, and more productive. It brings multiple study tools together in one platform, helping students organize their learning, understand concepts, generate practice questions, and track their academic progress.

Built using **HTML, CSS, JavaScript, Python Flask, SQLite, and Google Gemini AI**, AI StudyMate aims to provide students with a personalized and interactive learning experience.

---

## ✨ Key Features

### 🤖 1. AI Chatbot
- Interact with an AI-powered study assistant.
- Ask academic questions and get helpful explanations.
- Get assistance with understanding difficult concepts.

### 📝 2. Smart Notes
- Create and manage study notes.
- Organize important learning materials.
- Keep study information accessible in one place.

### 📚 3. Notes Summarizer
- Summarize lengthy study content.
- Extract important information.
- Make revision quicker and easier.

### 🧠 4. AI Quiz Generator
- Generate quizzes using AI.
- Practice concepts and test your knowledge.
- Improve learning through interactive assessments.

### 📅 5. Study Planner
- Organize study tasks and activities.
- Plan your learning schedule.
- Manage academic tasks more effectively.

### 📊 6. Progress Tracker
- Monitor your study progress.
- Track completed tasks and quiz performance.
- Get an overview of your learning activities.

### 📄 7. PDF Assistant
- Upload PDF study materials.
- Ask questions about document content.
- Understand information from your study documents with AI assistance.

### 🔐 8. User Authentication
- User registration and login.
- Personalized user accounts.
- Secure password hashing.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Frontend structure |
| CSS3 | Styling and responsive UI |
| JavaScript | Frontend functionality |
| Python | Backend programming |
| Flask | Backend framework and API development |
| SQLite | Database management |
| Google Gemini AI | AI-powered features |
| Google Gen AI SDK | Gemini API integration |
| Git & GitHub | Version control and project hosting |

---

## 📂 Project Structure

```text
AI-StudyMate/
│
├── index.html
├── style.css
├── script.js
├── auth.js
├── README.md
├── .gitignore
│
└── backend/
    ├── app.py
    ├── requirements.txt
    ├── .gitignore
    ├── .env
    ├── studymate.db
    └── venv/
```

**Note:** The `.env`, database, and virtual environment files are excluded from the GitHub repository for security and project management purposes.

---

## ⚙️ Installation & Setup

Follow these steps to run AI StudyMate on your local machine.

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/AI-StudyMate.git
```

### 2. Navigate to the Project Folder

```bash
cd AI-StudyMate
```

### 3. Set Up the Backend

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate the virtual environment.

**Windows PowerShell:**

```powershell
.\venv\Scripts\Activate.ps1
```

**Windows Command Prompt:**

```cmd
venv\Scripts\activate
```

### 4. Install Dependencies

```bash
pip install -r requirements.txt
```

### 5. Configure Gemini API

Create a `.env` file inside the `backend` directory.

Add your Gemini API configuration:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Replace `your_gemini_api_key` with your own Google Gemini API key.

**Important:** Never upload your `.env` file or expose your API key publicly.

### 6. Run the Backend

From inside the `backend` directory, execute:

```bash
python app.py
```

The Flask backend will start on the local address configured in the application.

### 7. Launch the Frontend

Open the root `index.html` file using VS Code Live Server or your preferred local development server.

Make sure the frontend API configuration points to the running Flask backend.

---

## 🔑 API Configuration

AI StudyMate uses the Google Gemini API to power its AI-based functionalities.

To use these features:

1. Obtain a Gemini API key.
2. Add it to the backend `.env` file.
3. Configure the Gemini model if required.
4. Restart the Flask backend.

---

## 🎯 Project Objectives

- Make AI-powered learning tools accessible through one platform.
- Reduce the time required for studying and revision.
- Help students understand complex academic concepts.
- Encourage active learning through AI-generated quizzes.
- Improve time management with study planning.
- Help students monitor their learning progress.

---

## 🚀 Future Scope

- Enhanced personalized learning recommendations.
- More advanced learning analytics.
- Improved study material organization.
- Additional AI-powered learning tools.
- Enhanced user experience and accessibility.

---

## 👨‍💻 Developed By

**Divyanshu Kashyap**

Student Developer | AI & Web Development Enthusiast

**Project:** AI StudyMate – Your Personal AI-Powered Study Companion

**Technologies:** Python | Flask | JavaScript | SQLite | Google Gemini AI

---

## ⭐ Support

If you find this project interesting or useful, consider giving this repository a ⭐ on GitHub!

**Learn Smarter. Study Better. Achieve More.** 🎓