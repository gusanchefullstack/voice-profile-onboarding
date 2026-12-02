import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { sendEmail } from "@/lib/email";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail(
        user.email,
        "Verify your email",
        `<p>Hi ${user.name},</p><p>Confirm your email to continue setting up your profile:</p><p><a href="${url}">Verify email</a></p>`,
        url,
      );
    },
  },
  plugins: [username(), nextCookies()],
});

/** Session for server components / route handlers, or null. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
