require("dotenv").config();

const { createClient } = require("graphql-sse");

const SUBSCRIPTION_QUERIES = {
  dailyWorkEntryCreated: `
    subscription DailyWorkEntryCreated {
      dailyWorkEntryCreated {
        id
        description
        workDate
        createdAt
        user { id name email }
        task { id title }
        createdBy { id name role }
      }
    }
  `,
  taskCreated: `
    subscription TaskCreated {
      taskCreated {
        id
        title
        description
        status
        priority
        deadline
        createdAt
        createdBy { id name role }
        assignedTo { id name email }
      }
    }
  `,
  taskStatusUpdated: `
    subscription TaskStatusUpdated {
      taskStatusUpdated {
        id
        title
        status
        updatedAt
        createdBy { id name role }
        assignedTo { id name email }
      }
    }
  `,
};

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith("--")) {
      const name = key.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      args[name] = val;
    }
  }
  return args;
}

async function loginForToken(graphqlUrl, email, password) {
  const res = await fetch(graphqlUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `mutation Login($email: String!, $password: String!) {
        login(email: $email, password: $password) {
          token
          user { id name email role }
        }
      }`,
      variables: { email, password },
    }),
  });
  const json = await res.json();
  if (json.errors?.length || !json.data?.login?.token) {
    throw new Error(json.errors?.[0]?.message || "Login failed.");
  }
  return json.data.login;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseUrl = (args.url || process.env.BACKEND_URL || "http://localhost:4000").replace(
    /\/+$/,
    ""
  );
  const graphqlUrl = `${baseUrl}/graphql`;
  const sseUrl = `${baseUrl}/graphql/stream`;
  const subKey = args.sub || "all";

  let token = (args.token || process.env.JWT_TOKEN || "").replace(/^Bearer\s+/i, "");

  if (!token) {
    const email = args.email || process.env.TEST_EMAIL;
    const password = args.password || process.env.TEST_PASSWORD;
    if (!email || !password) {
      console.error(
        "Usage: node scripts/testSseSubscriptions.js --url http://localhost:4000 --email <email> --password <password> [--sub all|dailyWorkEntryCreated|taskCreated|taskStatusUpdated]"
      );
      process.exit(1);
    }
    const authPayload = await loginForToken(graphqlUrl, email, password);
    token = authPayload.token;
    console.log(
      `Authenticated as ${authPayload.user.name} (${authPayload.user.role})`
    );
  }

  const targets =
    subKey === "all"
      ? Object.keys(SUBSCRIPTION_QUERIES)
      : SUBSCRIPTION_QUERIES[subKey]
      ? [subKey]
      : null;

  if (!targets) {
    console.error(
      `Unknown --sub "${subKey}". Choose all, dailyWorkEntryCreated, taskCreated, or taskStatusUpdated.`
    );
    process.exit(1);
  }

  const client = createClient({
    url: sseUrl,
    headers: {
      Authorization: `Bearer ${token}`,
      Origin: process.env.ORIGIN || "http://localhost:5173",
    },
    retryAttempts: 3,
  });

  const unsubscribers = [];
  console.log(`Connecting SSE client to ${sseUrl} for: ${targets.join(", ")}`);

  for (const name of targets) {
    const unsub = client.subscribe(
      { query: SUBSCRIPTION_QUERIES[name] },
      {
        next: (payload) => {
          console.log(
            `\n[${new Date().toISOString()}] [${name}]`,
            JSON.stringify(payload, null, 2)
          );
        },
        error: (err) => {
          console.error(`[${name}] SSE error:`, err.message || err);
        },
        complete: () => {
          console.log(`[${name}] SSE stream completed.`);
        },
      },
      {
        connected: () => {
          console.log(`[${name}] SSE stream connected.`);
        },
      }
    );
    unsubscribers.push(unsub);
  }

  const shutdown = async () => {
    console.log("\nDisconnecting SSE client...");
    for (const unsub of unsubscribers) {
      unsub();
    }
    await client.dispose();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("SSE test client failed:", err.message);
  process.exit(1);
});
