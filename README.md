# 🔐 Encrypted Drive Vault with Blockchain Audit

A **client-side encrypted file vault** that uploads encrypted files to **Google Drive** and records **immutable audit logs on a local blockchain**.

- 🔐 Encryption happens **entirely in the browser**
- ☁️ Files are stored **encrypted** on Google Drive
- ⛓️ Upload & decrypt actions are logged on a **local Ethereum chain**
- ❌ No backend
- ❌ No browser wallet required (dev mode)

---

## ✨ Features

- Client-side AES-GCM encryption (password-based)
- Encrypted files stored as `.enc` on Google Drive
- Local blockchain audit logs (`UPLOAD`, `DECRYPT`)
- Audit logs displayed directly in the UI
- Zero-knowledge design (no passwords or file contents logged)

---

## 🧱 Tech Stack

- **Frontend:** React (Vite)
- **Crypto:** Web Crypto API
- **Storage:** Google Drive API
- **Blockchain:** Local Ethereum node (Hardhat / Anvil)
- **Blockchain SDK:** ethers.js v6

---

## 📦 Prerequisites

Make sure you have:

- Node.js **18+**
- npm
- A Google Cloud project with:
  - OAuth Client ID
  - Google Drive API enabled

---

## 🔑 Google Setup

1. Go to **Google Cloud Console**
2. Enable **Google Drive API**
3. Create an **OAuth 2.0 Client ID**
4. Add this to your `.env` file:

```env
VITE_GOOGLE_CLIENT_ID=YOUR_CLIENT_ID_HERE


for blockchain see audit-chain
