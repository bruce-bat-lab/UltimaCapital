export function creditos(n: number): string {
  return Math.round(n).toLocaleString("pt-PT");
}

export function dec(n: number, digits = 1): string {
  return n.toLocaleString("pt-PT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function relogio(minutes: number): string {
  const total = Math.max(0, Math.round(minutes * 60));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function minutos(minutes: number): string {
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} s`;
  return `${dec(minutes, minutes >= 10 ? 0 : 1)} min`;
}

export function comSinal(n: number): string {
  const text = dec(n, 1);
  return n > 0 ? `+${text}` : text;
}

export function ordinal(place: number): string {
  return `${place}.º`;
}
