# Company Activity Tracker

Full-stack Company Activity Tracker built with Node.js, Apollo Server, GraphQL over Server-Sent Events (SSE), MongoDB/Mongoose, and React + Vite.

## 1. Project Overview

The Activity Tracker enables administrators to provision employee accounts, assign and monitor tasks, and track daily work logs while giving employees a focused portal to manage assigned tasks and record daily work—with real-time updates delivered over HTTP Server-Sent Events (SSE).

## 2. Technology Stack

- **Backend**: Node.js (built-in `http` module, no Express), Apollo Server v5, GraphQL (`graphql`, `graphql-tag`, `@graphql-tools/schema`), `graphql-sse`, `graphql-subscriptions`
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (`jsonwebtoken`) + password hashing (`bcryptjs`)
- **Frontend**: React 18, Vite 6, Apollo Client v3, `graphql-sse`, React Router DOM v6, CSS

## 3. Features

- **Role-Based Authentication**: JWT login stored in `sessionStorage` with automatic session validation (`me` query) and inactive-account rejection.
- **Admin Dashboard**: Live statistics (`Total Employees`, `Total Tasks`, `Pending Tasks`, `Completed Tasks`), Daily Work Summary (`workDate`-based), and Recent Activity feed.
- **Employee Dashboard**: Live employee-scoped task counts (`My Total Tasks`, `Pending`, `In Progress`, `Completed`), Daily Work Summary, and Recent Activity.
- **Employee Management** (Admin only): Searchable employee directory (`END_USER` accounts) and validated employee creation modal.
- **Task Management**: Admin task assignment to active employees, employee self-assigned task creation, status updates (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `ON_HOLD`), filters, and search.
- **Daily Work Management**: Daily work entry logging (optional linked task belonging to the target employee; no `hoursSpent` field), date/employee/task filters, and search.
- **Live Updates (SSE)**: Real-time `activityUpdated` GraphQL subscriptions over `/graphql/stream` with backend role/ownership filtering.

## 4. Folder Structure

```text
Activity_tracker/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   ├── server.js
│   ├── config/
│   │   └── database.js
│   ├── graphql/
│   │   ├── auth.js
│   │   ├── pubsub.js
│   │   ├── resolvers.js
│   │   ├── schema.js
│   │   └── typeDefs.js
│   ├── models/
│   │   ├── DailyWorkEntry.js
│   │   ├── Task.js
│   │   └── User.js
│   └── scripts/
│       └── createAdmin.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vercel.json
    ├── vite.config.js
    ├── public/
    │   └── _redirects
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── apollo/
        │   ├── client.js
        │   └── sseClient.js
        ├── components/
        │   ├── CreateDailyWorkEntryModal.jsx
        │   ├── CreateEmployeeModal.jsx
        │   ├── CreateTaskModal.jsx
        │   ├── DashboardWidgets.jsx
        │   ├── Navbar.jsx
        │   ├── ProtectedRoute.jsx
        │   └── Sidebar.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── graphql/
        │   ├── mutations.js
        │   ├── queries.js
        │   └── subscriptions.js
        ├── hooks/
        │   └── useActivitySubscription.js
        ├── layouts/
        │   ├── AdminLayout.jsx
        │   ├── DashboardLayout.jsx
        │   └── EmployeeLayout.jsx
        ├── pages/
        │   ├── AdminDashboard.jsx
        │   ├── DailyWork.jsx
        │   ├── EmployeeDashboard.jsx
        │   ├── Employees.jsx
        │   ├── Login.jsx
        │   ├── Profile.jsx
        │   └── Tasks.jsx
        ├── styles/
        │   ├── dashboard.css
        │   └── global.css
        └── utils/
            └── dashboardHelpers.js
```

## 5. Prerequisites

- **Node.js**: v18+ (tested on Node.js v24)
- **npm**: v9+
- **MongoDB**: Local MongoDB Community Server or MongoDB Atlas cluster

## 6. Local Installation

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

## 7. Backend Setup

1. Copy `backend/.env.example` to `backend/.env` and configure values.
2. Ensure MongoDB is running and `MONGODB_URI` points to your database.
3. Seed the initial `ADMIN` account (one-time setup):

```bash
cd backend
npm run seed:admin
```

Default seeded admin credentials (for local development only—change immediately in production):
- **Email**: `admin@activitytracker.com`
- **Password**: `Admin@12345`

4. Start the backend server:

```bash
cd backend
npm start
```

## 8. Frontend Setup

1. Copy `frontend/.env.example` to `frontend/.env` (optional locally since defaults point to `http://localhost:4000/graphql` and `http://localhost:4000/graphql/stream`).
2. Start the Vite development server:

```bash
cd frontend
npm run dev
```

3. Build for production:

```bash
cd frontend
npm run build
```

## 9. MongoDB Configuration

Collections managed by Mongoose:
- `users`: Unique index on `email`, index on `role`, `password` excluded by default (`select: false`).
- `tasks`: Indexes on `assignedTo`, `createdBy`, and `status`.
- `dailyworkentries`: Compound index `{ userId: 1, workDate: -1 }` and index on `taskId`.

For production, use a **MongoDB Atlas** cluster:
1. Create a dedicated database user with read/write access on the application database.
2. Restrict IP Network Access to your backend hosting egress IPs.
3. Set `MONGODB_URI` to your `mongodb+srv://...` connection string in your host's secret environment settings.

