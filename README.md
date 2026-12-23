# Campus Lost and Found — Section 307, Learning Group 3

A backend API for reporting lost/found campus property, searching reports, submitting claims, and recording verified handovers.

## Team
- Mujib Khan
- Vijay Saradhi
- Madhu
- Karthikeya
- Ram Karthik

## Project structure
- `src/phase1/` — Phase 1 SQLite implementation (recommended runnable version).
- `src/database/schema.sql` — relational schema and constraints.
- `src/database/sqlite.js` — SQLite connection and parameterized query helpers.
- `src/shared/` — shared validation and HTTP errors.
- `src/middleware/` — request/error logging and 404 handling.
- `postman/` — Postman collection.
- `test/` — automated database tests.

## Quick start
```bash
cp .env.example .env
# Edit .env: JWT_SECRET must be at least 32 characters; set private admin/security credentials.
npm install
npm run seed:sqlite
npm start
```
On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

Server: `http://localhost:3001`; health: `GET /health`.

## Tests
```bash
npm test
```
Import `postman/Campus-Lost-and-Found.postman_collection.json` into Postman. See `src/phase1/README.md` for endpoint documentation and sample request bodies.

## Phase status
The Phase 1 SQLite API is the runnable target. The legacy MongoDB files in `src/` are retained as a Phase 2 development scaffold and are not wired as the default server. Do not represent Phase 2 as complete until the MongoDB implementation, tests, and Postman collection have been separately verified.

## Security / submission checklist
- Never commit `.env`, JWT secrets, database files, logs, or uploaded images.
- Change all sample passwords and use a unique JWT secret.
- Seed admin/security users locally; public registration intentionally creates student accounts only.
- Test success and failure cases in Postman and record evidence for your faculty rubric.
