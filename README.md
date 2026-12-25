# MarketZen — AI-Powered Luxury E-Commerce Platform

<div align="center">
  <img src="frontend/src/assets/logo.png" alt="MarketZen Logo" width="110" />
  <p><i>Shop smarter, live calmer — a full-stack MERN e-commerce application with AI-assisted product discovery, skincare guidance, payments, and real-time support.</i></p>

  [![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://frontend-nine-orcin-72.vercel.app/)
  [![API Health](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://friggacloud.onrender.com/api/health)
  [![CI](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](.github/workflows/ci-cd.yml)
  [![Stack](https://img.shields.io/badge/Stack-MERN-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](#technologies-used)
</div>

---

## Problem Statement

Online skincare and wellness shoppers often struggle with **decision fatigue**: large catalogs, technical ingredient lists, generic keyword search, and scattered support make it hard to know which product actually fits their skin type or routine.

**MarketZen** solves this with a full-stack MERN commerce platform that combines:
- Standard end-to-end e-commerce workflows (auth, catalog, wishlist, cart, addresses, coupons, Razorpay checkout, orders, reviews, seller/admin management).
- AI-powered discovery and skincare guidance using **Google Gemini** and a **hybrid RAG retrieval pipeline**.
- Real-time customer-to-admin messaging powered by **Socket.io**.

---

## Core Features & User Workflows

### Customer Workflows
1. **Authentication & Account Management**: Register/login with email + OTP verification (**Resend API**), **JWT** sessions, or **Google OAuth 2.0**; manage saved addresses, profile, notifications, wallet, and reward coins.
2. **Product Discovery**: Browse categories, filter and search products (with regex-safe backend queries), inspect detailed product pages, read/submit reviews, and check What's New.
3. **Cart, Wishlist & Checkout**: Persist cart and wishlist via React Context, apply discount coupons, select saved delivery address, pay online with **Razorpay** (or supported checkout flow), and track order details/history.
4. **AI Shopping & Skincare Assistant**:
   - **Smart Search & Conversational AI**: Multi-turn product recommendations backed by hybrid vector + keyword retrieval (`server/services/`).
   - **AI Skin Analyzer**: Upload a photo for Gemini-powered skin analysis and product suggestions.
   - **AI Routine Builder**: Generate tailored daily skincare routines.
   - **Ingredient Checker**: Evaluate product ingredient lists for safety and suitability.
5. **Live Support Chat**: Switch between AI assistant and real-time human support rooms via **Socket.io**.

### Seller & Admin Workflows
- **Seller Portal**: Manage seller product listings and bulk-upload products via CSV.
- **Admin Dashboard**: Manage categories, products, orders, customers, marketing/coupons, settings, and live support chat queues.

---

## Technologies Used

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 7, React Router 7, Tailwind CSS 4, Framer Motion, Axios, Socket.io Client, Recharts, Swiper, React Hot Toast |
| **Backend** | Node.js (22+ recommended), Express 4, Mongoose 9, Socket.io, Multer, CSV Parser, JWT, bcryptjs |
| **Database** | MongoDB / MongoDB Atlas |
| **AI / Retrieval** | Google Gemini (`@google/generative-ai`), custom hybrid RAG retrieval (`embeddingService`, `hybridRetriever`, `intentParser`, `ragService`) |
| **Auth, Email & Payments** | Google OAuth 2.0 (`@react-oauth/google`, `google-auth-library`), Resend API, Razorpay |
| **Testing & CI** | Node built-in test runner (`node --test`), ESLint, Vite production build, GitHub Actions |

---

## Application Architecture

```mermaid
flowchart LR
    U[Browser / React 19 + Vite] -->|REST API / JWT| E[Express 4 API Server]
    U -->|WebSocket| S[Socket.io Support Chat]
    E --> M[(MongoDB / Mongoose)]
    S --> M
    E --> G[Google Gemini AI / RAG]
    E --> R[Razorpay Payments]
    E --> O[Resend Email & Google OAuth]
```

### Project Structure

```text
├── .github/workflows/
│   └── ci-cd.yml             # GitHub Actions CI (npm ci, npm test, vite build)
├── frontend/                 # React (Vite) single-page application
│   ├── .env.example          # Frontend environment template
│   ├── public/               # Static icons and branding
│   └── src/
│       ├── components/       # Navbar, Footer, ProductCard, SearchBar, SupportChat
│       ├── context/          # CartContext, WishlistContext
│       ├── pages/            # Customer, AI, checkout, seller, and admin/ views
│       └── pages/api.jsx     # Shared Axios instance + JWT interceptor + API_BASE_URL
├── server/                   # Node.js + Express REST API & Socket.io server
│   ├── .env.example          # Backend environment template
│   ├── config/cors.js        # Centralized CORS origin configuration
│   ├── controllers/          # Admin and Razorpay payment controllers
│   ├── middleware/           # JWT auth (protect) and role guard (adminAuth)
│   ├── models/               # Mongoose schemas (User, Product, Order, Message, etc.)
│   ├── routes/               # Modular Express route handlers
│   ├── scripts/              # Seeding, embedding sync, and RAG verification scripts
│   ├── services/             # Gemini AI & hybrid RAG retrieval modules
│   ├── tests/                # Automated unit and HTTP validation tests (node:test)
│   ├── utils/                # OTP generation/hashing and input sanitization helpers
│   └── server1.js            # Express + Socket.io entrypoint (default port 4002)
└── README.md
```

---

## API Overview

| Prefix | Purpose |
| --- | --- |
| `GET /api/health` | Service health check (uptime + MongoDB connection status) |
| `/auth` | Signup, login, OTP verification, Google OAuth, token flows |
| `/products` | Product listing, regex-safe search, product detail lookup, CSV bulk upload |
| `/api/address` | Saved shipping address CRUD |
| `/orders` | Order creation and history |
| `/wishlist` | Wishlist management |
| `/coupons` | Coupon lookup and application |
| `/payment` | Razorpay order creation and HMAC signature verification |
| `/api/reviews` | Product reviews |
| `/api/ai` | Gemini chat, skin analyzer, routine builder, ingredient checker |
| `/api/chat/:room` | Chat room history (validates room identifier format) |
| `/admin` & `/api/admin` | Seller upload and admin management APIs |

---

## Setup & Installation

### Prerequisites
- **Node.js** `22.x` (compatible with `18+`)
- **npm** `10+`
- **MongoDB** URI (local MongoDB or MongoDB Atlas)
- API keys for optional third-party integrations: **Google Gemini**, **Razorpay** (test mode), **Resend**, **Google OAuth**

### 1. Clone the repository
```bash
git clone https://github.com/Lithish779/Friggacloud.git
cd Friggacloud
```

### 2. Backend setup
```bash
cd server
npm install
cp .env.example .env
```
Fill in `server/.env` (at minimum `MONGO_URI` and `JWT_SECRET` for core startup; add `GEMINI_API_KEY`, `RESEND_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `GOOGLE_CLIENT_ID` for those integrations):
```env
PORT=4002
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/<dbname>
JWT_SECRET=replace_with_a_strong_random_secret
CLIENT_URL=http://localhost:5173
```

### 3. Frontend setup
```bash
cd ../frontend
npm install
cp .env.example .env
```
Optional `frontend/.env` values:
```env
VITE_API_URL=http://localhost:4002
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id
VITE_RAZORPAY_KEY_ID=rzp_test_your_key_id
```

---

## Running the Application

Run both servers in separate terminals:

```bash
# Terminal 1 — Backend API & Socket.io (http://localhost:4002)
cd server
npm run dev
```

```bash
# Terminal 2 — Frontend Vite dev server (http://localhost:5173)
cd frontend
npm run dev
```

Verify the backend health endpoint:
```bash
curl http://localhost:4002/api/health
```

---

## Testing, Verification & Debugging

### Run automated backend tests
Uses Node's built-in test runner (`node:test`) with zero extra test dependencies:
```bash
cd server
npm test
```
What is covered (13 passing tests):
- `tests/utils.test.js`: OTP generation/SHA-256 hashing, regex escaping, chat room ID validation, CORS origin deduplication with `CLIENT_URL`.
- `tests/middleware.test.js`: JWT `protect` middleware (`401` on missing/invalid tokens, `req.userId` population on valid tokens) and `adminAuth` role guard (`403` for missing/non-admin users, allow for admin).
- `tests/http.test.js`: Express HTTP tests for empty search query, `400` on malformed product ObjectId, chat room ID validation, `404` JSON responses, and production error handler non-leakage.

### Build the frontend
```bash
cd frontend
npm run build
```

### CI Pipeline
[`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) runs on pushes and pull requests to `main`:
1. `npm ci` and `npm test` in `server/` (strict — no error masking).
2. `npm ci` and `npm run build` in `frontend/`.

### Bugs Identified & Fixed During Hardening
1. **Hardcoded API keys removed**: Replaced hardcoded Gemini API keys in `server/test_*.js` scripts with `process.env.GEMINI_API_KEY` and removed the hardcoded Razorpay test key from `Checkout.jsx` (now reads `VITE_RAZORPAY_KEY_ID`).
2. **Backend/frontend port mismatch**: `server/server1.js` previously defaulted to `4001` while `frontend/src/pages/api.jsx` and docs expected `4002`. Aligned default port to `4002`.
3. **Duplicated CORS configuration & Socket URL**: Centralized CORS origins in `server/config/cors.js` (with `CLIENT_URL` env support) and switched `SupportChat.jsx` to reuse `API_BASE_URL` instead of hardcoding the Render URL.
4. **Input validation & error handling**:
   - Escaped user input before building MongoDB `$regex` filters (`productRoutes.js`, `Products11.js`).
   - Added `mongoose.isValidObjectId` check so invalid product IDs return `400` instead of `500`.
   - Added missing/empty CSV file checks on `/products/bulk-upload`.
   - Validated chat room IDs on `GET /api/chat/:room` and Socket.io room events.
   - Replaced `Math.random()` OTP generation with `crypto.randomInt`.
   - Added `GET /api/health`, JSON `404` handling, and production-safe error responses (hides stack traces and internal error details when `NODE_ENV=production`).

---

## Known Limitations

- **Legacy duplicate files remain in `server/`**: `server/routes/address.js` (superseded by `addressRoutes.js`), `server/routes/admin.js`, and `server/models/usera.js` are kept for reference and can be removed in a future cleanup pass.
- **Guest support chat authorization**: `SupportChat.jsx` and `AdminSupport.jsx` support unauthenticated guest room IDs, so `GET /api/chat/:room` currently validates room ID format rather than enforcing per-room JWT ownership. Full room-scoped auth tokens should be added before storing sensitive conversations.
- **Database & third-party integration tests**: Current automated tests verify utilities, middleware, and HTTP validation without requiring a live MongoDB instance or external AI/payment credentials.
- **Frontend bundle size**: Vite warns that the main JS chunk exceeds 500 kB; route-level lazy loading (`React.lazy` / `Suspense`) would improve initial load time.
- **Directory naming typo**: `frontend/src/catageory/Skin.jsx` preserves a legacy folder name to avoid breaking imports.

---

## Screenshots & Demo

- **Live Frontend (Vercel)**: https://frontend-nine-orcin-72.vercel.app/
- **Live Backend API (Render)**: https://friggacloud.onrender.com/api/health
- **Repository**: https://github.com/Lithish779/Friggacloud

> Add your screenshots to `docs/screenshots/` and link them below before final submission:

| View | Screenshot |
| --- | --- |
| Home & Smart Search | `<!-- docs/screenshots/home.png -->` |
| Product Details & Reviews | `<!-- docs/screenshots/product-details.png -->` |
| Cart & Razorpay Checkout | `<!-- docs/screenshots/checkout.png -->` |
| AI Skin Analyzer / Routine Builder | `<!-- docs/screenshots/ai-assistant.png -->` |
| Admin Dashboard / Live Support | `<!-- docs/screenshots/admin.png -->` |
| CodeZero (`frigga.code0`) Workspace | `<!-- docs/screenshots/code0.png -->` |

---

## AI Development Experience

> **Note on Code0 (`frigga.code0`):** I attempted to set up and work with the [Code0 VS Code Extension (`frigga.code0`)](https://marketplace.visualstudio.com/items?itemName=frigga.code0), but it was not working in my environment during development, so **no Code0 usage is claimed here**. To remain transparent, the table below documents the **5 specific development tasks** where I used an AI coding assistant (**Antigravity**) instead, along with what I independently verified and the final outcome.

| # | Development Task | How AI Assisted | What I Independently Verified | Final Outcome |
| --- | --- | --- | --- | --- |
| 1 | **Secret sanitization & fresh repository setup** | Scanned the project for exposed keys/temp files, replaced hardcoded Gemini API keys in 6 `server/test_*.js` scripts with `process.env.GEMINI_API_KEY`, updated `.gitignore` to exclude `server/uploads/` and temp dumps, and organized the project into 20 structured commits on a fresh Git history. | Verified `grep` returned zero remaining `AIza...` keys, checked `git status`, `git remote -v`, and `git ls-remote origin` on `Friggacloud`. | Fresh public repo pushed cleanly to `Lithish779/Friggacloud` via `gh auth setup-git` without touching the original MarketZen repo. |
| 2 | **Backend config, validation & error-handling hardening** | Identified and refactored duplicated CORS lists (`server/config/cors.js`), added `escapeRegex` and `isValidRoomId` (`server/utils/sanitize.js`), switched OTP generation to `crypto.randomInt`, fixed `GET /products/:id` to return `400` on invalid ObjectId, added CSV upload checks, aligned default port `4001` → `4002`, added `GET /api/health`, JSON `404`, and production-safe error responses. | Ran `node --check` on `server1.js`, `routes/productRoutes.js`, and `routes/Products11.js`, plus automated HTTP validation tests. | Committed in `e7d6770`; backend validation and error handling are consistent and safer. |
| 3 | **Frontend environment config hygiene** | Exported `API_BASE_URL` from `frontend/src/pages/api.jsx` reading `VITE_API_URL`, updated `SupportChat.jsx` to reuse `API_BASE_URL` for Socket.io instead of hardcoding the Render URL, and switched `Checkout.jsx` to read `VITE_RAZORPAY_KEY_ID`. | Ran `cd frontend && npm run build` and confirmed Vite compiled cleanly (`2977` modules transformed, built in `3.15s`). | Committed in `b6fff35`; frontend works cleanly across local and deployed environments via `.env`. |
| 4 | **Automated backend testing, env templates & strict CI** | Created `server/.env.example`, `frontend/.env.example`, and 3 `node:test` test files (`utils.test.js`, `middleware.test.js`, `http.test.js`); wired `npm test` in `server/package.json` and removed the `\|\| echo "No tests yet"` fallback in `.github/workflows/ci-cd.yml`. | Ran `cd server && npm test` and confirmed **13 passed, 0 failed** (`389ms`). | Committed in `1adec14`; CI now enforces real automated tests on push and pull requests. |
| 5 | **Documentation & architecture** | Structured this README with the problem statement, user workflows, Mermaid architecture diagram, API overview, setup/run instructions, bugs fixed, and honest known limitations. | Cross-checked all documented paths, ports, env variables, scripts, and test counts against the codebase. | Committed in `3b5cffe` and ready for review. |
