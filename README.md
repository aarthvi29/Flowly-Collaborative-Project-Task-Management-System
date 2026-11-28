# Flowly — Collaborative Project & Task Management System

**Flowly** is a full-stack, 3-tier project and task management web application built with **Python (Flask)**, **SQLite**, **HTML5**, **CSS3**, and **Vanilla ES6+ JavaScript**. Designed for agile teams and project tracking, it combines multi-view task workspaces, interactive deadline scheduling, and team messaging in a responsive dark/light interface.

---

## Key Features

- **Authentication & Session Control:** Login validation backed by salted password hashing (`Werkzeug`) and HTTP-only session cookies.
- **Executive Dashboard:** Live workspace KPI metrics (Total Projects, My Tasks, Completion Rate, Overdue Count) and project progress indicators.
- **Project Portfolio Management:** Create projects and filter across **All**, **Active**, **Completed**, and **On Hold** statuses.
- **Multi-View Task Workspace:** Switch between three synchronized views:
  - **Kanban Board:** Drag-and-drop task cards across `Backlog`, `To Do`, `In Progress`, and `Done` columns with live card counters and inline completion toggles.
  - **List View:** Structured tabular view displaying assignees, priorities (`High`, `Medium`, `Low`), status badges, and due dates.
  - **Timeline View:** Visual Gantt-style horizontal schedule bars across project milestones.
- **Interactive Calendar:** Month and Week views with event creation (`Meeting`, `Deadline`, `Milestone`) and drag-and-drop date rescheduling.
- **Team Collaboration:** Peer-to-peer direct messaging threads, threaded task comments, and a team member directory.
- **Accessibility & UI Customization:** Keyboard shortcuts (`N` to add a task, `?` for shortcut help, `Esc` to close modals), Dark/Light theme switching, and Compact/Comfortable layout density toggles.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, CSS3 (Custom Properties, Flexbox/Grid), Vanilla JavaScript (ES6+), Lucide Icons, Inter Typography |
| **Backend** | Python 3, Flask, Werkzeug Security |
| **Database** | SQLite 3 (6-table relational schema with Foreign Key constraints) |

---

## Project Structure

```text
Flowly-Collaborative-Project-Task-Management-System/
├── app.py              # Flask server, SQLite schema initialization, seed data & REST APIs
├── index.html          # Single-page application shell, workspace views & modals
├── style.css           # Design tokens, dark/light themes & responsive grid layouts
├── script.js           # Client-side state controllers, drag-and-drop & calendar engine
├── requirements.txt    # Python dependencies
└── .gitignore          # Excludes local SQLite DB, venv, and cache files


```

## Local Setup & Execution

1. **Clone the repository:**
   ```bash
   git clone https://github.com/aarthvigupta/Flowly—Collaborative-Project-Task-Management-System.git
   cd Flowly-Collaborative-Project-Task-Management-System
   ```

2. **Create and activate a virtual environment:**
   ```bash
   python -m venv venv
   # Windows:
   venv\Scripts\activate
   # macOS / Linux:
   source venv/bin/activate
   ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Run the application:**
   ```bash
   python app.py
   ```
   *(The SQLite database `flowly.db` and initial workspace seed data are created automatically on first launch.)*

5. **Open in browser:**  
   Visit `[http://127.0.0.1:5000](http://127.0.0.1:5000)` and log in using the demo account:
   - **Email:** `aarthvi@example.com`
   - **Password:** `flowy123`

---

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Validates credentials and initializes user session |
| `POST` | `/api/auth/logout` | Clears active user session |
| `GET` | `/api/dashboard/stats` | Returns total projects, tasks, completion %, and overdue count |
| `GET / POST` | `/api/projects` | Fetches filtered projects or creates a new project |
| `GET / POST` | `/api/tasks` | Lists tasks by project or creates a validated task |
| `PATCH` | `/api/tasks/<id>/status` | Updates task workflow column status |
| `GET / POST` | `/api/calendar` | Fetches or creates scheduled calendar events |
| `GET / POST` | `/api/messages` | Retrieves or sends direct team messages |
