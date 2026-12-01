export const normalizeUsername = (u: string) => u.trim().toLowerCase();

export function validateUsername(u: string): string {
  const v = u.trim();
  if (v.length < 4 || v.length > 30) return 'El usuario debe tener entre 4 y 30 caracteres.';
  if (!/^[A-Za-z0-9._-]+$/.test(v)) return 'El usuario solo puede tener letras, números, punto, guion y guion bajo.';
  return '';
}

export function validatePassword(p: string): string {
  if (p.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p)) return 'La contraseña debe tener mayúscula, minúscula y número.';
  return '';
}
