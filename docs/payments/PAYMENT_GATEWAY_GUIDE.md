# Fine Payment Gateway Guide (PayHere + Cash + Bank Transfer)

## 1. Architecture Overview

The Thalahena Public Library Management System supports three fine settlement methods integrated with the existing `fines`, `transactions`, `users`, and `notifications` tables:

1. **Online Payment (PayHere Checkout API)** — Server-side order creation, server-side MD5 hash generation, redirect to PayHere Checkout, and server-to-server `md5sig`-verified callback (`POST /api/payments/payhere/notify`).
2. **Payment at Library (Cash)** — Staff/Admin-only cash collection at the Circulation Desk with exact-amount validation, pessimistic fine locking, instant receipt generation, and member notification.
3. **Bank Transfer (Slip Upload + Staff Verification)** — Member transfers to the library's official bank account and uploads a bank slip (`JPG`, `PNG`, or `PDF`, max 5 MB). Status starts at `PENDING_VERIFICATION` and the fine remains `UNPAID` until authorized staff independently verifies the bank statement and approves or rejects the request.

---

## 2. Database Schema

Two new JPA-managed tables extend the existing `fines` table without breaking backward compatibility:

- **`fine_payments`**: Stores each payment transaction (`payment_id`, `payment_reference`, `receipt_number`, `member_id`, `amount`, `currency`, `payment_method`, `payment_status`, `gateway_order_id`, `gateway_payment_id`, `gateway_status_code`, `bank_name`, `bank_reference`, `transaction_date`, `receipt_file_path`, `notes`, `received_by_staff_id`, `verified_by_staff_id`, `rejection_reason`, `created_at`, `updated_at`, `verified_at`).
- **`fine_payment_allocations`**: Join table (`payment_id`, `fine_id`, `allocated_amount`) allowing a single payment to settle one or multiple fines without duplicating payment records.

Hibernate (`spring.jpa.hibernate.ddl-auto=update`) automatically creates these tables on startup. No sensitive card numbers or online banking credentials are ever stored.

---

## 3. PayHere Setup (Sandbox & Live)

Official docs: https://support.payhere.lk/api-%26-mobile-sdk/checkout-api

- **Sandbox Checkout URL:** `https://sandbox.payhere.lk/pay/checkout`
- **Live Checkout URL:** `https://www.payhere.lk/pay/checkout`

### Steps to Configure PayHere Sandbox
1. Create a Sandbox Merchant account at https://sandbox.payhere.lk.
2. In **Integrations → Domains & Credentials**, add your allowed domain/origin and generate a **Merchant Secret**.
3. Copy your **Merchant ID** and **Merchant Secret**.
4. Set environment variables before starting Spring Boot (never commit real secrets to Git; see `.env.example`):

```powershell
$env:PAYHERE_MERCHANT_ID = "your_sandbox_merchant_id"
$env:PAYHERE_MERCHANT_SECRET = "your_sandbox_merchant_secret"
$env:PAYHERE_SANDBOX = "true"
$env:PAYHERE_RETURN_URL = "http://localhost:5173/member/fines?payment=return"
$env:PAYHERE_CANCEL_URL = "http://localhost:5173/member/fines?payment=cancel"
$env:PAYHERE_NOTIFY_URL = "https://<your-public-https-tunnel>/api/payments/payhere/notify"
```

### Public Notify URL Requirement
PayHere sends server-to-server payment notifications (`POST /api/payments/payhere/notify`) directly from PayHere's servers. **PayHere cannot reach `localhost`.**
- For local Sandbox testing, expose port `8081` using a temporary HTTPS tunnel (e.g., `ngrok http 8081` or Cloudflare Tunnel) and set `PAYHERE_NOTIFY_URL=https://<tunnel-host>/api/payments/payhere/notify`.
- Never expose your MySQL port (`3306`) or real credentials through the tunnel.
- Never trust the frontend `return_url` as proof of payment; fines are marked `PAID` **only** when `POST /api/payments/payhere/notify` passes signature, merchant ID, currency, amount, and `status_code = 2` verification.

---

## 4. Environment Variables

