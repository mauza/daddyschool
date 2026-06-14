import PocketBase from "pocketbase";

// Same-origin in production (the SPA is served by PocketBase from pb_public).
// In dev, Vite proxies /api and /_ to a local PocketBase (see vite.config.ts).
const baseURL = import.meta.env.VITE_PB_URL || "/";

export const pb = new PocketBase(baseURL);

// Avoid auto-cancellation cancelling parallel dashboard loads.
pb.autoCancellation(false);

export function fileURL(record: { id: string; collectionId: string }, filename: string) {
  return pb.files.getURL(record, filename);
}
