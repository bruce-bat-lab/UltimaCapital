const PATHS: Record<string, string> = {
  empurrar: `<path fill="currentColor" d="M16 5.2 26.2 15h-6.1v11.6h-8.2V15H5.8z"/>`,
  flanquear: `<path fill="currentColor" d="M6 9.2 16.2 16 6 22.8zm10 0L26.2 16 16 22.8z"/>`,
  esperar: `<path fill="currentColor" d="M8 6.5h5.2v19H8zm10.8 0H24v19h-5.2z"/>`,
  recuar: `<path fill="currentColor" d="M16 26.8 5.8 17h6.1V5.4h8.2V17h6.1z"/>`,
  caca: `<circle cx="16" cy="16" r="7.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="2.4" fill="currentColor"/>`,
  ocupacao: `<path fill="currentColor" fill-rule="evenodd" d="M6 14.2 16 5.6l10 8.6V27H6zM13.2 18.2h5.6V27h-5.6z"/>`,
  recolha: `<circle cx="11" cy="16.5" r="4.2" fill="currentColor"/><circle cx="18.2" cy="12.4" r="4.2" fill="currentColor"/><circle cx="18.2" cy="20.4" r="4.2" fill="currentColor"/>`,
  estrela: `<path fill="currentColor" d="m12 1.2 1.05 3.35h3.5L13.7 6.7l1.05 3.3L12 8.05 9.25 10l1.05-3.3-2.85-2.15h3.5z"/>`,
};

export function glyph(name: keyof typeof PATHS | string, size = 24): string {
  const body = PATHS[name] ?? PATHS.empurrar;
  return `<svg class="glyph" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}
