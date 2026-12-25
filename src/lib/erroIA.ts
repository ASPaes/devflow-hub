/**
 * As Edge Functions de IA repassam a falha da API como
 * `Anthropic <status>: <corpo JSON>`. Traduz os casos em que o usuário tem algo
 * a fazer; devolve null no resto, para a tela mostrar o erro original.
 */
export function traduzirErroIA(mensagem: string): string | null {
  const partes = /^Anthropic (\d{3}): ([\s\S]*)$/.exec(mensagem.trim());
  if (!partes) return null;
  const status = Number(partes[1]);
  const corpo = partes[2];

  if (/usage limits/i.test(corpo)) {
    const volta = dataDeRetorno(corpo);
    return [
      "Limite de uso da IA atingido.",
      volta && `Volta em ${volta} (Brasília).`,
      "Escreva o texto à mão ou peça ao admin para aumentar o limite.",
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (/credit balance/i.test(corpo)) {
    return "A conta da IA está sem crédito. Escreva o texto à mão ou avise o admin.";
  }
  if (status === 429) {
    return "Muitas requisições à IA agora. Aguarde um minuto e tente de novo.";
  }
  if (status === 529) {
    return "O serviço de IA está sobrecarregado. Tente de novo em alguns minutos.";
  }
  return null;
}

/** "regain access on 2027-01-01 at 00:00 UTC" vira "31/12/2026 às 21:00". */
function dataDeRetorno(corpo: string): string | null {
  const m = /regain access on (\d{4}-\d{2}-\d{2}) at (\d{2}:\d{2}) UTC/i.exec(corpo);
  if (!m) return null;
  const data = new Date(`${m[1]}T${m[2]}:00Z`);
  if (Number.isNaN(data.getTime())) return null;
  const timeZone = "America/Sao_Paulo";
  const dia = data.toLocaleDateString("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const hora = data.toLocaleTimeString("pt-BR", { timeZone, hour: "2-digit", minute: "2-digit" });
  return `${dia} às ${hora}`;
}
