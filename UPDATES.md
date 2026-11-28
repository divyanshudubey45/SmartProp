# Changes made in this delivery

## Fixed / added
- Replaced the homepage search alert with working location, property-type and budget filters that open the buyer property results page.
- Added optional seller property photo upload for PNG, JPG and WebP images (2 MB maximum).
- Displayed uploaded property photos in property cards, seller listings and property details.
- Added seller-side buyer enquiry inbox and reply support.
- Changed enquiries to store sender and receiver IDs so messages are delivered to the actual listing owner.
- Added a weighted preference-match calculation to the property API when search preferences are supplied; removed fixed sample match percentages from API responses.
- Changed the displayed estimated-price field to use the listing price as a baseline rather than implying an untrained ML prediction.
- Added the production-only Secure cookie attribute.
- Added a setup README and JavaScript syntax-check command.

## Cleanup
- Removed `node_modules` directories from the ZIP; install dependencies with `npm install` inside `backend`.
- Removed the local `.env` file; create it from `backend/.env.example`.
- Removed editor-specific `.vscode` settings.

## Verification boundary
- JavaScript syntax checks passed using `npm run check`.
- HTML files were parsed and no duplicate element IDs were found.
- Full browser + MongoDB end-to-end testing could not be run in this environment because a MongoDB server (`mongod`) is not installed. Start MongoDB locally or configure Atlas before running the app.

## Not included / future work
- A trained ML property-price prediction model (requires a real dataset, training and evaluation).
- Admin approval and document-verification workflow.
- Live chat / Socket.IO, map integration and automated test suite.
