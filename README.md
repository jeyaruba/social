# SOCIAL — Internal Social Media Platform

**SOCIAL** is a full-stack internal company social networking platform built with **FastAPI**, **SQLite**, and a modern **HTML / CSS / JavaScript** frontend.

---

## Features

1. **User Registration** — Create corporate accounts with real SQLite persistence and PBKDF2-HMAC-SHA256 salted password hashing.
2. **User Login & Logout** — Signed HS256 JWT bearer authentication with server-side token revocation on logout.
3. **User Profile** — View your own or colleagues' profiles, edit profile details (name, department, job title, bio), upload a custom avatar image, and view follower/following lists.
4. **Create & Delete Posts** — Publish text updates with optional image attachments and delete your own posts (or moderate any post as admin).
5. **Like & Comment on Posts** — Toggle likes with live counts and add/delete comments on posts.
6. **News Feed** — Switch between **All Company** and **Following** feeds with pagination.
7. **Search Users** — Instant navbar search dropdown and colleague directory filtering by name, username, department, or job title.
8. **Follow & Unfollow Users** — Follow colleagues from profiles, directory search, or the "People to Follow" sidebar.
9. **Notifications** — Real-time database notifications for likes, comments, and new followers with unread count badge, mark-as-read, and mark-all-as-read.
10. **Admin Dashboard** — Protected administrator console with platform metrics, user management (activate/deactivate, promote/demote admin, delete user), and post moderation.

---

## Project Structure

```text
social/
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── seed_admin.py
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── dependencies.py
│   │   ├── utils/
│   │   │   ├── __init__.py
│   │   │   ├── helpers.py
│   │   │   └── security.py
│   │   └── routers/
│   │       ├── __init__.py
│   │       ├── auth.py
│   │       ├── users.py
│   │       ├── posts.py
│   │       ├── notifications.py
│   │       └── admin.py
│   └── uploads/
│       └── .gitkeep
└── frontend/
    ├── index.html
    ├── login.html
    ├── register.html
    ├── profile.html
    ├── admin.html
    ├── css/
    │   ├── styles.css
    │   ├── auth.css
    │   └── dashboard.css
    └── js/
        ├── api.js
        ├── auth.js
        ├── utils.js
        ├── components.js
        ├── feed.js
        ├── profile.js
        └── admin.js
```

---

## Prerequisites

- **Python 3.10+** (tested on Python 3.12)
- Modern web browser (Chrome, Edge, Firefox, Safari)

---

## Setup & Running Locally

### 1. Start the Backend (FastAPI + SQLite)

Open a terminal in the `backend` folder:

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependencies:

```bash
pip install -r requirements.txt
```

*(Optional)* Create or promote an administrator account so you can access `admin.html`:

```bash
python seed_admin.py --username admin --email admin@social.local --password ChangeMe123!
```

Start the FastAPI server:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The backend API will run at `http://127.0.0.1:8000` (interactive OpenAPI docs available at `http://127.0.0.1:8000/docs`).  
The SQLite database file (`backend/social.db`) is created automatically on startup.

---

### 2. Start the Frontend

Open a second terminal in the `frontend` folder and serve the static files with Python's built-in HTTP server (or VS Code Live Server):

```bash
cd frontend
python -m http.server 3000
```

Now open your browser and visit:

- **Login / Register:** `http://127.0.0.1:3000/login.html`
- **Main Feed:** `http://127.0.0.1:3000/index.html`

> **Note on CORS:** The FastAPI backend is configured in `backend/app/config.py` to allow local development origins on `localhost` and `127.0.0.1` across standard ports (`3000`, `5500`, `8080`, `5173`, etc.). Keep the same hostname (`127.0.0.1` or `localhost`) for both frontend and backend for optimal consistency.

---

## REST API Overview

| Group | Endpoints |
| :--- | :--- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Users** | `GET /api/users/search`, `GET /api/users/suggestions`, `GET /api/users/{id}`, `PUT /api/users/me`, `POST /api/users/me/avatar`, `POST /api/users/{id}/follow`, `GET /api/users/{id}/followers`, `GET /api/users/{id}/following` |
| **Posts** | `GET /api/posts/feed`, `GET /api/posts/user/{id}`, `GET /api/posts/{id}`, `POST /api/posts`, `DELETE /api/posts/{id}`, `POST /api/posts/{id}/like`, `POST /api/posts/{id}/comments`, `DELETE /api/posts/{id}/comments/{comment_id}` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/{id}/read`, `PATCH /api/notifications/read-all` |
| **Admin** | `GET /api/admin/stats`, `GET /api/admin/users`, `PATCH /api/admin/users/{id}`, `DELETE /api/admin/users/{id}`, `GET /api/admin/posts`, `DELETE /api/admin/posts/{id}` |
| **Health** | `GET /api/health` |
