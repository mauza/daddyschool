/// <reference path="../pb_data/types.d.ts" />

// Configure app + SMTP settings from environment on boot.
//
// Self-signup email verification and password reset need a working SMTP server.
// When SMTP_HOST is set (e.g. Resend: smtp.resend.com, user "resend", pass = API
// key, PLAIN auth, STARTTLS on 587) email is enabled; otherwise email stays off
// and the school join code remains the signup gate. Idempotent — runs each boot.
onBootstrap((e) => {
  e.next();

  const settings = e.app.settings();

  const appURL = $os.getenv("APP_URL");
  if (appURL) settings.meta.appURL = appURL;
  settings.meta.appName = $os.getenv("APP_NAME") || "DaddySchool";

  const host = $os.getenv("SMTP_HOST");
  if (host) {
    settings.smtp.enabled = true;
    settings.smtp.host = host;
    settings.smtp.port = parseInt($os.getenv("SMTP_PORT") || "587", 10);
    settings.smtp.username = $os.getenv("SMTP_USERNAME");
    settings.smtp.password = $os.getenv("SMTP_PASSWORD");
    settings.smtp.authMethod = $os.getenv("SMTP_AUTH_METHOD") || "PLAIN";
    settings.smtp.tls = $os.getenv("SMTP_TLS") === "true";

    const from = $os.getenv("SMTP_FROM");
    if (from) settings.meta.senderAddress = from;
    const senderName = $os.getenv("SMTP_SENDER_NAME");
    if (senderName) settings.meta.senderName = senderName;
  }

  e.app.save(settings);
});
