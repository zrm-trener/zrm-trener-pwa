// ZRM Trener — Edge Function „notify-feedback” (Deno).
// Wywoływana przez Database Webhook przy INSERT do public.feedback.
// Wysyła e-mail na zrm.trener@gmail.com. Zgłoszenie zostaje też w panelu admina.
//
// Sekrety (TYLKO w Supabase: Project Settings → Edge Functions → Secrets; nigdy w kodzie klienta):
//   MAIL_PROVIDER   = "resend" (domyślnie) | "smtp"
//   MAIL_TO         = opcjonalnie, domyślnie zrm.trener@gmail.com
//   MAIL_FROM       = nadawca, np. "ZRM Trener <zgloszenia@twojadomena.pl>" (domena zweryfikowana w Resend)
//   RESEND_API_KEY  = klucz Resend (konto w regionie UE)
//   RESEND_API_URL  = opcjonalnie, domyślnie https://api.resend.com/emails
//   SMTP_USER / SMTP_PASS = Gmail + hasło aplikacji (tylko gdy MAIL_PROVIDER=smtp)
//   WEBHOOK_SECRET  = wspólny sekret; webhook wysyła nagłówek x-webhook-secret
//
// Wdrożenie (NIE wykonane — tylko przygotowane):
//   supabase functions deploy notify-feedback --no-verify-jwt --project-ref migbjjhhqwbkpqtlepre

type FeedbackRecord = {
  id: string;
  created_at: string;
  type: "pomysl" | "sugestia" | "blad-tresc" | "blad-aplikacja" | "watpliwosc";
  title: string;
  description: string;
  contact: string | null;
  app_version: string | null;
  screen: string | null;
  scenario_id: string | null;
  status: string;
};

type WebhookPayload = {
  type: "INSERT" | "UPDATE" | "DELETE";
  table: string;
  schema: string;
  record: FeedbackRecord | null;
  old_record: FeedbackRecord | null;
};

const TAG: Record<FeedbackRecord["type"], string> = {
  "pomysl": "POMYSL",
  "sugestia": "SUGESTIA",
  "blad-tresc": "BLAD-TRESC",
  "blad-aplikacja": "BLAD-APLIKACJA",
  "watpliwosc": "WATPLIWOSC",
};

const LABEL: Record<FeedbackRecord["type"], string> = {
  "pomysl": "Pomysł",
  "sugestia": "Sugestia",
  "blad-tresc": "Błąd w treści",
  "blad-aplikacja": "Błąd w działaniu",
  "watpliwosc": "Wątpliwość (treść)",
};

function env(name: string, fallback = ""): string {
  return Deno.env.get(name) ?? fallback;
}

/** Usuwa znaki nowej linii z nagłówków (ochrona przed wstrzyknięciem nagłówków). */
function oneLine(s: string, max = 150): string {
  return s.replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(iso)) + " (Europe/Warsaw)";
  } catch {
    return iso;
  }
}

export function buildMail(r: FeedbackRecord) {
  const tag = TAG[r.type] ?? "ZGLOSZENIE";
  const subject = oneLine(`[ZRM][${tag}] ${r.title || "(bez tytułu)"}`);
  const rows: [string, string][] = [
    ["Rodzaj", LABEL[r.type] ?? r.type],
    ["Tytuł", r.title],
    ["Opis", r.description],
    ["Wersja aplikacji", r.app_version ?? "—"],
    ["Ekran", r.screen ?? "—"],
    ["ID scenariusza", r.scenario_id ?? "—"],
  ];
  if (r.contact) rows.push(["Kontakt", r.contact]);
  rows.push(["Data", formatDate(r.created_at)], ["ID zgłoszenia", r.id]);
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n") +
    "\n\nZgłoszenie jest też w panelu admina (status: nowe).\nKontakt użyj wyłącznie do odpowiedzi w tej sprawie; usuń najpóźniej 12 miesięcy po zamknięciu.";
  const html = `<table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">${
    rows.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top"><b>${escapeHtml(k)}</b></td><td style="padding:4px 0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`).join("")
  }</table><p style="font-family:sans-serif;font-size:12px;color:#777">Zgłoszenie jest też w panelu admina (status: nowe).</p>`;
  return { subject, text, html };
}

async function sendResend(to: string, from: string, mail: ReturnType<typeof buildMail>, replyTo?: string) {
  const key = env("RESEND_API_KEY");
  if (!key) throw new Error("Brak RESEND_API_KEY");
  const res = await fetch(env("RESEND_API_URL", "https://api.resend.com/emails"), {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: mail.subject, text: mail.text, html: mail.html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

async function sendSmtp(to: string, from: string, mail: ReturnType<typeof buildMail>, replyTo?: string) {
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS");
  if (!user || !pass) throw new Error("Brak SMTP_USER / SMTP_PASS");
  const { SMTPClient } = await import("https://deno.land/x/denomailer@1.6.0/mod.ts");
  const client = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: user, password: pass } } });
  try {
    await client.send({ from: from || user, to, subject: mail.subject, content: mail.text, html: mail.html, ...(replyTo ? { replyTo } : {}) });
  } finally {
    await client.close();
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const secret = env("WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-webhook-secret") !== secret) return new Response("Unauthorized", { status: 401 });

  let payload: WebhookPayload;
  try {
    payload = await req.json();
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  if (payload.type !== "INSERT" || payload.table !== "feedback" || !payload.record) {
    return new Response(JSON.stringify({ skipped: true }), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const r = payload.record;
  const mail = buildMail(r);
  const to = env("MAIL_TO", "zrm.trener@gmail.com");
  const from = env("MAIL_FROM", "ZRM Trener <onboarding@resend.dev>");
  const replyTo = r.contact && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.contact) ? oneLine(r.contact, 200) : undefined;
  const provider = env("MAIL_PROVIDER", "resend").toLowerCase();

  try {
    if (provider === "smtp") await sendSmtp(to, from, mail, replyTo);
    else await sendResend(to, from, mail, replyTo);
    return new Response(JSON.stringify({ sent: true, id: r.id }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("notify-feedback:", (e as Error).message);
    // 500 => webhook może ponowić; zgłoszenie i tak jest w bazie i w panelu admina
    return new Response(JSON.stringify({ sent: false }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
