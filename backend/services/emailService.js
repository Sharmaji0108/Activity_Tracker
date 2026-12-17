const nodemailer = require("nodemailer");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getSmtpConfig() {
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

function getMissingSmtpVars(config) {
  const missing = [];
  if (!config.host) missing.push("SMTP_HOST");
  if (!config.user) missing.push("SMTP_USER");
  if (!config.pass) missing.push("SMTP_PASS");
  if (!config.fromRaw) missing.push("SMTP_FROM");
  return missing;
}

function isEmailConfigured() {
  return getMissingSmtpVars(getSmtpConfig()).length === 0;
}

function isValidEmailAddress(email) {
  if (typeof email !== "string") {
    return false;
  }
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

function normalizeRecipientList(to) {
  const list = Array.isArray(to) ? to : [to];
  const seen = new Set();
  const valid = [];

  for (const item of list) {
    if (typeof item !== "string") {
      continue;
    }
    const normalized = item.trim().toLowerCase();
    if (!isValidEmailAddress(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    valid.push(normalized);
  }

  return valid;
}

function formatSenderFrom(rawFrom) {
  const trimmed = typeof rawFrom === "string" ? rawFrom.trim() : "";
  if (!trimmed) {
    return "";
  }
  const bracketMatch = /<([^>]+)>/.exec(trimmed);
  const address = (bracketMatch ? bracketMatch[1] : trimmed).trim();
  if (!isValidEmailAddress(address)) {
    return "";
  }
  return `Activity Tracker <${address}>`;
}

function createSmtpTransporter() {
  const config = getSmtpConfig();
  return nodemailer.createTransport({
    host: config.host || "smtp.gmail.com",
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
}

const transporter = createSmtpTransporter();
let testTransporterOverride = null;

function getActiveTransporter() {
  return testTransporterOverride || transporter;
}

function resetTransporterForTesting(customTransporter = null) {
  testTransporterOverride = customTransporter;
}

function sanitizeSmtpErrorMessage(error, config) {
  let msg =
    error && typeof error.message === "string" && error.message.trim()
      ? error.message.trim()
      : "Unknown SMTP error";

  if (config.pass) {
    msg = msg.split(config.pass).join("[REDACTED]");
  }
  if (config.user) {
    msg = msg.split(config.user).join("[SMTP_USER]");
  }
  return msg;
}

function assertSmtpReady() {
  const config = getSmtpConfig();
  const missing = getMissingSmtpVars(config);
  if (missing.length > 0) {
    throw new Error(
      `SMTP configuration is incomplete. Missing environment variable(s): ${missing.join(
        ", "
      )}.`
    );
  }

  const from = formatSenderFrom(config.fromRaw);
  if (!from) {
    throw new Error(
      "SMTP_FROM must contain a valid sender email address."
    );
  }

  return { config, from };
}

/**
 * Verifies connectivity and authentication with the configured SMTP server.
 */
async function verifyEmailConnection() {
  const { config } = assertSmtpReady();
  try {
    await getActiveTransporter().verify();
    return true;
  } catch (error) {
    const safeReason = sanitizeSmtpErrorMessage(error, config);
    throw new Error(`SMTP connection verification failed: ${safeReason}`);
  }
}

/**
 * Validates fields and sends an email using the configured reusable transporter.
 * Returns the Nodemailer result object upon success.
 */
async function sendEmail({ to, subject, html, text }) {
  const recipients = normalizeRecipientList(to);
  if (recipients.length === 0) {
    throw new Error("A valid recipient email address is required.");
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

  const { config, from } = assertSmtpReady();

  try {
    const info = await getActiveTransporter().sendMail({
      from,
      to: recipients.join(", "),
      subject: cleanSubject,
      text: cleanText,
      html: cleanHtml,
    });

    return info;
  } catch (error) {
    const safeReason = sanitizeSmtpErrorMessage(error, config);
    throw new Error(`Failed to send email: ${safeReason}`);
  }
}

module.exports = {
  transporter,
  verifyEmailConnection,
  sendEmail,
  isValidEmailAddress,
  normalizeRecipientList,
  isEmailConfigured,
  resetTransporterForTesting,
};
