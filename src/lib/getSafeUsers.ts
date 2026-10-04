
import type { UserProfile } from './types';

/**
 * Filters an array of user profiles to ensure they are valid and unique.
 * - Removes any falsy entries or users without a `uid`.
 * - Removes any duplicate users based on `uid`.
 * @param users - The array of user profiles to sanitize.
 * @returns A new array of safe and unique user profiles.
 */
export function getSafeUsers(users: UserProfile[] | null | undefined): UserProfile[] {
  if (!Array.isArray(users)) {
    return [];
  }
  
  const seen = new Set<string>();
  return users.flatMap(u => {
    const uid = u?.uid || u?.id;
    if (!u || !uid) {
      return [];
    }
    if (seen.has(uid)) {
      return [];
    }
    seen.add(uid);
    return [{
      ...u,
      uid,
    }];
  });
}
