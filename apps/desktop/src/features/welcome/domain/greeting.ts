/** "Boa tarde, Lucas". Without a name it stays neutral: no guess about the person. */
export function greeting(name: string, hour: number): string {
  const part = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const who = name.trim();
  return who ? `${part}, ${who}` : part;
}
