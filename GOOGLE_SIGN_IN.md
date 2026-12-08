# Google sign-in configuration

## Expo web preview with the production API

The live API uses `https://api.hand2mart.com/api/auth/google/callback` as its Google callback. After Google consent, the backend sends the browser to `/auth/callback` on the approved preview origin. The preview exchanges the one-time code with the same live API.

1. Deploy the backend version that reads `FRONTEND_ORIGINS` for both OAuth and CORS. Add `http://localhost:8081` to that comma-separated setting in the production backend environment, preserving any existing entries, and restart the API. For a hosted preview, use its exact HTTPS origin instead.
2. Set `EXPO_PUBLIC_API_BASE=https://api.hand2mart.com` in `Native_Main/.env.development.local`.
3. Run `npx expo start --web --port 8081 --clear` from `Native_Main`. Open `http://localhost:8081/Profile` and select **Continue with Google**. Use the same hostname and port you allowed on the backend.

Keep the API callback registered on the Google OAuth web client. The preview URL belongs in the backend's `FRONTEND_ORIGINS` setting. Remove temporary preview origins from the deployed setting when testing is finished.

## Current local web preview

The temporary sign-in setup sends the browser back to the Expo web preview at `http://localhost:8081`.

Set these values in `H2M-MVP-1-backend/.env`:

```dotenv
NODE_ENV=development
PORT=3001
FRONTEND_URL=http://localhost:8081
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback
```

Set this value in `Native_Main/.env.development.local`:

```dotenv
EXPO_PUBLIC_API_BASE=http://localhost:3001
```

Add `http://localhost:3001/auth/google/callback` to **Authorized redirect URIs** for the Google OAuth web client. Google matches the scheme, host, port, and path exactly. Keep `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the backend environment. [Google OAuth documentation](https://developers.google.com/identity/protocols/oauth2/web-server)

Restart the backend with `npm run dev` from `H2M-MVP-1-backend`. Start the preview from `Native_Main`:

```bash
npx expo start --web --port 8081 --clear
```

Open `http://localhost:8081/Profile` and select **Continue with Google**. The redirect sequence is:

1. The preview requests `http://localhost:3001/api/auth/google` with `frontend=http://localhost:8081`.
2. Google sends the browser to `http://localhost:3001/auth/google/callback`.
3. The backend sends the browser to `http://localhost:8081/auth/callback`. The app exchanges the one-time code, then opens Profile.

Use `localhost` consistently for the API and Google callback so the OAuth state cookie stays on the same host.

If Google sign-in is cancelled or fails, the backend returns to `/auth?error=…` on the selected frontend. The app handles that route in [`app/auth/index.tsx`](app/auth/index.tsx) and returns to Profile with a sign-in error message.

Before testing, check `http://localhost:3001/api/health`. The response should include `"database":"connected"`. The backend needs PostgreSQL to find or create the Google account after consent.

## Restore the settings from before this test

1. Remove the temporary `FRONTEND_URL=http://localhost:8081` line from `H2M-MVP-1-backend/.env`. The file had no `FRONTEND_URL` entry before this test.
2. Restore `EXPO_PUBLIC_API_BASE=http://127.0.0.1:3001` in `Native_Main/.env.development.local`.
3. Restart the backend and Expo preview so both pick up the restored values.

`GOOGLE_CALLBACK_URL`, `NODE_ENV`, and `PORT` kept their original values during this test. These rollback steps apply to the local workspace.

## Where to make future changes

- **App sign-in and code exchange** [`services/auth.service.ts`](services/auth.service.ts) and [`app/auth/callback.tsx`](app/auth/callback.tsx).
- **API origin** [`config/api.ts`](config/api.ts). It reads `EXPO_PUBLIC_API_BASE` on web and also supports `EXPO_PUBLIC_NATIVE_API_BASE` on mobile.
- **Backend return origin and callback** [`auth.routes.ts`](../H2M-MVP-1-backend/src/routes/auth.routes.ts) and [`auth.controller.ts`](../H2M-MVP-1-backend/src/controllers/auth.controller.ts).
- **Hosted previews** Add the exact HTTPS origin to `FRONTEND_ORIGINS` to allow both the OAuth return and CORS. Keep the Google-authorized callback on the backend.
- **Native apps** Installed Android and iOS builds use `h2mnative://auth/callback` to return to the app. This is separate from the web preview return URL.
