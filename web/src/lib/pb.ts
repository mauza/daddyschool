import PocketBase from "pocketbase";

// Same-origin in production (the SPA is served by PocketBase from pb_public).
// In dev, Vite proxies /api and /_ to a local PocketBase (see vite.config.ts).
const baseURL = import.meta.env.VITE_PB_URL || "/";

export const pb = new PocketBase(baseURL);

// Avoid auto-cancellation cancelling parallel dashboard loads.
pb.autoCancellation(false);

// If a request comes back 401 while we hold a token, the session has expired or
// was revoked — clear it so the app redirects to /login instead of silently
// failing every request.
pb.afterSend = (response, data) => {
  if (response.status === 401 && pb.authStore.isValid) {
    pb.authStore.clear();
  }
  return data;
};

export function fileURL(record: { id: string; collectionId: string }, filename: string, token?: string) {
  return pb.files.getURL(record, filename, token ? { token } : {});
}

// Protected file fields (e.g. submission attachments) need a short-lived file token.
export function getFileToken(): Promise<string> {
  return pb.files.getToken();
}
