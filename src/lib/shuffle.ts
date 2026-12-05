// sorteado uma vez por visita: a ordem não muda ao trocar de aba nem quando entra foto nova
const seed = Math.random().toString(36).slice(2);

function weight(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return (hash ^ (hash >>> 13)) >>> 0;
}

export function shuffleForVisit<T extends { id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => weight(seed + a.id) - weight(seed + b.id));
}
