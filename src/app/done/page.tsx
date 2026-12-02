import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { ProviderLogo } from "@/components/provider-logo";
import { priorityOf, SERVICE_LABEL, type ServiceType } from "@/lib/provider-types";

async function DoneContent() {
  const session = await getSession();
  if (!session) redirect("/");
  const [p] = await db.select().from(schema.profile).where(eq(schema.profile.userId, session.user.id));
  const providers = await db
    .select({
      id: schema.provider.id,
      name: schema.provider.name,
      category: schema.provider.category,
      serviceType: schema.provider.serviceType,
      website: schema.provider.website,
      phone: schema.provider.phone,
      address: schema.provider.address,
    })
    .from(schema.userProvider)
    .innerJoin(schema.provider, eq(schema.userProvider.providerId, schema.provider.id))
    .where(eq(schema.userProvider.userId, session.user.id))
    .then((rows) =>
      rows.sort(
        (a, b) =>
          priorityOf({ category: a.category, serviceType: a.serviceType as never }) -
          priorityOf({ category: b.category, serviceType: b.serviceType as never }),
      ),
    );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">You&apos;re all set{p?.firstName ? `, ${p.firstName}` : ""}</h1>
      <section className="card space-y-2">
        <h2 className="font-medium">Your providers ({providers.length})</h2>
        <ul className="divide-y divide-zinc-100 text-sm">
          {providers.map((pr) => (
            <li key={pr.id} className="flex items-center gap-3 py-2">
              <ProviderLogo name={pr.name} website={pr.website} serviceType={pr.serviceType} />
              <div>
                <span className="font-medium">{pr.name}</span>{" "}
                <span className="text-zinc-500">· {pr.serviceType ? (SERVICE_LABEL[pr.serviceType as ServiceType] ?? pr.serviceType) : pr.category}</span>
                <div className="text-xs text-zinc-500">{[pr.address, pr.phone].filter(Boolean).join(" · ")}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {p?.extracted && (
        <section className="card">
          <h2 className="mb-2 font-medium">Profile we stored</h2>
          <pre className="overflow-x-auto rounded bg-zinc-50 p-3 text-xs">{JSON.stringify(p.extracted, null, 2)}</pre>
        </section>
      )}
    </div>
  );
}

export default function Done() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <DoneContent />
    </Suspense>
  );
}
