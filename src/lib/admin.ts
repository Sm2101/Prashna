export const ADMIN_EMAIL = 'sumit.maurya.2101@gmail.com';

export function isAdminUser(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}