## 10. Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example |
|---|---|---|
| `NODE_ENV` | Runtime mode (`development` or `production`) | `production` |
| `PORT` | HTTP server port | `4000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/activity_tracker` |
| `JWT_SECRET` | Strong random signing secret | `<64-char hex secret>` |
| `JWT_EXPIRES_IN` | Token lifetime | `1d` |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated | `https://your-frontend.example.com` |

### Frontend (`frontend/.env`)

| Variable | Description | Example |
|---|---|---|
| `VITE_GRAPHQL_URL` | Backend GraphQL HTTP endpoint | `https://your-backend.example.com/graphql` |
| `VITE_SSE_URL` | Backend GraphQL SSE stream endpoint | `https://your-backend.example.com/graphql/stream` |

## 11. GraphQL Endpoint

- **URL**: `/graphql` (`POST` / `GET`)
- **Health check**: `GET /health`
- **Queries**: `me`, `users`, `tasks(status, assignedTo)`, `dailyWorkEntries(userId, taskId, workDate)`
- **Mutations**: `login`, `createEmployee`, `createTask`, `updateTaskStatus`, `createDailyWorkEntry`
- **Production hardening**: GraphQL introspection is disabled when `NODE_ENV=production`, and internal error details are masked.

## 12. SSE Subscription Endpoint

- **URL**: `/graphql/stream` (GraphQL over Server-Sent Events protocol via `graphql-sse`)
- **Subscription**: `activityUpdated` (`EMPLOYEE_CREATED`, `TASK_CREATED`, `TASK_STATUS_UPDATED`, `DAILY_WORK_CREATED`)
- **Transport**: Distinct connections mode (`Accept: text/event-stream`), 12s keep-alive pings, socket timeout disabled (`requestTimeout = 0`) for long-lived streams, and automatic cleanup on disconnect.

## 13. Authentication Workflow

1. User submits email and password to the `login` GraphQL mutation.
2. Backend validates credentials (`bcryptjs.compare`) and confirms `status === "ACTIVE"`, returning a signed JWT (`token`) and `user` object (never `password`).
3. Frontend validates `user.status === "ACTIVE"`, stores `token` and `user` in `sessionStorage`, and attaches `Authorization: Bearer <token>` on both Apollo HTTP requests and `graphql-sse` stream requests (never in URL query params).
4. On reload, `AuthContext` verifies the stored token via `me`. On `UNAUTHENTICATED` or logout, `sessionStorage` is cleared, Apollo cache is cleared, and the SSE client is disposed.

## 14. User Roles and Permissions

- **`ADMIN`**:
  - View all active/inactive users (`users`), create `END_USER` accounts (`createEmployee`).
  - View/filter all tasks, create tasks assigned to active `END_USER` accounts, update any task's status.
  - View/filter all daily work entries, submit daily work entries on behalf of active `END_USER` accounts.
  - Receive all `activityUpdated` SSE events.
- **`END_USER`**:
  - View and update status only for tasks assigned to themselves; create tasks only assigned to themselves.
  - View and create daily work entries only for themselves (optional `taskId` must belong to them).
  - Receive only `TASK_CREATED`, `TASK_STATUS_UPDATED`, and `DAILY_WORK_CREATED` SSE events targeted at their own `userId` (never `EMPLOYEE_CREATED` or other employees' events).

## 15. Testing Instructions

1. Start MongoDB, seed the initial admin (`npm run seed:admin` in `backend/`), and start the backend (`npm start` in `backend/`).
2. Start the frontend (`npm run dev` in `frontend/`).
3. Open two browser sessions (e.g., regular window for `ADMIN`, incognito window for an `END_USER` created in Employee Management):
   - Verify role-based redirects, invalid credential handling, and cross-role route protection.
   - Verify creating employees, assigning tasks, updating task statuses, and submitting daily work entries update both sessions live via SSE without refreshing.
   - Verify `Logout` closes the SSE connection (`Network` tab) and clears `sessionStorage`.

## 16. Production Deployment Instructions

### Backend (Persistent Node.js Hosting: Render, Railway, Fly.io, or VPS)
> **Note**: Do **not** deploy the backend to short-lived serverless functions that terminate streaming responses. Use a persistent Node.js host supporting HTTP response streaming.
1. Set root/working directory to `backend/`.
2. Set build command: `npm install`.
3. Set start command: `npm start`.
4. Configure `NODE_ENV=production`, `PORT`, `MONGODB_URI` (MongoDB Atlas), `JWT_SECRET`, `JWT_EXPIRES_IN`, and `FRONTEND_URL` (your deployed frontend URL).
5. Run `npm run seed:admin` once against the production database (or seed with a strong `ADMIN_SEED_PASSWORD` env var and delete/rotate after first login).
6. Note: Single-instance `PubSub` is in-memory; scale to 1 instance unless migrating `backend/graphql/pubsub.js` to Redis Pub/Sub.

### Frontend (Vercel, Netlify, Cloudflare Pages, or Render Static)
1. Set root directory to `frontend/`.
2. Set build command: `npm run build` and output directory: `dist`.
3. Configure `VITE_GRAPHQL_URL` and `VITE_SSE_URL` to your deployed backend's HTTPS URLs (`https://<backend>/graphql` and `https://<backend>/graphql/stream`).
4. SPA refresh rewrites are included in `frontend/vercel.json` and `frontend/public/_redirects`.
