import {
  ApolloClient,
  InMemoryCache,
  createHttpLink,
  from,
} from "@apollo/client";
import { setContext } from "@apollo/client/link/context";
import { onError } from "@apollo/client/link/error";

export const TOKEN_STORAGE_KEY = "activity_tracker_token";
export const USER_STORAGE_KEY = "activity_tracker_user";
export const SESSION_EXPIRED_EVENT = "activity-tracker:session-expired";

export const GRAPHQL_ENDPOINT = (
  import.meta.env?.VITE_GRAPHQL_URL || "http://localhost:4000/graphql"
).replace(/\/+$/, "");

const httpLink = createHttpLink({
  uri: GRAPHQL_ENDPOINT,
});

const authLink = setContext((_, { headers }) => {
  const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);

  return {
    headers: {
      ...headers,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  };
});

const errorLink = onError(({ graphQLErrors }) => {
  if (!graphQLErrors?.length) {
    return;
  }

  const hasAuthFailure = graphQLErrors.some(
    (err) => err.extensions?.code === "UNAUTHENTICATED"
  );

  if (hasAuthFailure && sessionStorage.getItem(TOKEN_STORAGE_KEY)) {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
  }
});

const client = new ApolloClient({
  link: from([errorLink, authLink, httpLink]),
  cache: new InMemoryCache(),
});

export default client;
