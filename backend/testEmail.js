const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const {
  verifyEmailConnection,
  sendEmail,
  isValidEmailAddress,
} = require("./services/emailService");

async function runSmtpTest() {
  try {
    await verifyEmailConnection();
    console.log("Gmail SMTP connection successful!");

    const recipient = (process.env.TEST_EMAIL_TO || "").trim();
    if (!isValidEmailAddress(recipient)) {
      throw new Error(
        "TEST_EMAIL_TO is missing or invalid in backend/.env. Please set a valid recipient email address."
      );
    }

    const formattedNow = new Intl.DateTimeFormat("en-US", {
      dateStyle: "full",
      timeStyle: "long",
    }).format(new Date());

    const subject = "Activity Tracker - SMTP Configuration Test";
    const text = [
      "Hello!",
      "",
      "Your Gmail SMTP integration is working successfully.",
      "This is a test email from Activity Tracker.",
      "",
      `Date and Time: ${formattedNow}`,
    ].join("\n");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px 12px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background-color:#0f172a;padding:18px 24px;color:#ffffff;">
      <div style="font-size:16px;font-weight:700;">Activity Tracker</div>
      <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">SMTP Configuration Verification</div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#1e293b;">
      <p style="margin:0 0 12px;"><strong>Hello!</strong></p>
      <p style="margin:0 0 12px;">Your Gmail SMTP integration is working successfully.</p>
      <p style="margin:0 0 16px;color:#475569;">This is a test email from Activity Tracker to verify outgoing email delivery.</p>
      <div style="padding:12px 14px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#334155;">
        <strong>Sent at:</strong> ${formattedNow}
      </div>
    </div>
  </div>
</body>
</html>`;

    const result = await sendEmail({
      to: recipient,
      subject,
      text,
      html,
    });

    console.log("Test email sent successfully!");
    console.log(`Message ID: ${result.messageId}`);
  } catch (error) {
    console.error("Gmail SMTP test failed:", error?.message || error);
    process.exit(1);
  }
}

runSmtpTest();
