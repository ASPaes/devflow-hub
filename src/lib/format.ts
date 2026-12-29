const SP_TZ = "America/Sao_Paulo";

/**
 * Dia de hoje (yyyy-mm-dd) em São Paulo. Não usar toISOString() para isso:
 * ele é UTC e, a partir das 21h, já devolve o dia seguinte.
 */
export function hojeSP(agora: Date = new Date()): string {
  return agora.toLocaleDateString("sv-SE", { timeZone: SP_TZ });
}

export function formatDateTimeSP(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: SP_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateSP(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: SP_TZ });
}

export function formatRelativeSP(iso: string | null | undefined): string {
  if (!iso) return "—";
  const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60_000);
  if (Math.abs(mins) < 60) return rtf.format(-mins, "minute");
  const hours = Math.round(mins / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return rtf.format(-days, "day");
  return formatDateSP(iso);
}

export function formatHoraSP(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("pt-BR", {
    timeZone: SP_TZ,
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * "14/08/2026 às 14:25 · há 5 dias".
 * Acima de 30 dias o relativo já vira data — aí mostra só o absoluto.
 */
export function formatDataHoraRelativaSP(iso: string | null | undefined): string {
  if (!iso) return "—";
  const absoluto = `${formatDateSP(iso)} às ${formatHoraSP(iso)}`;
  const relativo = formatRelativeSP(iso);
  return relativo === formatDateSP(iso) ? absoluto : `${absoluto} · ${relativo}`;
}

/**
 * Formata segundos em "HHh MMm" (ex: 9000 → "02h 30m").
 */
export function formatDuracao(segundos: number): string {
  if (!segundos || segundos < 0) return "00h 00m";
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
}

/**
 * Formata data ISO (yyyy-mm-dd) em "Seg 25/04/2026".
 */
export function formatDataLogPT(iso: string): string {
  const [y, mo, d] = iso.split("-").map(Number);
  const date = new Date(y, mo - 1, d);
  const diasSemana = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const dia = diasSemana[date.getDay()];
  return `${dia} ${String(d).padStart(2, "0")}/${String(mo).padStart(2, "0")}/${y}`;
}
