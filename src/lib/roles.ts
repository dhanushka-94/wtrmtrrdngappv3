/** Office accounts that should see every customer, not one reader’s assignment. */
export function isSuperAdmin(role: string | null | undefined) {
  const value = (role ?? '').toLowerCase().replace(/[\s_-]/g, '');
  return value === 'superadmin' || value === 'admin' || value === 'administrator';
}
