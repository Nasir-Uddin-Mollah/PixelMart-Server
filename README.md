# PixelMart - Backend (Server)

PixelMart is a digital product marketplace where creators sell digital assets and buyers can discover, purchase, and download them securely. This repository contains the **Express + TypeScript backend API** for PixelMart, including authentication/authorization checks, product/order management, Stripe payment verification, webhooks, and role-based admin/seller/buyer endpoints.

## Live Links

- **Backend API (Live):** https://pixelmart-server-teal.vercel.app
- **Frontend (Live):** https://pixelmart-dusky.vercel.app
- **Frontend Repository:** https://github.com/Nasir-Uddin-Mollah/PixelMart

## Overview

The backend is built with **Express 5**, **TypeScript**, and **MongoDB (native driver)**. It does not own the login UI/session cookies; instead, the frontend (Better Auth) issues JWTs and this server verifies them using Better Auth JWKS. For sensitive actions, the server loads the fresh user record from MongoDB and enforces **role** and **account status** server-side.

Stripe payments use **real Stripe Checkout (test mode)**. The server computes prices from the database, prepares pending orders, verifies Stripe sessions before fulfillment, handles webhook confirmations, and stores payment records.

## Key Features

### Authentication & Authorization
- JWT verification via Better Auth JWKS (`/api/auth/jwks`)
- Fresh MongoDB user lookup on protected requests
- Role-based access control: **buyer**, **seller**, **admin**
- Blocked/suspended users are denied by auth middleware
- Server-side ownership checks (seller/admin where applicable)

### Users & Seller Applications
- Get current authenticated user (`/auth/me`)
- Apply for seller role (buyer -> pending application)
- Admin review seller applications (approve/reject)
- Admin user management: list users, change role, block/unblock

### Products & Categories
- Public product listing and product details
- Product filtering/search/sort support
- Seller/admin product management (create/update/delete with ownership rules)
- Category listing (public active categories)
- Admin category management (list all, create, activate/deactivate)

### Cart, Orders & Payments (Stripe)
- Cart API for buyers
- Checkout preparation from DB-priced products (server calculates amounts)
- Stripe session attachment/abandon handling
- Order confirmation endpoint verifies Stripe session before fulfillment
- Idempotent paid-order fulfillment (prevents duplicate processing)
- Stripe webhook handling (completed/expired/payment failed)
- Payment records stored in `payments` collection
- Buyer/seller/admin order endpoints
- Protected download endpoint for purchased digital products

### Reviews & Ratings
- Public product reviews and rating summary
- Authenticated purchase-verified review create/update
- One review per buyer per product
- Product rating average/count recalculated and stored

## Tech Stack

- **Runtime/Framework:** Node.js, Express 5, TypeScript
- **Database:** MongoDB (native driver)
- **Auth Verification:** `jose` (JWKS/JWT verification)
- **Payments:** Stripe
- **Deployment:** Vercel (serverless-compatible Express app)

## API Base URL

- **Local:** `http://localhost:5000/api/v1`
- **Live:** `https://pixelmart-server-teal.vercel.app/api/v1`

## Main API Modules

```text
/api/v1/auth         # Current user, seller application, admin user management
/api/v1/categories   # Public/admin category endpoints
/api/v1/products     # Product listing/details/seller-admin product actions
/api/v1/cart         # Buyer cart endpoints
/api/v1/orders       # Checkout prep, order confirmation, orders, downloads, Stripe webhooks
/api/v1/reviews      # Product reviews and purchase-verified review submission
/api/v1/sellers      # Admin seller application management
```

## Environment Variables

Create a `.env` file in the `pixelmart-server` folder (or copy from `.env.example`).

```env
PORT=5000
MONGODB_URI=
DB_NAME=pixelmart

# Frontend/Better Auth base URL used for JWKS verification
BETTER_AUTH_URL=http://localhost:3000

# Stripe (test mode)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# Frontend URL (CORS/origin reference)
FRONTEND_URL=http://localhost:3000
```

> **Important:** Do not commit `.env` or real secret values.

## Run Locally

### 1. Clone the repository
```bash
git clone https://github.com/Nasir-Uddin-Mollah/PixelMart-Server.git
cd PixelMart-Server
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment variables
- Copy `.env.example` to `.env`
- Fill in MongoDB, Better Auth URL, Stripe keys, and frontend URL

### 4. Start the development server
```bash
npm run dev
```

Server runs on: `http://localhost:5000` (or your configured `PORT`)

## Scripts

```bash
npm run dev         # Run with nodemon + tsx
npm run type-check  # TypeScript type check (no emit)
npm run build       # Compile TypeScript to dist
npm run start       # Run compiled server
```

## Stripe & Webhook Notes

- Stripe Checkout session creation is initiated from the frontend, but product/order pricing is prepared from the database on this backend.
- The backend verifies Stripe session/payment details before fulfilling orders.
- Webhook endpoint (mounted before JSON body parsing): `/api/v1/orders/webhook/stripe`
- For local webhook testing, use Stripe CLI and set `STRIPE_WEBHOOK_SECRET` to the CLI-provided secret.

## Deployment Notes (Vercel)

- The app is configured for Vercel deployment (`vercel.json` routes to `src/app.ts`).
- MongoDB connection is initialized through an Express middleware for serverless compatibility.
- `src/server.ts` only listens locally (not on Vercel).
- Set production environment variables in Vercel and redeploy after changes.

## Security Notes

- Never trust client-sent role, `userId`, price, or payment success.
- Role/account status checks are enforced server-side using fresh DB user data.
- Protected resources (admin/seller/buyer actions, downloads) require valid auth and authorization.

## License

This project was created for educational/assignment purposes.
