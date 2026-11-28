# SmartProp – Ready-to-run project

SmartProp is a Node.js + MongoDB real-estate listing application with buyer and seller accounts.

## Requirements
- Node.js 22.13 or newer
- MongoDB Community Server running locally, or a MongoDB Atlas connection string

## Setup (Windows PowerShell)
1. Extract this ZIP.
2. Open the `SmartProperty` folder in VS Code.
3. Open a terminal and run:
   ```powershell
   cd backend
   npm install
   Copy-Item .env.example .env
   ```
4. If using local MongoDB, keep the default URI in `.env`. For Atlas, replace `MONGODB_URI` with your connection string.
5. Start the app from the project root in another terminal (or return to root):
   ```powershell
   cd ..
   npm start
   ```
6. Open http://localhost:3000/ in your browser.

## Setup (macOS/Linux)
```bash
cd backend
npm install
cp .env.example .env
cd ..
npm start
```

## Demo flow
- Register one account as **Seller** and add a listing (a property image is optional).
- Register another account as **Buyer**.
- Browse properties, filter by location/type/budget, save favorites, compare listings, schedule visits, and send an enquiry on a seller-created listing.
- Log back in as the seller to view and reply to enquiries in the Seller Dashboard.

## Features in this build
- Buyer and seller registration/login with password hashing and session cookies
- MongoDB-backed property listings, favorites, comparison, visits and messaging
- Working homepage search filters that open the property results page
- Optional property image upload (PNG/JPG/WebP, maximum 2 MB per image; stored as a data URL in MongoDB)
- Seller enquiry inbox and replies
- Preference-based match score when property search filters are supplied
- Production cookie `Secure` flag when `NODE_ENV=production`

## Important notes
- Sample/demo properties are seeded automatically. They do not belong to a registered seller, so buyer enquiries are enabled for listings created by a seller account.
- The displayed estimated price field is currently a listing-price baseline, **not** a trained machine-learning prediction. A genuine price-prediction model needs a suitable dataset, training and evaluation before it should be presented as ML.
- No admin account or document-verification workflow is included in this build.
- Never commit `.env` or publish MongoDB credentials. The ZIP intentionally excludes `.env` and `node_modules`.

## Validation
Run `npm run check` from the project root to check JavaScript syntax.
