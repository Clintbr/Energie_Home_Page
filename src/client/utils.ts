export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseCategories(raw?: string | null): string[] {
  if (!raw) return ['Energieberatung'];
  const list = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(list));
  return unique.length > 0 ? unique : ['Energieberatung'];
}
