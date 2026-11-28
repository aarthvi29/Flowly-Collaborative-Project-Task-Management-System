"""
Flowly - Collaborative Project & Task Management System
Single-file Flask Backend with SQLite database, RESTful APIs, Session Auth,
and complete support for the Flowly frontend.
"""

import os
import sqlite3
from datetime import datetime, date
from functools import wraps
from flask import (
    Flask,
    request,
    jsonify,
    session,
    render_template_string,
    send_from_directory,
    g
)
from werkzeug.security import generate_password_hash, check_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BASE_DIR) if os.path.basename(BASE_DIR).lower() == "reports" else BASE_DIR
DATABASE = os.path.abspath(os.environ.get("FLOWLY_DB", os.path.join(PROJECT_DIR, "flowly.db")))

app = Flask(__name__, static_folder=BASE_DIR, static_url_path="")
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "flowly-secret-key-mca-2026")
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"


# ==========================================
# DATABASE HELPER & SCHEMA DEFINITIONS
# ==========================================

def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON;")
    return g.db


@app.teardown_appcontext
def close_db(error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    """Initializes schema tables and populates default seed data matching the UI."""
    db = get_db()
    cursor = db.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS preferences (
            user_id INTEGER PRIMARY KEY,
            theme_mode TEXT DEFAULT 'dark',
            density_mode TEXT DEFAULT 'compact',
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );
    """)

    # 1. Users Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            user_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            display_name TEXT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'Developer',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    """)

    # 2. Projects Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS projects (
            project_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            tagline TEXT,
            status TEXT CHECK(status IN ('active', 'completed', 'onhold')) DEFAULT 'active',
            progress_pct INTEGER DEFAULT 0,
            budget TEXT,
            due_date TEXT,
            created_by INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
        );
    """)

    # 3. Tasks Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            task_id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER,
            assignee_id INTEGER,
            title TEXT NOT NULL,
            description TEXT,
            priority TEXT CHECK(priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
            status TEXT CHECK(status IN ('backlog', 'todo', 'progress', 'done')) DEFAULT 'todo',
            due_date TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
            FOREIGN KEY (assignee_id) REFERENCES users(user_id) ON DELETE SET NULL
        );
    """)

    # 4. Task Comments Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS task_comments (
            comment_id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_id INTEGER NOT NULL,
            author_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (task_id) REFERENCES tasks(task_id) ON DELETE CASCADE,
            FOREIGN KEY (author_id) REFERENCES users(user_id) ON DELETE CASCADE
        );
    """)

    # 5. Calendar Events Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS calendar_events (
            event_id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            date TEXT NOT NULL,
            time TEXT,
            type TEXT CHECK(type IN ('meeting', 'task', 'milestone')) DEFAULT 'task',
            project TEXT,
            description TEXT,
            user_id INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );
    """)

    # 6. Messages Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            message_id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER NOT NULL,
            receiver_id INTEGER NOT NULL,
            text TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (receiver_id) REFERENCES users(user_id) ON DELETE CASCADE
        );
    """)

    db.commit()

    # Seed Default Data if empty
    cursor.execute("SELECT COUNT(*) FROM users;")
    if cursor.fetchone()[0] == 0:
        seed_initial_data(db)
    else:
        ensure_demo_account(db)


def seed_initial_data(db):
    """Seed user accounts, projects, tasks, calendar entries, and chat conversations."""
    cursor = db.cursor()

    # Users
    users_data = [
        ("Aarthvi Gupta", "Aarthvi", "aarthvi@example.com", generate_password_hash("flowy123"), "Product Manager"),
        ("Rahul Verma", "Rahul", "rahul@example.com", generate_password_hash("flowy123"), "Backend Developer"),
        ("Priya Nair", "Priya", "priya@example.com", generate_password_hash("flowy123"), "UI/UX Designer"),
        ("Karan Mehta", "Karan", "karan@example.com", generate_password_hash("flowy123"), "QA Engineer"),
        ("Neha Sharma", "Neha", "neha@example.com", generate_password_hash("flowy123"), "Project Manager")
    ]
    cursor.executemany("""
        INSERT INTO users (name, display_name, email, password_hash, role)
        VALUES (?, ?, ?, ?, ?);
    """, users_data)

    # Projects
    projects_data = [
        ("Website Redesign", "Brand refresh + conversion improvements", "active", 75, "₹1.8L", "2026-08-30", 1),
        ("Mobile App", "Android & iOS planning sprint", "active", 45, "₹2.4L", "2026-09-12", 1),
        ("HR Dashboard", "People analytics and reporting", "completed", 96, "₹1.1L", "2026-08-28", 1),
        ("Marketing Site", "Demand generation and landing pages", "active", 62, "₹1.3L", "2026-09-05", 1),
        ("E-commerce App", "Shop flow and checkout optimization", "onhold", 31, "₹3.2L", "2026-09-20", 1),
        ("Design System", "Reusable components and tokens", "active", 80, "₹95K", "2026-08-20", 1)
    ]
    cursor.executemany("""
        INSERT INTO projects (name, tagline, status, progress_pct, budget, due_date, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?);
    """, projects_data)

    # Tasks (Website Redesign - Project ID 1)
    tasks_data = [
        (1, 2, "Competitor Analysis", "Benchmark leading UI/UX workflows in task management.", "medium", "backlog", "2026-08-20"),
        (1, 3, "User Research", "Conduct 5 discovery interviews with active students & PMs.", "low", "backlog", "2026-08-21"),
        (1, 3, "Wireframe Design", "Create low-fidelity Figma wireframes for the workspace.", "high", "todo", "2026-08-22"),
        (1, 2, "API Integration", "Integrate backend REST APIs for auth, tasks and calendar.", "high", "progress", "2026-08-25"),
        (1, 4, "Create Style Guide", "Document typography, dark theme palettes, and tokens.", "medium", "todo", "2026-08-23"),
        (1, 1, "Homepage UI", "Develop responsive landing view with Inter typography.", "high", "progress", "2026-08-24"),
        (1, 1, "Database Setup", "Design and persist SQLite schemas with foreign keys.", "medium", "progress", "2026-08-25"),
        (1, 4, "Logo Design", "Deliver vector SVG brand icons and badges.", "low", "done", "2026-08-18"),
        (1, 2, "Project Brief", "Finalize problem scope and deliverable milestones.", "low", "done", "2026-08-15")
    ]
    cursor.executemany("""
        INSERT INTO tasks (project_id, assignee_id, title, description, priority, status, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?);
    """, tasks_data)

    # Task Comments
    comments_data = [
        (4, 3, "Need this API for dashboard.", "2026-08-25 10:15:00"),
        (4, 1, "Working on it.", "2026-08-25 10:45:00")
    ]
    cursor.executemany("""
        INSERT INTO task_comments (task_id, author_id, message, created_at)
        VALUES (?, ?, ?, ?);
    """, comments_data)

    # Calendar Events
    calendar_data = [
        ("API Integration", "2026-10-06", "10:00", "task", "Website Redesign", "Connect authentication and dashboard endpoints.", 1),
        ("Sprint planning", "2026-10-08", "09:30", "meeting", "Mobile App", "Agree sprint goals and assign the next set of tasks.", 1),
        ("UI Review", "2026-10-14", "14:00", "meeting", "Website Redesign", "Review the updated homepage and collect design feedback.", 1),
        ("Testing phase", "2026-10-20", "", "milestone", "E-commerce App", "Start end-to-end testing for the checkout flow.", 1),
        ("Release readiness", "2026-10-22", "16:00", "task", "Marketing Site", "Confirm launch checklist and final approvals.", 1),
        ("Team retrospective", "2026-10-26", "11:00", "meeting", "Flowly Team", "Share what went well and identify improvements.", 1)
    ]
    cursor.executemany("""
        INSERT INTO calendar_events (title, date, time, type, project, description, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?);
    """, calendar_data)

    # Chat Messages (Between Aarthvi and team)
    messages_data = [
        (2, 1, "Hey, how's the API integration going?"),
        (1, 2, "Working on the authentication module."),
        (2, 1, "Great! Let me know if you need anything."),
        (3, 1, "The latest homepage mockups are ready for review."),
        (1, 3, "Thanks! I will take a look this afternoon."),
        (4, 1, "Checkout testing is underway. I will share results soon."),
        (5, 1, "Please share your priorities for the next sprint.")
    ]
    cursor.executemany("""
        INSERT INTO messages (sender_id, receiver_id, text)
        VALUES (?, ?, ?);
    """, messages_data)

    db.commit()


def ensure_demo_account(db):
    demo_email = "aarthvi@example.com"
    existing_user = db.execute(
        "SELECT user_id FROM users WHERE email = ? COLLATE NOCASE;",
        (demo_email,)
    ).fetchone()
    if existing_user:
        return

    db.execute("""
        INSERT INTO users (name, display_name, email, password_hash, role)
        VALUES (?, ?, ?, ?, ?);
    """, (
        "Aarthvi Gupta",
        "Aarthvi",
        demo_email,
        generate_password_hash("flowy123"),
        "Product Manager"
    ))
    db.commit()


@app.before_request
def ensure_database_initialized():
    if not app.extensions.get("flowly_db_initialized"):
        init_db()
        app.extensions["flowly_db_initialized"] = True


# ==========================================
# AUTHENTICATION & ACCESS DECORATORS
# ==========================================

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Unauthorized. Please login to access this resource."}), 401
        return f(*args, **kwargs)
    return decorated_function


# ==========================================
# FRONTEND ENTRY ROUTE
# ==========================================

@app.route("/")
def index():
    """Serve the frontend next to this Flask application."""
    index_path = os.path.join(BASE_DIR, "index.html")
    if os.path.isfile(index_path):
        return send_from_directory(BASE_DIR, "index.html")
    return jsonify({"message": "Flowly API Server Running. Place index.html alongside app.py."})


# ==========================================
# AUTHENTICATION APIs
# ==========================================

@app.route("/api/auth/login", methods=["POST"])
def api_login():
    data = request.get_json() or {}
    email = data.get("email", "").strip()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    db = get_db()
    user = db.execute(
        "SELECT * FROM users WHERE email = ? COLLATE NOCASE;",
        (email,)
    ).fetchone()

    if user and check_password_hash(user["password_hash"], password):
        session["user_id"] = user["user_id"]
        session["user_name"] = user["name"]
        session["user_email"] = user["email"]
        session["user_role"] = user["role"]
        return jsonify({
            "message": "Login successful",
            "user": {
                "id": user["user_id"],
                "name": user["name"],
                "display_name": user["display_name"],
                "email": user["email"],
                "role": user["role"]
            }
        }), 200

    return jsonify({"error": "Invalid email or password. Try aarthvi@example.com / flowy123"}), 401


@app.route("/api/auth/logout", methods=["POST"])
def api_logout():
    session.clear()
    return jsonify({"message": "Logged out successfully"}), 200


@app.route("/api/auth/me", methods=["GET"])
def api_current_user():
    if "user_id" not in session:
        return jsonify({"authenticated": False}), 200

    db = get_db()
    user = db.execute("SELECT user_id, name, display_name, email, role FROM users WHERE user_id = ?;", (session["user_id"],)).fetchone()
    if not user:
        session.clear()
        return jsonify({"authenticated": False}), 200

    return jsonify({
        "authenticated": True,
        "user": dict(user)
    }), 200


# ==========================================
# DASHBOARD & ANALYTICS APIs
# ==========================================

@app.route("/api/dashboard/stats", methods=["GET"])
def get_dashboard_stats():
    db = get_db()

    total_projects = db.execute("SELECT COUNT(*) FROM projects;").fetchone()[0]
    total_tasks = db.execute("SELECT COUNT(*) FROM tasks;").fetchone()[0]
    completed_tasks = db.execute("SELECT COUNT(*) FROM tasks WHERE status = 'done';").fetchone()[0]
    overdue_tasks = db.execute(
        "SELECT COUNT(*) FROM tasks WHERE due_date < date('now') AND status != 'done';"
    ).fetchone()[0]

    completion_rate = round((completed_tasks / total_tasks * 100), 1) if total_tasks > 0 else 0

    return jsonify({
        "total_projects": total_projects,
        "total_tasks": total_tasks,
        "completion_rate": f"{int(completion_rate)}%",
        "overdue_tasks": overdue_tasks
    }), 200


@app.route("/api/assistant/chat", methods=["POST"])
@login_required
def chat_with_assistant():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return jsonify({"error": "A message is required."}), 400
    message = data.get("message")
    if not isinstance(message, str) or not message.strip():
        return jsonify({"error": "Enter a question for the assistant."}), 400
    question = message.strip()
    if len(question) > 500:
        return jsonify({"error": "Questions must be 500 characters or fewer."}), 400

    db = get_db()
    projects = [
        dict(row) for row in db.execute(
            "SELECT * FROM projects ORDER BY project_id DESC;"
        ).fetchall()
    ]
    tasks = [
        dict(row) for row in db.execute("""
            SELECT t.*, p.name AS project_name
            FROM tasks t
            LEFT JOIN projects p ON p.project_id = t.project_id
            ORDER BY
                CASE WHEN t.due_date < date('now') AND t.status != 'done' THEN 0 ELSE 1 END,
                CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
                t.due_date ASC;
        """).fetchall()
    ]

    normalized_question = question.lower()
    unfinished_tasks = [task for task in tasks if task["status"] != "done"]
    overdue_tasks = [
        task for task in unfinished_tasks
        if task["due_date"] and task["due_date"] < date.today().isoformat()
    ]
    selected_project = next(
        (project for project in projects if project["name"].lower() in normalized_question),
        None
    )
    question_words = set(
        normalized_question.replace("?", "").replace("!", "").replace(",", "").replace(".", "").split()
    )

    def format_task(task):
        details = [task["title"]]
        if task["project_name"]:
            details.append(task["project_name"])
        details.append(task["status"].replace("_", " ").title())
        details.append(task["priority"].title() + " priority")
        if task["due_date"]:
            details.append("due " + task["due_date"])
        return " — ".join((details[0], ", ".join(details[1:])))

    greetings = {"hi", "hello", "hey", "thanks", "thank"}
    if question_words and question_words <= greetings | {"you", "there"} and question_words.intersection(greetings):
        response = (
            "Hi! I can help you with your Flowly projects, tasks, priorities, and blockers. "
            "What would you like to know?"
        )
    elif selected_project:
        project_tasks = [
            task for task in tasks if task["project_id"] == selected_project["project_id"]
        ]
        project_open_tasks = [task for task in project_tasks if task["status"] != "done"]
        project_overdue = [
            task for task in project_open_tasks
            if task["due_date"] and task["due_date"] < date.today().isoformat()
        ]
        project_status = selected_project["status"].replace("onhold", "on hold").title()
        response_parts = [
            f'{selected_project["name"]} is {project_status.lower()} '
            f'and {selected_project["progress_pct"]}% complete. '
            f'It has {len(project_tasks)} task(s), with {len(project_open_tasks)} still open '
            f'and {len(project_overdue)} overdue.'
        ]
        if selected_project["due_date"]:
            response_parts.append("The project due date is " + selected_project["due_date"] + ".")
        if project_open_tasks:
            response_parts.append(
                "Open tasks: " + "; ".join(format_task(task) for task in project_open_tasks[:5]) + "."
            )
        elif project_tasks:
            response_parts.append("All of its tasks are complete.")
        else:
            response_parts.append("There are no tasks recorded for this project yet.")
        response = " ".join(response_parts)
    elif question_words.intersection({"blocked", "blocker", "blockers"}):
        if overdue_tasks:
            response = (
                "Flowly does not track blocker labels yet, but these overdue open tasks may need "
                "attention: " + "; ".join(format_task(task) for task in overdue_tasks[:5]) + "."
            )
        else:
            response = (
                "Flowly does not track blocker labels yet, and there are no overdue open tasks "
                "flagged as potential blockers."
            )
    elif question_words.intersection({"priority", "priorities", "next", "overdue", "late"}):
        if overdue_tasks:
            response = (
                f"There {'is' if len(overdue_tasks) == 1 else 'are'} {len(overdue_tasks)} overdue "
                "open task(s). Start with: "
                + "; ".join(format_task(task) for task in overdue_tasks[:5])
                + "."
            )
        elif unfinished_tasks:
            response = (
                "There are no overdue open tasks. A good next step is: "
                + "; ".join(format_task(task) for task in unfinished_tasks[:5])
                + "."
            )
        else:
            response = "There are no open tasks right now. All recorded tasks are complete."
    elif question_words.intersection({"project", "projects", "portfolio", "summary", "summarize", "overview", "progress", "status"}):
        if projects:
            project_list = "; ".join(
                f'{project["name"]} ({project["status"].replace("onhold", "on hold")}, '
                f'{project["progress_pct"]}% complete)'
                for project in projects
            )
            response = (
                f"You have {len(projects)} project(s) and {len(unfinished_tasks)} open task(s). "
                "Projects: " + project_list + "."
            )
        else:
            response = "There are no projects in Flowly yet."
    elif question_words.intersection({"task", "tasks", "todo", "todos", "work"}):
        response = (
            f"There are {len(tasks)} task(s) in total: {len(unfinished_tasks)} open and "
            f"{len(tasks) - len(unfinished_tasks)} completed."
        )
        if unfinished_tasks:
            response += " Open tasks to review: " + "; ".join(
                format_task(task) for task in unfinished_tasks[:5]
            ) + "."
    else:
        response = (
            "I can answer questions using the project and task information saved in Flowly. "
            "Try asking about project progress, open tasks, overdue work, or what to prioritize next."
        )

    return jsonify({"response": response}), 200


# ==========================================
# PROJECTS APIs
# ==========================================

@app.route("/api/projects", methods=["GET"])
def get_projects():
    status_filter = request.args.get("status")
    db = get_db()

    if status_filter and status_filter in ["active", "completed", "onhold"]:
        rows = db.execute("SELECT * FROM projects WHERE status = ? ORDER BY project_id DESC;", (status_filter,)).fetchall()
    else:
        rows = db.execute("SELECT * FROM projects ORDER BY project_id DESC;").fetchall()

    projects = [dict(row) for row in rows]
    return jsonify({"projects": projects}), 200


@app.route("/api/projects", methods=["POST"])
@login_required
def create_project():
    data = request.get_json() or {}
    name = (data.get("name") or "").strip()
    tagline = (data.get("tagline") or "").strip()
    budget = (data.get("budget") or "").strip()
    due_date = (data.get("due_date") or "").strip()

    if not name:
        return jsonify({"error": "Project name is required."}), 400

    db = get_db()
    cursor = db.cursor()
    cursor.execute("""
        INSERT INTO projects (name, tagline, status, progress_pct, budget, due_date, created_by)
        VALUES (?, ?, 'active', 0, ?, ?, ?);
    """, (name, tagline, budget or "₹1.0L", due_date or "2026-10-30", session.get("user_id")))
    db.commit()

    new_id = cursor.lastrowid
    new_project = db.execute("SELECT * FROM projects WHERE project_id = ?;", (new_id,)).fetchone()
    return jsonify({"message": "Project created", "project": dict(new_project)}), 201


@app.route("/api/projects/<int:project_id>", methods=["DELETE"])
@login_required
def delete_project(project_id):
    db = get_db()
    cursor = db.execute("DELETE FROM projects WHERE project_id = ?;", (project_id,))
    if cursor.rowcount == 0:
        return jsonify({"error": "Project not found."}), 404

    db.commit()
    return jsonify({"message": "Project deleted."}), 200


# ==========================================
# TASKS APIs
# ==========================================

@app.route("/api/tasks", methods=["GET"])
def get_tasks():
    project_id = request.args.get("project_id", 1)
    db = get_db()

    query = """
        SELECT t.*, u.display_name AS assignee_name
        FROM tasks t
        LEFT JOIN users u ON t.assignee_id = u.user_id
        WHERE t.project_id = ?
        ORDER BY t.task_id ASC;
    """
    rows = db.execute(query, (project_id,)).fetchall()
    tasks = [dict(row) for row in rows]
    return jsonify({"tasks": tasks}), 200


@app.route("/api/tasks", methods=["POST"])
@login_required
def create_task():
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    priority = (data.get("priority") or "medium").lower()
    assignee_name = data.get("assignee")
    project_id = data.get("project_id", 1)

    # Validation
    if not title:
        return jsonify({"error": "Task name is required."}), 400

    if priority not in ["low", "medium", "high"]:
        priority = "medium"

    db = get_db()
    # Resolve assignee_id by display_name or fallback to current user
    assignee_id = session.get("user_id")
    if assignee_name:
        user_row = db.execute("SELECT user_id FROM users WHERE display_name = ? COLLATE NOCASE;", (assignee_name,)).fetchone()
        if user_row:
            assignee_id = user_row["user_id"]

    cursor = db.cursor()
    cursor.execute("""
        INSERT INTO tasks (project_id, assignee_id, title, priority, status, due_date)
        VALUES (?, ?, ?, ?, 'todo', date('now', '+7 day'));
    """, (project_id, assignee_id, title, priority))
    db.commit()

    new_id = cursor.lastrowid
    created = db.execute("""
        SELECT t.*, u.display_name AS assignee_name
        FROM tasks t
        LEFT JOIN users u ON t.assignee_id = u.user_id
        WHERE t.task_id = ?;
    """, (new_id,)).fetchone()

    return jsonify({"message": "Task created successfully", "task": dict(created)}), 201


@app.route("/api/tasks/<int:task_id>/status", methods=["PATCH"])
def update_task_status(task_id):
    data = request.get_json() or {}
    new_status = (data.get("status") or "").lower()

    if new_status not in ["backlog", "todo", "progress", "done"]:
        return jsonify({"error": "Invalid task status."}), 400

    db = get_db()
    db.execute("UPDATE tasks SET status = ? WHERE task_id = ?;", (new_status, task_id))
    db.commit()

    return jsonify({"message": "Status updated successfully", "task_id": task_id, "status": new_status}), 200


# ==========================================
# CALENDAR APIs
# ==========================================

@app.route("/api/calendar", methods=["GET"])
def get_calendar_events():
    db = get_db()
    rows = db.execute("SELECT * FROM calendar_events ORDER BY date ASC, time ASC;").fetchall()
    events = [dict(row) for row in rows]
    return jsonify({"events": events}), 200


@app.route("/api/calendar", methods=["POST"])
@login_required
def create_calendar_event():
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    event_date = (data.get("date") or "").strip()
    event_time = (data.get("time") or "").strip()
    event_type = (data.get("type") or "task").lower()
    project = (data.get("project") or "").strip()
    description = (data.get("description") or "").strip()

    if not title or not event_date:
        return jsonify({"error": "Event title and date are required."}), 400

    if event_type not in ["meeting", "task", "milestone"]:
        event_type = "task"

    db = get_db()
    cursor = db.cursor()
    cursor.execute("""
        INSERT INTO calendar_events (title, date, time, type, project, description, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?);
    """, (title, event_date, event_time, event_type, project, description, session.get("user_id")))
    db.commit()

    return jsonify({"message": "Calendar event added", "event_id": cursor.lastrowid}), 201


@app.route("/api/calendar/<int:event_id>", methods=["DELETE"])
@login_required
def delete_calendar_event(event_id):
    cursor = get_db().execute("DELETE FROM calendar_events WHERE event_id = ?;", (event_id,))
    get_db().commit()
    if cursor.rowcount == 0:
        return jsonify({"error": "Calendar event not found."}), 404
    return jsonify({"message": "Calendar event deleted"}), 200


@app.route("/api/calendar/<int:event_id>", methods=["PATCH"])
@login_required
def update_calendar_event(event_id):
    data = request.get_json() or {}
    event_date = (data.get("date") or "").strip()
    if not event_date:
        return jsonify({"error": "Event date is required."}), 400

    cursor = get_db().execute(
        "UPDATE calendar_events SET date = ? WHERE event_id = ?;",
        (event_date, event_id)
    )
    get_db().commit()
    if cursor.rowcount == 0:
        return jsonify({"error": "Calendar event not found."}), 404
    return jsonify({"message": "Calendar event updated", "event_id": event_id, "date": event_date}), 200


# ==========================================
# MESSAGES / CHAT APIs
# ==========================================

@app.route("/api/messages/<recipient_name>", methods=["GET"])
def get_messages(recipient_name):
    db = get_db()
    recipient = db.execute("SELECT user_id FROM users WHERE display_name = ? COLLATE NOCASE;", (recipient_name,)).fetchone()
    if not recipient:
        return jsonify({"messages": []}), 200

    current_uid = session.get("user_id", 1)  # Fallback demo uid = 1 (Aarthvi)
    other_uid = recipient["user_id"]

    query = """
        SELECT m.*, 
               CASE WHEN m.sender_id = ? THEN 'me' ELSE 'other' END as sender
        FROM messages m
        WHERE (m.sender_id = ? AND m.receiver_id = ?)
           OR (m.sender_id = ? AND m.receiver_id = ?)
        ORDER BY m.created_at ASC;
    """
    rows = db.execute(query, (current_uid, current_uid, other_uid, other_uid, current_uid)).fetchall()
    return jsonify({"messages": [dict(r) for r in rows]}), 200


@app.route("/api/messages", methods=["POST"])
def post_message():
    data = request.get_json() or {}
    recipient_name = data.get("recipient")
    text = (data.get("text") or "").strip()

    if not recipient_name or not text:
        return jsonify({"error": "Recipient and message text required."}), 400

    db = get_db()
    recipient = db.execute("SELECT user_id FROM users WHERE display_name = ? COLLATE NOCASE;", (recipient_name,)).fetchone()
    if not recipient:
        return jsonify({"error": "Recipient user not found."}), 404

    current_uid = session.get("user_id", 1)
    cursor = db.cursor()
    cursor.execute("""
        INSERT INTO messages (sender_id, receiver_id, text)
        VALUES (?, ?, ?);
    """, (current_uid, recipient["user_id"], text))
    db.commit()

    return jsonify({"message": "Sent", "id": cursor.lastrowid}), 201


# ==========================================
# TEAM DIRECTORY API
# ==========================================


@app.route("/api/preferences", methods=["GET"])
@login_required
def get_preferences():
    row = get_db().execute(
        "SELECT theme_mode, density_mode FROM preferences WHERE user_id = ?;",
        (session["user_id"],)
    ).fetchone()
    if not row:
        return jsonify({"theme_mode": "dark", "density_mode": "compact"}), 200
    return jsonify(dict(row)), 200


@app.route("/api/preferences", methods=["PUT"])
@login_required
def update_preferences():
    data = request.get_json() or {}
    db = get_db()
    existing = db.execute(
        "SELECT theme_mode, density_mode FROM preferences WHERE user_id = ?;",
        (session["user_id"],)
    ).fetchone()
    theme_mode = data.get("theme_mode", existing["theme_mode"] if existing else "dark")
    density_mode = data.get("density_mode", existing["density_mode"] if existing else "compact")
    if theme_mode not in ["dark", "light", "system"]:
        theme_mode = "dark"
    if density_mode not in ["comfortable", "compact"]:
        density_mode = "compact"

    db.execute("""
        INSERT INTO preferences (user_id, theme_mode, density_mode)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            theme_mode = excluded.theme_mode,
            density_mode = excluded.density_mode;
    """, (session["user_id"], theme_mode, density_mode))
    db.commit()
    return jsonify({"theme_mode": theme_mode, "density_mode": density_mode}), 200

@app.route("/api/team", methods=["GET"])
def get_team_members():
    db = get_db()
    rows = db.execute("""
        SELECT u.user_id, u.name, u.display_name, u.role, u.email,
               (SELECT COUNT(*) FROM projects) AS projects_count,
               (SELECT COUNT(*) FROM tasks WHERE assignee_id = u.user_id) AS tasks_count
        FROM users u;
    """).fetchall()
    return jsonify({"team": [dict(r) for r in rows]}), 200


# ==========================================
# APP ENTRY POINT
# ==========================================

if __name__ == "__main__":
    with app.app_context():
        init_db()
    app.extensions["flowly_db_initialized"] = True
    print("==================================================")
    print(" Flowly Backend running on http://127.0.0.1:5000")
    print(" SQLite Database initialized successfully.")
    print(" SQLite Database file: " + DATABASE)
    print(" Demo credentials: aarthvi@example.com / flowy123")
    print("==================================================")
    app.run(host="0.0.0.0", port=5000, debug=True)