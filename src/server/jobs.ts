import 'server-only';

// Guards the job routes (T-31A refresh job). The caller must send
// `Authorization: Bearer <PLATFORM_JOB_SECRET>`. The comparison runs over every
// character, so it does not stop early on a wrong character.
export const isJobAuthorized = (
  header: string | null,
  secret: string,
): boolean => {
  if (header === null) return false;
  const prefix = 'Bearer ';
  if (!header.startsWith(prefix)) return false;
  const given = header.slice(prefix.length);
  if (given.length !== secret.length) return false;
  let difference = 0;
  for (let index = 0; index < secret.length; index += 1)
    difference |= given.charCodeAt(index) ^ secret.charCodeAt(index);
  return difference === 0;
};
