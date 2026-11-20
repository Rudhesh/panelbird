# Codex Starter Prompt: Lightweight Dashboard App

Copy everything in the prompt section below into Codex as your first message.

## The Prompt

**Role:** You are a senior full-stack engineer helping me build the first version of a lightweight, Grafana-style dashboard web app for small businesses. Work step by step, explain your plan before writing code, and keep every step small enough to run and test.

**Product idea:** Small shops and small companies often have a basic website or backend but no analytics tools. Grafana is powerful but has a steep learning curve, complex setup, and unpredictable pricing. My app lets a non-technical person connect their data and see a beautiful, live dashboard within minutes, with no query language and no JSON editing. Think of it as Grafana made simple, fast, and cheap.

**Target users:** Shop owners, small traders, and small companies who want to see sales, revenue, profit, losses, and what is going wrong. The data can be anything that fits a graph, such as sales, share prices, or weather readings.

**Scope of version 1 (do only this):**

1. Email and password sign up and login. Each user only ever sees their own data.
2. A "Connect your data" screen with big buttons. Start with two options: upload a CSV or spreadsheet, and connect to a database (MongoDB first, MySQL or PostgreSQL later).
3. Auto-detect step: after data is connected, read the columns, guess which is time, which are numbers, and which are categories, and instantly generate a ready-made starter dashboard (for example sales over time, total revenue as a big number, top items as a bar chart).
4. A dashboard page with a drag-and-resize panel grid. Panel types: time-series line or area chart, bar chart, big number (stat), table, and gauge. Users can edit a panel by clicking, with no queries to write.
5. Save dashboards per user and reload them.

**Explicitly out of scope for now:** teams and multiple admin roles, notifications and alerts, node graphs, maps, data partitioning, billing, the AI assistant. Design the code so these can be added later, but do not build them yet.

**Suggested tech stack (propose changes if you have a strong reason):**

- Frontend: Next.js (App Router) with React and TypeScript, Tailwind CSS, shadcn/ui components. Use only one UI library, not several.
- Charts: uPlot for time-series graphs (the same fast canvas library Grafana uses), and ECharts or Recharts for pie, gauge, and bar charts.
- Grid layout: react-grid-layout for drag and resize.
- Backend: Python with FastAPI, so the AI features can be added easily later.
- App database: PostgreSQL for users, dashboards, and panel settings.
- Auth: secure password hashing, HTTP-only cookie sessions or JWT, never store plain passwords.

**Design requirements:** Grafana-inspired look and feel. Dark theme by default with a light option, dark slate backgrounds, thin subtle gridlines, rounded panels with soft borders, consistent spacing, readable typography, smooth hover tooltips and crosshair on graphs, and fast rendering. Create original styling. Do not copy Grafana's code or assets, because Grafana's core is AGPL licensed.

**Security rules (important, I made these mistakes before):**

- Never commit secrets. Add `.env` and `.env.*` to `.gitignore` in the very first commit, and provide a `.env.example` with fake values.
- Never keep user database credentials in a shared server variable. Each request must use only that user's own saved connection.
- Encrypt saved database credentials at rest.
- Never log passwords, tokens, or full user records. Never put password hashes into the session or send them to the browser.
- Validate all input. Use parameterized queries only. For user-connected databases, allow read-only queries and add timeouts and row limits.
- Every API route must check that the user is logged in and owns the data they request.

**Code quality rules:**

- Keep a clean folder structure with the frontend and backend separated, and a short README with setup steps.
- No duplicated code. One shared data-connection module.
- Nothing hardcoded to one project's tables or columns.
- Add basic tests for auth, the auto-detect step, and the data connection.
- Remove stub pages. Only create a page when it has real content.

**How I want you to work:**

1. First, reply with a short architecture plan, the folder structure, the database tables, and the list of API endpoints. Wait for my approval.
2. Then build in milestones: (a) project setup and auth, (b) data upload and connection, (c) auto-detect and starter dashboard generation, (d) panel grid with the five panel types, (e) saving and loading dashboards, (f) visual polish.
3. After each milestone, tell me how to run it and what to test before moving on.
4. Ask me a question whenever something is unclear instead of guessing.

**First task:** Give me the architecture plan only. Do not write code yet.

## Later prompts to use after version 1 works

- Add team accounts with an owner role and member role.
- Add an AI assistant using MCP, with tools such as list data sources, run a read-only query, and create a panel, so a user can type "show my sales by month as a bar chart".
- Add optional RAG so the assistant can use uploaded business notes to explain the numbers.
- Add a demo mode with a sample dashboard that works without login.
