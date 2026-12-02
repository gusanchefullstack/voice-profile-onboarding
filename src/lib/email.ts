import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

export async function sendEmail(to: string, subject: string, html: string, devLink?: string) {
  if (!resend) {
    // Local dev: no email provider configured, print the link instead.
    console.log(`\n[email] To: ${to}\n[email] ${subject}\n[email] ${devLink ?? html}\n`);
    return;
  }
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM ?? "onboarding@resend.dev",
    to,
    subject,
    html,
  });
  if (error) throw new Error(`Resend failed: ${error.message}`);
}
