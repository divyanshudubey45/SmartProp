# SmartProp Frontend and Backend

The project is organized into two folders:

- `frontend/` contains the static website, styles, scripts, images, and buyer/seller pages.
- `backend/` contains the Node.js API, MongoDB dependencies, and environment configuration.

The Node.js server uses the official MongoDB Node.js driver. It creates collections and indexes automatically and inserts the four sample properties when they are missing.

## Configure MongoDB

Requires Node.js 22.13 or newer and a reachable MongoDB deployment. For local MongoDB, use the URI in `backend/.env.example`. For MongoDB Atlas, put your Atlas connection string in `backend/.env` and allow your machine's IP in Atlas Network Access. Keep credentials in `.env`; it is ignored by Git.

From the project root, configure and start SmartProp:

```powershell
Copy-Item backend\.env.example backend\.env
npm.cmd --prefix backend install
node main.js
```

`main.js` is the project entry point. Running it starts the Node.js backend, which serves the complete frontend and API. Open `http://localhost:3000` or `http://localhost:3000/main.html` to use the main page, then navigate to registration, login, and the other pages using the site's links. `npm.cmd start` runs the same main file. Keep the terminal running while using SmartProp. The server reports an error and exits if MongoDB cannot be reached; it does not fall back to SQLite or browser storage.

### Run from VS Code

Open the project root folder in VS Code, open **Run and Debug**, select **Run SmartProp**, and press **F5**. VS Code starts `main.js` and opens the main page after the server reports it is ready. If port 3000 is already in use by another SmartProp server, stop that server first to avoid a port conflict.

## Collections

- `users` stores accounts and salted scrypt password hashes.
- `sessions` stores hashed session tokens with automatic expiration.
- `properties` stores sample and seller-owned listings.
- `favorites` stores buyer-to-property favorites.
- `compares` stores up to three selected properties per buyer.
- `visits` stores scheduled property visits.
- `messages` stores buyer enquiries.

## API routes

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/properties`, `GET /api/properties/:id`
- `GET /api/favorites`, `POST /api/favorites`, `DELETE /api/favorites/:propertyId`
- `GET /api/compare`, `PUT /api/compare`
- `GET /api/visits`, `POST /api/visits`, `DELETE /api/visits/:id`
- `GET /api/messages`, `POST /api/messages`
- `PUT /api/profile`, `PUT /api/password`
- Seller-only: `GET /api/my/properties`, `POST /api/properties`, `PUT /api/properties/:id`, `DELETE /api/properties/:id`

The frontend uses the API for accounts, listings, favorites, comparisons, visits, and messages. Private records are scoped to the signed-in account.