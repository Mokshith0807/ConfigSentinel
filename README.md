# ConfigSentinel — Intelligent Configuration Drift Detection & Deployment Risk Analyzer

**ConfigSentinel** is a full-stack MERN (MongoDB, Express.js, React, Node.js) DevSecOps platform designed to help developers and SRE/DevOps engineers detect configuration drift across **Development**, **Testing**, **Staging**, and **Production** environments, catch dangerous misconfigurations before deployment, compute weighted deployment risk scores, and generate prioritized remediation plans.

---

## Features & Functionality

### 1. Authentication & User Isolation
- User registration, login, and logout with **JWT** authentication and **bcrypt** (12 salt rounds) password hashing.
- Protected frontend routes and Express API middleware enforcing strict user-scoped data isolation across environments, scans, and dashboard metrics.
- Input validation (`express-validator`), security headers (`helmet`), CORS allowlisting, and rate limiting (`express-rate-limit`).

### 2. Real-Time Security & Drift Dashboard
- Database-driven KPI cards: **Total Environments**, **Total Drift Scans**, **Critical Drift Issues**, and **High-Risk Configurations**.
- **Latest Scan Activity** spotlight card and **Recent Drift Scans** table linking directly to full reports.
- Interactive **Recharts** visualizations for **Scan Risk Distribution** (`Low`, `Moderate`, `High`, `Critical`) and **Environment Comparison Overview** across deployment tiers.
- Quick-action shortcuts for creating environments, comparing configs, and auditing scan history.

### 3. Environment Management & Safe Configuration Uploads
- Full CRUD for environments with tier assignment (`Development`, `Testing`, `Staging`, `Production`), descriptions, and labels.
- Supports uploading and replacing `.json`, `.yaml`, `.yml`, and `.env` configuration files via `multer.memoryStorage()` with extension and size limits.
- **Non-Executing Parsers & Prototype Pollution Protection**: Safely parses uploaded files in memory, rejects binary/null-byte content and malformed syntax with actionable messages, and strips/rejects `__proto__`, `constructor`, and `prototype` keys.
- **Zero Raw Secret Storage**: Automatically detects sensitive keys (`password`, `secret`, `token`, `api_key`, `private_key`, `credentials`, `dsn`, etc.) and embedded URI credentials (`protocol://user:pass@host`), masks values, flags weak/placeholder secrets, and stores only SHA-256 fingerprints so raw secrets are never persisted in MongoDB, logged, or returned by APIs.

### 4. Recursive & Cross-Format Comparison Engine
- Compares nested JSON/YAML objects and intelligently aligns flat `.env` keys against nested JSON/YAML structures (e.g., `DATABASE_HOST` ↔ `database.host`).
- Categorizes every difference across 8 dimensions:
  1. Missing keys in target
  2. Additional keys in target
  3. Value mismatches
  4. Matching keys
  5. Data type mismatches (e.g., `number` vs `string`)
  6. Version mismatches (semver & version keys)
  7. Sensitive configuration differences (including shared secret fingerprints across Dev and Prod)
  8. Dangerous or insecure settings

### 5. Transparent Rule Engine & Deployment Risk Analyzer
- Evaluates deterministic security and drift rules (`CS-SEC-001` through `CS-SEC-006`, `CS-DRF-001` through `CS-DRF-007`), including:
  - `DEBUG` mode enabled in Production/Staging
  - Authentication enforcement disabled or bypassed
  - HTTPS/TLS disabled or certificate verification bypassed
  - Wildcard CORS (`*`) policy
  - Weak, empty, or placeholder secrets
  - Missing database or core runtime configuration
  - Unexpected localhost/dev values in Production
  - Shared secrets reused between non-Production and Production
- Calculates a weighted **0–100 Risk Score**, **Risk Level** (`Low`, `Moderate`, `High`, `Critical`), **Deployment Verdict**, and prioritized **P0–P3** remediation recommendations, with one-click JSON report export.

---

## Technologies Used

