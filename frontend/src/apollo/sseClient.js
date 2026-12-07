import { createClient } from "graphql-sse";
import {
  GRAPHQL_ENDPOINT,
  SESSION_EXPIRED_EVENT,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from "./client";

export const SSE_ENDPOINT = (
  import.meta.env?.VITE_SSE_URL || `${GRAPHQL_ENDPOINT}/stream`
).replace(/\/+$/, "");

export function createActivitySseClient() {
  return createClient({
    url: SSE_ENDPOINT,
    singleConnection: false,
    retryAttempts: 5,
    retry: (retries) => {
      const delayMs = Math.min(1000 * 2 ** retries, 15000);
      return new Promise((resolve) => setTimeout(resolve, delayMs));
    },
    headers: () => {
      const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
    fetchFn: async (input, init) => {
      const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) {
        throw new Error("Missing authentication token for SSE stream.");
      }

      const response = await fetch(input, init);

      if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        sessionStorage.removeItem(USER_STORAGE_KEY);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        }
        throw new Error("Authentication rejected for SSE stream.");
      }

      return response;
    },
  });
}
