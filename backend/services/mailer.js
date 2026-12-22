const nodemailer = require("nodemailer");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let cachedTransporter = null;
let cachedConfigSignature = "";
let testTransporterOverride = null;

function isValidEmail(email) {
  if (typeof email !== "string") {
    return false;
  }
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

function normalizeRecipients(to) {
  const list = Array.isArray(to) ? to : [to];
  const seen = new Set();
  const valid = [];

  for (const item of list) {
    if (typeof item !== "string") {
      continue;
    }
    const normalized = item.trim().toLowerCase();
    if (!isValidEmail(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    valid.push(normalized);
  }

  return valid;
}

function readMailConfig() {
  const host = (process.env.SMTP_HOST || "").trim();
  const portRaw = (process.env.SMTP_PORT || "").trim();
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  const fromRaw = (process.env.SMTP_FROM || "").trim();

  const parsedPort = portRaw ? Number(portRaw) : 465;
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? parsedPort
      : 465;

  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
    fromRaw,
  };
}

function formatFromAddress(rawFrom) {
  const trimmed = typeof rawFrom === "string" ? rawFrom.trim() : "";
  if (!trimmed) {
    return "";
  }
  const bracketMatch = /<([^>]+)>/.exec(trimmed);
  if (bracketMatch) {
    const emailPart = bracketMatch[1].trim();
    return isValidEmail(emailPart) ? trimmed : "";
  }
  return isValidEmail(trimmed) ? `Activity Tracker <${trimmed}>` : "";
}

function assertMailConfig() {
  const config = readMailConfig();
  const missing = [];

  if (!config.host) missing.push("SMTP_HOST");
  if (!config.user) missing.push("SMTP_USER");
  if (!config.pass) missing.push("SMTP_PASS");
  if (!config.fromRaw) missing.push("SMTP_FROM");

  if (missing.length > 0) {
    throw new Error(
      `Missing required SMTP environment variable(s): ${missing.join(", ")}`
    );
  }

  const from = formatFromAddress(config.fromRaw);
  if (!from) {
    throw new Error("SMTP_FROM must contain a valid email address.");
  }

  return { config, from };
}

function sanitizeMailError(error, config) {
  let msg =
    error && typeof error.message === "string" && error.message.trim()
      ? error.message.trim()
      : "Unknown SMTP error";

  if (config?.pass) {
    msg = msg.split(config.pass).join("[REDACTED]");
  }
  if (config?.user) {
    msg = msg.split(config.user).join("[SMTP_USER]");
  }
  return msg;
}

/**
 * Lazily creates and reuses one Nodemailer transporter across warm Vercel
 * invocations without pooling sockets across serverless freezes.
 */
function getTransporter() {
  if (testTransporterOverride) {
    return testTransporterOverride;
  }

  const { config } = assertMailConfig();
  const signature = `${config.host}:${config.port}:${config.secure}:${config.user}`;

  if (cachedTransporter && cachedConfigSignature === signature) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  cachedConfigSignature = signature;

  return cachedTransporter;
}

function setTransporterForTesting(customTransporter = null) {
  testTransporterOverride = customTransporter;
}

function resetTransporterCache() {
  cachedTransporter = null;
  cachedConfigSignature = "";
}

async function verifyMailConfig() {
  const { config } = assertMailConfig();
  try {
    const transporter = getTransporter();
    await transporter.verify();
    return true;
  } catch (error) {
    throw new Error(
      `SMTP verification failed: ${sanitizeMailError(error, config)}`
    );
  }
}

async function sendMail({ to, subject, html, text, replyTo }) {
  const recipients = normalizeRecipients(to);
  if (recipients.length === 0) {
    throw new Error("At least one valid recipient email is required.");
  }

  const cleanSubject = typeof subject === "string" ? subject.trim() : "";
  if (!cleanSubject) {
    throw new Error("Email subject is required.");
  }

  const cleanHtml = typeof html === "string" ? html : "";
  const cleanText = typeof text === "string" ? text : "";
  if (!cleanHtml.trim() && !cleanText.trim()) {
    throw new Error("Email content (html or text) is required.");
  }

  let validatedReplyTo;
  if (replyTo !== undefined && replyTo !== null && String(replyTo).trim()) {
    const candidate = String(replyTo).trim().toLowerCase();
    if (!isValidEmail(candidate)) {
      throw new Error("replyTo must be a valid email address.");
    }
    validatedReplyTo = candidate;
  }

  const { config, from } = assertMailConfig();
  const transporter = getTransporter();

  try {
    const info = await transporter.sendMail({
      from,
      to: recipients.join(", "),
      subject: cleanSubject,
      text: cleanText || undefined,
      html: cleanHtml || undefined,
      ...(validatedReplyTo ? { replyTo: validatedReplyTo } : {}),
    });

    console.log(
      `[mailer] Sent email (messageId=${info?.messageId || "N/A"}, accepted=${JSON.stringify(
        info?.accepted || []
      )}, rejected=${JSON.stringify(info?.rejected || [])})`
    );

    return info;
  } catch (error) {
    throw new Error(
      `Email delivery failed: ${sanitizeMailError(error, config)}`
    );
  }
}

module.exports = {
  isValidEmail,
  sendMail,
  verifyMailConfig,
  setTransporterForTesting,
  resetTransporterCache,
};
