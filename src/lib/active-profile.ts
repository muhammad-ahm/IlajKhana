import "server-only";
import { getStore } from "./identity-store";
import { getRecordsStore } from "./records-store";

export async function getActiveProfileContext(userId: string) {
  const identity = await getStore().findById(userId);
  const selfName = identity?.fullName ?? "You";
  const records = getRecordsStore();
  const profiles = await records.listProfiles(userId, selfName);
  const active = profiles.find((p) => p.isActive) ?? profiles.find((p) => p.relation === "me") ?? profiles[0];
  const profileId = !active || active.relation === "me" ? null : active.id;
  return { identity, profiles, active, profileId };
}
