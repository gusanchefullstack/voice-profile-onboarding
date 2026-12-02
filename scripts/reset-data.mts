/**
 * Deletes all users and everything tied to them (profiles, sessions, suggestion runs, events),
 * plus saved providers and pending verification links. For resetting between test runs.
 *   pnpm reset:data --yes
 */
import { neon } from "@neondatabase/serverless";

if (!process.argv.includes("--yes")) {
  console.log("This deletes ALL users, profiles, providers and events. Run again with --yes to confirm.");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL!);
const [before] = await sql`select (select count(*) from "user") users, (select count(*) from provider) providers`;
await sql.transaction([sql`delete from "user"`, sql`delete from provider`, sql`delete from verification`]);
console.log(`Deleted ${before.users} user(s) and ${before.providers} provider(s). All tables are empty.`);
