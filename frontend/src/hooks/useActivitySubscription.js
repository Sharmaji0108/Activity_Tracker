import { useEffect, useRef, useState } from "react";
import { useApolloClient } from "@apollo/client";
import { createActivitySseClient } from "../apollo/sseClient";
import { useAuth } from "../context/AuthContext";
import { ACTIVITY_UPDATED_SUBSCRIPTION } from "../graphql/subscriptions";

const QUERY_NAMES_BY_EVENT = {
  EMPLOYEE_CREATED: ["Users", "Employees"],
  EMPLOYEE_DEACTIVATED: ["Users", "Employees"],
  EMPLOYEE_REACTIVATED: ["Users", "Employees"],
  EMPLOYEE_DELETED: ["Users", "Employees", "Tasks", "DailyWorkEntries", "AdminDailySummary"],
  TASK_CREATED: ["Tasks", "AdminDailySummary"],
  TASK_STATUS_UPDATED: ["Tasks"],
  DAILY_WORK_CREATED: ["DailyWorkEntries", "AdminDailySummary"],
  DAILY_WORK_SEEN: ["DailyWorkEntries"],
};

export function useActivitySubscription() {
  const apolloClient = useApolloClient();
  const { isAuthenticated, token, role } = useAuth();
  const [connectionStatus, setConnectionStatus] = useState("idle");
  const [lastEvent, setLastEvent] = useState(null);
  const sseClientRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setConnectionStatus("idle");
      return undefined;
    }

    let isActive = true;
    const sseClient = createActivitySseClient();
    sseClientRef.current = sseClient;

    const unsubscribe = sseClient.subscribe(
      { query: ACTIVITY_UPDATED_SUBSCRIPTION },
      {
        next: (result) => {
          if (!isActive) {
            return;
          }

          if (result?.errors?.length) {
            const hasAuthError = result.errors.some(
              (err) => err.extensions?.code === "UNAUTHENTICATED"
            );
            if (hasAuthError) {
              setConnectionStatus("error");
            }
            return;
          }

          const event = result?.data?.activityUpdated;
          if (!event) {
            return;
          }

          if (!(event.type === "DAILY_WORK_SEEN" && role === "ADMIN")) {
            setLastEvent(event);
          }

          const targetQueries = QUERY_NAMES_BY_EVENT[event.type];
          if (targetQueries?.length) {
            apolloClient
              .refetchQueries({
                include: targetQueries,
              })
              .catch(() => {});
          }
        },
        error: () => {
          if (isActive) {
            setConnectionStatus("error");
          }
        },
        complete: () => {
          if (isActive) {
            setConnectionStatus("idle");
          }
        },
      },
      {
        connecting: (reconnecting) => {
          if (isActive) {
            setConnectionStatus(reconnecting ? "reconnecting" : "connecting");
          }
        },
        connected: () => {
          if (isActive) {
            setConnectionStatus("connected");
          }
        },
      }
    );

    return () => {
      isActive = false;
      unsubscribe();
      sseClient.dispose();
      if (sseClientRef.current === sseClient) {
        sseClientRef.current = null;
      }
    };
  }, [isAuthenticated, token, role, apolloClient]);

  return {
    connectionStatus,
    lastEvent,
    clearLastEvent: () => setLastEvent(null),
  };
}
