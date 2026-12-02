// Reconnaît une personne à partir de ce qui est saisi dans le site : adresse e-mail, « Nom <adresse> »,
// ou nom complet dans n'importe quel ordre (« Baptiste Spicher » = « Spicher Baptiste »), sans tenir compte
// des accents ni des majuscules. Les initiales (« BSP ») le sont grâce à l'équipe projet de M-Files.
const EMAIL = /[^\s<>"',;]+@[^\s<>"',;]+\.[a-z]{2,}/i;

export const nameKey = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter(Boolean).sort().join(' ');

/** Rend l'adresse de la personne désignée par `text`, ou null. `people` : membres du projet, puis personnes connues. */
export function resolvePerson(text, ...lists) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const email = raw.match(EMAIL)?.[0]?.toLowerCase();
  if (email) return email;
  // Initiales Sottas (« BSP ») : reconnues seulement par l'équipe M-Files du projet, qui les donne.
  if (/^[A-ZÀ-Ü]{2,5}$/.test(raw)) {
    for (const list of lists) {
      const found = list.filter(p => p.initials === raw && p.email);
      if (found.length === 1) return found[0].email.toLowerCase();
    }
    return null;
  }
  const key = nameKey(raw);
  if (!key || !key.includes(' ')) return null; // un seul mot : prénom, ambigu
  for (const list of lists) {
    const found = list.filter(p => p.name && p.email && nameKey(p.name) === key);
    if (found.length === 1) return found[0].email.toLowerCase();
    if (found.length > 1) return null;
  }
  return null;
}
