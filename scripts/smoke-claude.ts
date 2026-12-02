/**
 * Smoke test for the Claude steps, no DB or browser needed.
 *   npx tsx scripts/smoke-claude.ts
 * Local map searches only run when GOOGLE_MAPS_API_KEY is set.
 */
import { extractProfile } from "@/lib/extract-profile";
import { suggestProviders } from "@/lib/suggest-providers";

const transcript = `User: I live with my wife Ana and our two kids, Leo who is seven and Mia who is four, plus a dog named Rocky.
We rent an apartment, the building is managed by Greystar.
I drive a Toyota RAV4 to work most days, but on Fridays I take the CTA Blue Line.
I like rock climbing, I go twice a week after work, and on weekends we go to farmers markets and the park with the kids.
Weekdays I drop the kids at school at 8, work until 6, then climbing or cooking at home. Weekends are slow, brunch on Sundays.
Next vacation is Cancun in March. We pay for Netflix, Spotify family, a Peloton app subscription, and our phones are on T-Mobile.`;

const basic = {
  firstName: "Sam",
  lastName: "Rivera",
  phone: "+1 312 555 0100",
  birthday: "1988-04-12",
  homeAddress: "1550 N Damen Ave, Chicago, IL 60622",
  homeLat: 41.9097,
  homeLng: -87.6776,
  workAddress: "233 S Wacker Dr, Chicago, IL 60606",
  workLat: 41.8789,
  workLng: -87.6359,
};

// --sf: same person, living and working in San Francisco.
if (process.argv.includes("--sf")) {
  Object.assign(basic, {
    homeAddress: "1 Dolores St, San Francisco, CA 94103",
    homeLat: 37.7689,
    homeLng: -122.4262,
    workAddress: "201 Mission St, San Francisco, CA 94105",
    workLat: 37.7912,
    workLng: -122.3953,
  });
}

async function main() {
  let t = Date.now();
  const profile = await extractProfile(basic, transcript);
  console.log(`\n== extracted profile (${Date.now() - t} ms) ==\n`, JSON.stringify(profile, null, 2));

  const hasMaps = !!process.env.GOOGLE_MAPS_API_KEY;
  t = Date.now();
  const { plan, suggestions } = await suggestProviders({
    profile,
    home: hasMaps ? { lat: basic.homeLat, lng: basic.homeLng, address: basic.homeAddress } : null,
    work: hasMaps ? { lat: basic.workLat, lng: basic.workLng, address: basic.workAddress } : null,
    age: 38,
  });
  console.log(`\n== plan ==\n`, JSON.stringify(plan, null, 2));
  console.log(`\n== ${suggestions.length} suggestions (${Date.now() - t} ms) ==`);
  for (const s of suggestions) console.log(`- [${s.category}] ${s.name} (${s.source}) ${s.reason}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
