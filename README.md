# AI Rural MedTech

AI Rural MedTech is a full-stack Rural HealthTech and Hospital Network Management platform built for hackathon and MVP-style demonstrations.

It supports patient symptom intake (type or voice), AI-assisted triage/diagnosis, online consultations, emergency coordination, and a **multi-hospital network** where a **Main Hospital Admin** coordinates multiple **Sub Hospitals** using an AI monitoring agent.

## Repository layout

This repo runs as 3 services:

- `frontend/`: React + Vite web UI
- `backend/`: Express + Socket.IO + MongoDB API (auth, workflows, network agent, realtime)
- `ai-service/`: FastAPI + scikit-learn diagnostic service (ML prediction + explainers)

## Key features (demo-ready)

- Patient symptom intake (type or **voice**) with AI-assisted diagnosis + explanation
- Emergency trigger + ambulance dispatch simulation with network-aware routing
- Emergency smart coordination: find the nearest capable hospital, request cross-hospital specialist transfer, and recommend patient redirection if 2+ critical resources are missing
- Online consultation booking with payment gating and admin confirmation flow
- **Hospital network**: 1 Main (Central) Admin + multiple Sub (Branch) Hospitals
- **AI monitoring agent**: detects shortages/surpluses and creates explainable transfer recommendations
- Main Admin approval workflow (approve/reject/modify) + notifications to both hospitals
- Dashboards for:
  - Main Admin (network command center, analytics, transfers, emergencies)
  - Branch Admin (appointments, payments, daily ops updates, local workload)
  - Doctor (availability + **patient history lookup by Patient ID**)
  - Patient (permanent Patient ID, history, bookings, reports)
- **Multilingual UI**: English / Hindi / Telugu

## Roles and permissions

The app supports 4 primary roles:

- Patient: symptom check, emergency trigger, consultation booking, view history and Patient ID.
- Doctor: manage availability, consultations, and lookup patient history using Patient ID.
- Main Admin (Network Admin): network-wide dashboards, AI transfer approvals, emergency coordination, analytics. Main Admin does **not** manage individual hospital consultation payments.
- Branch Admin (Hospital Admin): hospital-scoped operations dashboard, appointment management, payment verification, and daily operational updates that feed the AI monitoring agent.

## Architecture (high level)

```text
Frontend (React 19 + Vite + Tailwind)
        |
        |  REST + Socket.IO
        v
Backend (Express 5 + Socket.IO + Mongoose)
        | \
        |  \__ Real-time notifications / ambulance tracking
        |
        +--> MongoDB
        |
        +--> FastAPI AI service
             - RandomForest diagnosis model
             - symptom interpretation
             - diagnosis explanation
             - chatbot responses
```

## Tech stack

### Frontend

- React 19
- Vite 7
- Tailwind CSS v4
- React Router 7
- Axios
- Socket.IO client
- Framer Motion
- Recharts
- Leaflet / React Leaflet
- Three.js / React Three Fiber
- Lucide React

### Backend

- Node.js
- Express 5
- Socket.IO
- MongoDB + Mongoose
- JWT authentication
- bcrypt password hashing
- AES-based encryption middleware
- Nodemailer
- Twilio integration support (optional)

### AI service

- FastAPI
- scikit-learn
- NumPy
- pandas
- Pydantic

## Multilingual UI (i18n)

The UI supports **English (`en`)**, **Hindi (`hi`)**, and **Telugu (`te`)** across the app via the `t('...')` helper.

- Translation dictionary: `frontend/src/i18n/translations.js`
- i18n coverage audit (checks missing translation keys):

```bash
node tools/i18n-audit.mjs
```

## Voice symptom input (microphone)

The symptom entry page supports voice input via the **Web Speech API** (browser speech recognition):

- Works best on Chrome/Edge.
- Requires a **secure context** (`https://...`) or `http://localhost`.
- Ensure mic permissions are enabled for your dev URL.

If speech recognition is not available (browser/permission/secure-context), the UI falls back to typing and manual symptom selection.

## Backend API routes (main prefixes)

