type AccountPreferences = {
  unsafeMetadata: Record<string, unknown>;
  update: (params: { unsafeMetadata: Record<string, unknown> }) => Promise<unknown>;
};

// Display preference only. Never use client-writable metadata for permissions.
export function isDriveIntroDismissed(metadata?: Record<string, unknown>) {
  return metadata?.driveIntroDismissed === true;
}

export async function saveDriveIntroPreference(user: AccountPreferences, dismissed: boolean) {
  await user.update({
    unsafeMetadata: { ...user.unsafeMetadata, driveIntroDismissed: dismissed },
  });
}