### Frontend
- **React 18** + **Vite** (JavaScript)
- **React Router DOM**
- **Tailwind CSS**
- **Axios** (with JWT request & 401 response interceptors)
- **Recharts** (bar charts & responsive visualizations)
- **Lucide React** (iconography)

### Backend
- **Node.js** + **Express.js** (JavaScript)
- **MongoDB** + **Mongoose** (with `mongodb-memory-server` fallback for local dev/testing when no external `mongod` is running)
- **JWT (`jsonwebtoken`)** & **bcrypt**
- **Multer** (in-memory file upload pipeline)
- **js-yaml** (safe YAML parsing)
- **Helmet**, **CORS**, **express-rate-limit**, **express-validator**, **dotenv**

---

## Application Architecture

```text
┌───────────────────────────┐       HTTP /api/* (JWT)       ┌──────────────────────────────────┐
│     React + Vite SPA      │ ────────────────────────────► │      Express.js REST API         │
│  Tailwind + Recharts UI   │ ◄──────────────────────────── │  Helmet • RateLimit • Validator  │
└───────────────────────────┘                               └────────────────┬─────────────────┘
                                                                             │
                 ┌───────────────────────────────────────────────────────────┴──────────────────┐
                 ▼                                                                              ▼
┌─────────────────────────────────┐                                        ┌─────────────────────────────────┐
│    Config Ingestion Pipeline    │                                        │   Drift & Risk Analysis Engine  │
│ • Multer memoryStorage          │                                        │ • comparisonEngine.js (Diffs)   │
│ • configParser.js (JSON/YAML/ENV│                                        │ • ruleEngine.js (CS-SEC/DRF)    │
│ • secretMasker.js (SHA-256 hash)│                                        │ • riskAnalyzer.js (0-100 Score) │
└────────────────┬────────────────┘                                        └────────────────┬────────────────┘
                 │                                                                          │
                 └──────────────────────────────────┬───────────────────────────────────────┘
                                                    ▼
                                   ┌─────────────────────────────────┐
                                   │     MongoDB + Mongoose ODM      │
                                   │   User • Environment • Scan     │
                                   │  (Zero raw secrets persisted)   │
                                   └─────────────────────────────────┘
```

### Repository Layout
```text
ConfigSentinel/
├── client/                  # React + Vite frontend
│   ├── public/samples/      # Downloadable sample configs served at /samples/*
│   └── src/
│       ├── components/      # Layout, RiskBadge, EnvironmentModal, UploadConfigModal, ConfigInspectorModal, ScanReportView
│       ├── context/         # AuthContext
│       ├── pages/           # Login, Register, Dashboard, Environments, Compare, Scans, ScanDetail
│       └── services/        # Axios API client
├── server/                  # Express + Mongoose backend
│   ├── src/
│   │   ├── config/          # MongoDB connection with dev embedded fallback
│   │   ├── controllers/     # auth, environment, scan, dashboard controllers
│   │   ├── middleware/      # JWT auth, Multer upload, validation, error handling
│   │   ├── models/          # User, Environment, Scan schemas
│   │   ├── routes/          # Express route definitions
│   │   └── services/        # secretMasker, configParser, comparisonEngine, ruleEngine, riskAnalyzer
│   └── tests/               # Node test suite (unit + full API integration tests)
├── samples/                 # Sample .json, .yaml, and .env configuration files
└── docs/screenshots/        # Application screenshots
```

---

## Setup & Installation Instructions