- `/api/auth`: register/login/current user/profile updates
- `/api/diagnosis`: ML proxy + diagnosis history + interpretation helpers
- `/api/hospitals`: hospital directory and metadata
- `/api/emergency`: emergency coordination + active emergencies
- `/api/consultations`: slots, booking, payment, confirmation, meeting lifecycle
- `/api/network`: network dashboards, branch updates, AI agent runs, transfer workflow
- `/api/patients`: Patient ID based lookup and longitudinal record support
- `/api/chatbot`: precaution chatbot
- `/api/sms`: optional Twilio SMS delivery and recent messages

## Core data model (MongoDB)

Primary models (see `backend/models/`):

- `User` (includes `role`, and `patientId` for patients)
- `Hospital`
- `Doctor`
- `Diagnosis`
- `Emergency`
- `Ambulance`
- `DoctorAvailability`
- `ConsultationBooking`
- `Payment`
- `Meeting`
- `TransferRequest`
- `HospitalOperationalUpdate`
- `NetworkNotification`
- `AgentRun`

## Local setup

### Prerequisites

- Node.js 18+
- Python 3.9+
- MongoDB running locally

### 1. Install dependencies

```bash
# frontend
cd frontend
npm install

# backend
cd ../backend
npm install

# ai service
cd ../ai-service
pip install -r requirements.txt
```

### 2. Configure backend environment

Use `backend/.env.example` as the starting point for `backend/.env`.

Minimum useful values:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/rural-health
JWT_SECRET=change-this-jwt-secret
ENCRYPTION_KEY=change-this-encryption-key
NETWORK_AGENT_INTERVAL_MS=120000
ML_SERVICE_URL=http://localhost:8000
SMS_PROVIDER=none
```

Notes:

- `SMS_PROVIDER=none` disables SMS cleanly for local development.
- Twilio, SMTP, meeting, and payment variables are optional unless you want those integrations active.

### 3. Seed demo data

```bash
cd backend
npm run seed
```

Important: `npm run seed` is **destructive for demo collections** (it clears and recreates core collections like hospitals/doctors/users/emergencies/transfers/notifications).

Seed creates demo-ready network data including:

- 5 hospitals (1 main + sub hospitals)
- 15 doctors
- 10 ambulances
- demo users for patient, doctor, main admin, and branch admin

If you have old patient accounts without `patientId`, you can backfill:

```bash
cd backend
npm run backfill:patient-ids
```

### 4. Start services

```bash
# terminal 1
cd ai-service
python main.py

# terminal 2
cd backend
npm start

# terminal 3
cd frontend
npm run dev
```

### 5. Local URLs

- Frontend: `http://localhost:5173` (if busy, Vite usually uses the next available port like `5174`)
- Backend API: `http://localhost:5000/api`
- FastAPI AI service: `http://localhost:8000`

## Demo credentials

After seeding:

- Patient: `patient@demo.com / password123`
- Doctor: `doctor@demo.com / password123`
- Main Admin: `admin@demo.com / password123`
- Branch Admin: `branch@demo.com / password123`

## Real-time behavior (Socket.IO)

Socket.IO powers:

- ambulance location + ETA events
- emergency updates
- transfer request creation + review updates
- network notifications

This is how dashboards stay synchronized during emergencies and transfer approvals.

## Suggested demo path

1. Log in as Branch Admin and submit a daily operations update.
2. Open the Main Admin dashboard and inspect live network status.
3. Trigger the AI monitoring agent manually (or wait for the interval).
4. Review and approve a transfer recommendation.
5. Trigger a patient emergency and observe ambulance + network coordination behavior.

## Troubleshooting (common demo issues)

- Backend says "port 5000 already in use": stop the old backend process, or change `PORT` in `backend/.env`. The backend also detects an existing healthy backend and exits cleanly to avoid crashes.
- `.env` missing warnings: ensure you have `backend/.env` (copy from `backend/.env.example`).
- "TWILIO_NOT_CONFIGURED": expected unless you configure Twilio or set `SMS_PROVIDER=none`.
- Voice input not working: ensure mic permissions are allowed for your dev URL and use `http://localhost` (or HTTPS). Web Speech API support varies by browser.
- AI predictions failing: ensure the AI service is running on `http://localhost:8000` and `ML_SERVICE_URL` matches.

## Important notes

- This codebase is optimized for a demoable MVP, not clinical production use.
- The diagnostic model is synthetic-data-based and should be treated as a prototype.
- The hospital-network agent is an explainable coordination engine for resource routing, not a medical authority.

## License

MIT