See `.env.example` in the repository root:

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PAYHERE_MERCHANT_ID` | PayHere Merchant ID | *(empty — disables PayHere initiate)* |
| `PAYHERE_MERCHANT_SECRET` | PayHere Merchant Secret (**backend-only**) | *(empty)* |
| `PAYHERE_SANDBOX` | `true` for Sandbox, `false` for Live | `true` |
| `PAYHERE_RETURN_URL` | Frontend return URL after checkout | `http://localhost:5173/member/fines?payment=return` |
| `PAYHERE_CANCEL_URL` | Frontend cancel URL | `http://localhost:5173/member/fines?payment=cancel` |
| `PAYHERE_NOTIFY_URL` | Public HTTPS webhook for PayHere notifications | `http://localhost:8081/api/payments/payhere/notify` |
| `LIBRARY_BANK_NAME` | Official library bank name | `Bank of Ceylon (BOC)` |
| `LIBRARY_BANK_BRANCH` | Official library bank branch | `Battaramulla / Thalahena Branch` |
| `LIBRARY_BANK_ACCOUNT_NAME` | Official account holder name | `Thalahena Public Library Fine Collection Account` |
| `LIBRARY_BANK_ACCOUNT_NUMBER` | Official account number | `000123456789` |

---

## 5. API Endpoints

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/member/fines` | Authenticated | Member's fines, totals, and bank account info |
| `GET` | `/api/member/payments` | Authenticated | Member's payment history |
| `POST` | `/api/payments/payhere/initiate` | Authenticated | Create `PENDING` order & return server-signed PayHere checkout payload |
| `POST` | `/api/payments/payhere/notify` | Public (PayHere `md5sig`) | Verify PayHere callback and settle fines on `status_code = 2` |
| `GET` | `/api/payments/{paymentId}/status` | Owner / Staff / Admin | Check payment status |
| `GET` | `/api/payments/{paymentId}/receipt` | Owner / Staff / Admin | Confirmed official receipt (`SUCCESS` payments only) |
| `GET` | `/api/payments/{paymentId}/slip` | Owner / Staff / Admin | View/download uploaded bank slip |
| `POST` | `/api/payments/bank-transfer/submit` | Authenticated | Submit bank transfer details + slip (`PENDING_VERIFICATION`) |
| `GET` | `/api/staff/payments` | Staff / Admin | Search & filter all payments |
| `GET` | `/api/staff/payments/stats` | Staff / Admin | Payment summary metrics |
| `GET` | `/api/staff/payments/bank-transfers` | Staff / Admin | List bank transfer requests |
| `PUT` | `/api/staff/payments/bank-transfers/{id}/approve` | Staff / Admin | Approve verified transfer, mark fines `PAID`, issue receipt |
| `PUT` | `/api/staff/payments/bank-transfers/{id}/reject` | Staff / Admin | Reject transfer with reason, keep fines `UNPAID` |
| `POST` | `/api/staff/payments/cash` | Staff / Admin | Record cash payment, mark fines `PAID`, issue receipt |

---

## 6. Staff Operational Procedures

### Cash Payment Procedure
1. Open **Payments → Record Cash Payment**.
2. Locate the member's unpaid fine and click **Collect Cash**.
3. Collect the exact outstanding amount in LKR, enter the amount received and optional notes, and click **Confirm Cash Payment**.
4. The system marks the fine `PAID`, records the staff member's ID, generates a unique `RCP-...` receipt, and notifies the member.

### Bank Transfer Verification Procedure
1. Open **Payments → Bank Transfer Verification**.
2. Click **View Slip** to inspect the uploaded bank receipt and note the bank reference number, date, and amount.
3. Independently verify the credit on the library's official bank statement.
4. Click **Approve** (marks fine `PAID`, generates receipt, notifies member) or **Reject** with a clear rejection reason (keeps fine `UNPAID`, notifies member).

---

## 7. Testing Instructions

```powershell
# Run backend JUnit 5 + MockMvc tests (uses isolated H2 test profile)
cd ThalahenaPublicLibrarydemo
.\mvnw.cmd test

# Build frontend production bundle
cd ..\frontend
npm run build
```

---

## 8. Deployment Requirements
- Use HTTPS for both frontend and backend in production.
- Inject `PAYHERE_MERCHANT_ID` and `PAYHERE_MERCHANT_SECRET` via secure runtime secrets / environment variables.
- Ensure `upload.path` points to a persistent, non-public directory (receipt slips are served exclusively through the authenticated `/api/payments/{paymentId}/slip` endpoint, never via `/uploads/**`).
- Set `PAYHERE_SANDBOX=false` only after completing full Sandbox verification.