### Prerequisites
- **Node.js** v18+ (tested on Node v24.14.1) and **npm**
- **MongoDB** (optional for local development — if no local MongoDB is running at `MONGO_URI`, the server automatically starts an embedded MongoDB instance in non-production environments)

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/Mokshith0807/ConfigSentinel.git
   cd ConfigSentinel
   ```
2. Install dependencies for both backend and frontend:
   ```bash
   npm run install:all
   ```
3. Configure environment variables:
   ```bash
   cp server/.env.example server/.env
   ```
   Update `JWT_SECRET` and `MONGO_URI` in `server/.env` as needed.

---

## Running the Application

1. **Run Backend Unit & Integration Tests:**
   ```bash
   npm run test:server
   ```
2. **Start the Backend Server** (port `5000`):
   ```bash
   npm run dev:server
   ```
3. **Start the Frontend Dev Server** (port `5173`, proxies `/api` to `localhost:5000`):
   ```bash
   npm run dev:client
   ```
4. Open **http://localhost:5173** in your browser.

### Quick Demo Walkthrough
1. Register an account on `/register`.
2. Navigate to **Environments** (`/environments`) and download the bundled sample files (`development.json` and `production-risky.env`) from the top bar (or use files from `samples/`).
3. Create a **Development** environment with `development.json` and a **Production** environment with `production-risky.env`.
4. Click **Inspect** on an environment card to verify secret masking and weak-secret warnings.
5. Open **Drift Analyzer** (`/compare`), select Development → Production, and click **Analyze Drift** to inspect the risk score, triggered rules, comparison matrix, and P0–P3 recommendations.

---

## Screenshots & Demonstration

### 1. Security & Drift Dashboard
Real-time KPIs, Latest Scan Activity, Quick Actions, and Recharts Risk Distribution & Environment Overview charts powered by MongoDB records.

![ConfigSentinel Dashboard](docs/screenshots/01-dashboard.png)

### 2. Environment Management & Sample Downloads
Manage Development, Testing, Staging, and Production configurations with one-click sample downloads and masked secret counts.

![Environments Page](docs/screenshots/02-environments.png)

### 3. Drift Analyzer & Deployment Risk Report
Cross-format comparison (`development.json` vs `production-risky.env`) detecting critical security drift (`100/100 — Blocked`), broken down by Rule Impact, Structural Drift, and Missing/Type Exposure.

![Drift Analyzer Report](docs/screenshots/03-drift-analyzer-report.png)

### 4. Masked Configuration Inspector
Sensitive keys (`JWT_SECRET`, `DATABASE_PASSWORD`) are permanently masked with truncated SHA-256 fingerprints and flagged when weak or placeholder credentials are detected.

![Masked Config Inspector](docs/screenshots/04-config-inspector-masked.png)

---

## AI Development Experience — Using Code0

**Code0** served as an AI-powered autonomous development agent, acting as a pair programmer, security reviewer, and QA assistant throughout the full lifecycle of ConfigSentinel — transforming project requirements into a structured, tested, and production-ready MERN application.

### 5 Specific Tasks Completed with Code0

1. **System Architecture & Monorepo Scaffolding**: Used Code0 to design and establish the application architecture with a clean separation between `client/` and `server/`. Configured Mongoose schemas (`User`, `Environment`, `Scan`), JWT/bcrypt authentication, Helmet/CORS/rate-limiting middleware, and Multer memory-only file ingestion.

2. **Zero-Secret-Exposure Parser & Masking Pipeline**: Developed `configParser.js` and `secretMasker.js` to securely parse `.json`, `.yaml`, `.yml`, and `.env` files without executing their contents. Implemented prototype-pollution key filtering, sensitive-key detection, embedded URI credential detection, and SHA-256 fingerprint storage with weak-secret flags.

3. **Cross-Format Comparison, Rule, and Risk Engines**: Implemented recursive object comparison and canonical key alignment (`database.host` ↔ `DATABASE_HOST`). Created transparent `CS-SEC-*` and `CS-DRF-*` security and drift-detection rules with remediation recommendations, alongside a weighted 0–100 deployment risk-scoring engine in `riskAnalyzer.js`.

4. **DevSecOps React UI & Data Visualization**: Built the complete React + Tailwind + Recharts + Lucide interface, including protected routes, environment management, drag-and-drop configuration uploads, tabbed diff explorer, masked configuration inspector, and JSON report export.

5. **Automated Integration Testing & Live Browser Verification**: Created unit tests and full-stack HTTP integration tests (`engine.test.js` and `api.test.js`). Used Code0 to identify and resolve a Mongoose nested `{ type: String }` schema-casting issue involving `Scan.sourceSnapshot`, verify the Vite production build, and perform browser-based application walkthroughs against `http://localhost:5173` to validate functionality and capture screenshots.
