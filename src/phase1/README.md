# Phase 1 — SQLite Campus Lost and Found API

## Requirements
- Node.js 20.19+ (Node 22 LTS recommended)
- npm

## Setup
1. Copy `.env.example` to `.env` in the project root.
2. Set `JWT_SECRET` to a random value of at least 32 characters.
3. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_SECURITY_EMAIL`, and `SEED_SECURITY_PASSWORD` to private credentials.
4. Install packages: `npm install`.
5. Create initial administrator/security accounts: `npm run seed:sqlite`.
6. Start API: `npm run start:sqlite` (default `http://localhost:3001`).
7. Health check: `GET http://localhost:3001/health`.

SQLite creates `data/campus_lost_found.sqlite` and all tables/indexes automatically. Do not commit `.env`, database files, logs, or uploaded photos.

## Authentication
Registering through `POST /auth/register` creates a student. Admin/security accounts must be bootstrapped using the seed command and environment variables. Send `Authorization: Bearer <token>` for protected routes.

## API routes
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Health check |
| POST | `/auth/register` | Public | Register student |
| POST | `/auth/login` | Public | Login; returns expiring JWT |
| GET/POST | `/categories` | Admin | List/create categories |
| GET/PUT/DELETE | `/categories/:id` | Admin | Read/update/delete category |
| GET/POST | `/locations` | Admin | List/create locations |
| GET/PUT/DELETE | `/locations/:id` | Admin | Read/update/delete location |
| GET/POST | `/items` | Authenticated roles | List/create lost or found item |
| GET/PUT/DELETE | `/items/:id` | Authenticated roles | Read/update/delete item (student owns own item) |
| POST | `/items/:id/photo` | Authenticated | Upload JPEG/PNG/WEBP photo (max 5 MB) as multipart field `photo` |
| GET | `/items/search` | Authenticated | Filter, case-insensitive search, sort, pagination |
| GET/POST | `/reports` | Authenticated roles | List/create report |
| GET/PUT/DELETE | `/reports/:id` | Authenticated roles | Read/update/delete report |
| GET/POST | `/claims` | Authenticated roles | List/create claim |
| GET/PUT/DELETE | `/claims/:id` | Authenticated roles | Read/update/delete claim |
| GET/POST | `/handovers` | Security/Admin | List/create handover |
| GET/PUT/DELETE | `/handovers/:id` | Security/Admin | Read/update/delete handover |
| GET | `/joined/items` | Authenticated | Items with category/location/creator JOIN |
| GET | `/joined/reports` | Authenticated | Reports with item/category/location/reporter JOIN |
| POST | `/admin/disposal/export` | Admin | Stream disposal candidates to NDJSON file |

Search example: `/items/search?q=wallet&type=found&status=open&sort=date&order=desc&page=1&limit=10`.

## Sample request bodies
Register: `{"name":"Asha Rao","email":"asha@example.com","password":"StrongPass123"}`

Category/location: `{"name":"Electronics"}`

Item: `{"type":"lost","title":"Black wallet","description":"Contains student ID","category_id":"<24-hex-id>","location_id":"<24-hex-id>","event_date":"2026-12-20"}`

Report: `{"item_id":"<24-hex-id>"}`

Claim: `{"item_id":"<24-hex-id>","lost_item_id":"<optional-24-hex-id>","message":"I can identify the contents"}`

Handover: `{"claim_id":"<24-hex-id>","notes":"Identity verified"}`

## Phase 1 learning outcomes implemented
- Express modular routes/controllers and centralized errors.
- SQLite schema with seven related tables, primary/foreign keys, constraints, indexes, and parameterized SQL.
- CRUD endpoints, validation, consistent JSON responses and status codes.
- bcrypt password hashing, expiring JWT and authentication/RBAC middleware.
- Request and error logging to `logs/app.log`.
- File upload using Multer memory storage and `fs/promises` with type/size validation and cleanup.
- Readable → Transform → Writable `pipeline()` for disposal NDJSON export.
- Two SQL JOIN endpoints.

## Testing
Run `npm test`. Import `postman/Campus-Lost-and-Found.postman_collection.json` into Postman and set `baseUrl`, then run the requests in sequence. The collection includes positive and failure-case requests. Verify each response against the assignment rubric before submission.
