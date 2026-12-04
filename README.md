# Pulse — Mobile + Backend Engineering Assessment

**Pulse** is a compact paid audio-call app where callers spend wallet credits to talk to listeners, billed per minute at ₹1/min.

---

## Technical Stack & Architecture

- **Backend**: Node.js + Express + TypeScript + MongoDB (Mongoose)
- **Testing**: Jest + Supertest + `mongodb-memory-server` (Zero setup required for automated tests)
- **Android Client**: Kotlin + Jetpack Compose + ViewModel + Coroutines + Retrofit + OkHttp + Material 3

---

## Quick Start Guide

### 1. Prerequisites
- **Node.js**: v18 or higher (v24 tested)
- **MongoDB**: Local MongoDB instance running at `mongodb://127.0.0.1:27017` (or custom `MONGO_URI` environment variable).
- **Android Studio**: Ladybug / 2024.2+ with JDK 17+

---

### 2. Backend Setup & Run

Navigate to the `backend` directory:

```bash
cd backend

# Install dependencies
npm install

# Start the development server
npm start
```

The backend server will launch at:
`http://localhost:3000`

> **Note**: Database auto-seeds the default caller (`+910000000001` with ₹0 balance) and default listener (`Asha`).

---

### 3. Running Automated Backend Tests

The backend test suite uses `mongodb-memory-server` so it runs in-memory without needing a running MongoDB daemon.

```bash
cd backend
npm test
```

#### Required Tests Verified by Suite:
1. **Double Heartbeat Idempotency**: Sending multiple heartbeats within the same 60-second window only charges ₹1 for Minute 1.
2. **Zero Balance Auto-End**: When wallet balance reaches ₹0 at a minute boundary, the call auto-terminates with status `ENDED_ZERO_BALANCE` with zero extra debit or negative balance.

---

### 4. Running the Android Client

1. Open the root `H:\Pulse_assessment` directory in **Android Studio**.
2. Build & Run the `:app` module on an Android Emulator or connected physical device.
3. The Android app targets `http://10.0.2.2:3000/` (standard Android Emulator host loopback).

---

## Test Accounts & Walkthrough

### Test Account Credentials
- **Seeded Caller Phone**: `+910000000001`
- **Initial Balance**: ₹0
- **Mock OTP Code**: `123456`
- **Seeded Listener**: `Asha` (Rate: ₹1 / started minute)

### How to Test the Call Flow
1. **Login**: Enter phone `+910000000001`. Tap **Send OTP**. Tap the dev helper box or enter OTP `123456`.
2. **Verify Wallet**: Initial wallet balance is `₹0`.
3. **Top Up**: Tap **+₹5** quick button (or custom top-up). Balance updates to `₹5`.
4. **Start Call**: Tap **Call Asha**. Notice the button disables (`isStarting` guard prevents double-tap).
5. **In-Call Screen**:
   - Minute 1 starts immediately -> ₹1 is debited on connect -> Balance becomes `₹4`.
   - Live timer counts up (`00:15`, `00:30`, etc.).
   - Every 15 seconds, the app sends a heartbeat to the server.
   - At `01:01` (Minute 2 start), heartbeat debits ₹1 -> Balance updates live to `₹3`.
6. **Auto-End Verification**:
   - If balance reaches ₹0 (e.g. top up ₹1 and start a call), at `01:01` the server auto-ends the call with status `ENDED_ZERO_BALANCE`.
   - The app displays a clear dialog: *"Call ended: Wallet balance reached ₹0"*.

---

## Backend API Shapes

### 1. Request OTP
- **POST** `/auth/otp/request`
- **Request Body**: `{ "phone": "+910000000001" }`
- **Response**: `{ "success": true, "message": "OTP sent", "otp": "123456" }`

### 2. Verify OTP
- **POST** `/auth/otp/verify`
- **Request Body**: `{ "phone": "+910000000001", "code": "123456" }`
- **Response**: `{ "success": true, "token": "token_...", "user": { "id": "...", "phone": "+910000000001", "balance": 0 } }`

### 3. Get Wallet Balance
- **GET** `/wallet`
- **Header**: `Authorization: Bearer <token>`
- **Response**: `{ "balance": 5, "currency": "INR" }`

### 4. Wallet Top-up
- **POST** `/wallet/topups`
- **Header**: `Authorization: Bearer <token>`
- **Request Body**: `{ "amount": 5 }`
- **Response**: `{ "success": true, "balance": 5, "amount_added": 5 }`

### 5. Start Call
- **POST** `/calls`
- **Header**: `Authorization: Bearer <token>`
- **Request Body**: `{ "listener_id": "listener_asha_id" }`
- **Response**: `{ "id": "call_id", "status": "CONNECTED", "current_minute": 1, "balance": 4 }`

### 6. Call Heartbeat
- **POST** `/calls/:id/heartbeat`
- **Header**: `Authorization: Bearer <token>`
- **Response (Same minute)**: `{ "id": "call_id", "status": "CONNECTED", "elapsed_seconds": 30, "current_minute": 1, "billed_minutes": 1, "balance": 4 }`
- **Response (Zero balance auto-end)**: `{ "id": "call_id", "status": "ENDED_ZERO_BALANCE", "elapsed_seconds": 65, "current_minute": 2, "billed_minutes": 1, "balance": 0 }`

### 7. End Call
- **POST** `/calls/:id/end`
- **Header**: `Authorization: Bearer <token>`
- **Response**: `{ "id": "call_id", "status": "ENDED", "elapsed_seconds": 45, "total_billed": 1, "balance": 4 }`
