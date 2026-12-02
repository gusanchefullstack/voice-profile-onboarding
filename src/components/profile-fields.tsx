"use client";

import { AddressField } from "@/components/address-field";
import { setAddressPatch, type Draft } from "@/components/profile-draft";

type Props = {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  /** Fields recently filled by the voice agent, highlighted so the user can check them. */
  highlighted?: Set<keyof Draft>;
  onUserEdit?: (field: keyof Draft, how?: string) => void;
};

export function ProfileFields({ draft, update, highlighted, onUserEdit }: Props) {
  const hl = (f: keyof Draft) => (highlighted?.has(f) ? "bg-amber-50 ring-1 ring-amber-300 rounded-lg p-2" : "p-2");
  const text = (field: "firstName" | "lastName" | "phone" | "birthday", label: string, type = "text", autoComplete?: string) => (
    <div className={hl(field)}>
      <label className="label" htmlFor={field}>
        {label}
      </label>
      <input
        id={field}
        className="input"
        type={type}
        required
        autoComplete={autoComplete}
        value={draft[field]}
        onChange={(e) => {
          update({ [field]: e.target.value });
          onUserEdit?.(field);
        }}
      />
    </div>
  );
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-1">
        {text("firstName", "First name", "text", "given-name")}
        {text("lastName", "Last name", "text", "family-name")}
        {text("phone", "Phone", "tel", "tel")}
        {text("birthday", "Birthday", "date", "bday")}
      </div>
      <AddressField
        kind="home"
        label="Home address"
        required
        address={draft.homeAddress}
        lat={draft.homeLat}
        lng={draft.homeLng}
        highlight={highlighted?.has("homeAddress")}
        onChange={(a, la, ln, how) => {
          update(setAddressPatch("home", a, la, ln));
          if (how !== "geocoded") onUserEdit?.("homeAddress", how);
        }}
      />
      <AddressField
        kind="work"
        label="Work address (optional)"
        address={draft.workAddress}
        lat={draft.workLat}
        lng={draft.workLng}
        highlight={highlighted?.has("workAddress")}
        onChange={(a, la, ln, how) => {
          update(setAddressPatch("work", a, la, ln));
          if (how !== "geocoded") onUserEdit?.("workAddress", how);
        }}
      />
    </div>
  );
}
