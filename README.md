# Flowly — Collaborative Project & Task Management System

**Flowly** is a full-stack, 3-tier project and task management web application built with **Python (Flask)**, **SQLite**, **HTML5**, **CSS3**, and **Vanilla ES6+ JavaScript**. Designed for agile teams and project tracking, it combines multi-view task workspaces, interactive deadline scheduling, and team messaging in a responsive dark/light interface.

## Key Features

- **Authentication & Session Control:** Login validation backed by salted password hashing (`Werkzeug`) and HTTP-only session cookies.
- **Executive Dashboard:** Live workspace KPI metrics (Total Projects, My Tasks, Completion Rate, Overdue Count) and project progress indicators.
- **Project Portfolio Management:** Create projects and filter across **All**, **Active**, **Completed**, and **On Hold** statuses[cite: 2, 5].
- **Multi-View Task Workspace:** Switch between three synchronized views:
  - **Kanban Board:** Drag-and-drop task cards across `Backlog`, `To Do`, `In Progress`, and `Done` columns with live card counters and inline completion toggles[cite: 2, 3].
  - **List View:** Structured tabular view displaying assignees, priorities (`High`, `Medium`, `Low`), status badges, and due dates[cite: 2].
  - **Timeline View:** Visual Gantt-style horizontal schedule bars across project milestones[cite: 2].
- **Interactive Calendar:** Month and Week views with event creation (`Meeting`, `Deadline`, `Milestone`) and drag-and-drop date rescheduling[cite: 2, 3].
- **Team Collaboration:** Peer-to-peer direct messaging threads, threaded task comments, and a team member directory[cite: 2, 5].
- **Accessibility & UI Customization:** Keyboard shortcuts (`N` to add a task, `?` for shortcut help, `Esc` to close modals), Dark/Light theme switching, and Compact/Comfortable layout density toggles[cite: 2, 3].

## Tech Stack

| Layer | Technologies |

| **Frontend** | HTML5, CSS3 (Custom Properties, Flexbox/Grid), Vanilla JavaScript (ES6+), Lucide Icons, Inter Typography[cite: 2, 4] |

| **Backend** | Python 3, Flask, Werkzeug Security |

| **Database** | SQLite 3 (6-table relational schema with Foreign Key constraints) |

## Project Structure

flowly/

├── app.py              # Flask server, SQLite schema initialization, seed data & REST APIs

├── index.html          # Single-page application shell, workspace views & modals

├── style.css           # Design tokens, dark/light themes & responsive grid layouts

├── script.js           # Client-side state controllers, drag-and-drop & calendar engine

├── requirements.txt    # Python dependencies

└── .gitignore          # Excludes local SQLite DB, venv, and cache files
