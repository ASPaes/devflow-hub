import { describe, expect, it } from "vitest";
import { traduzirErroIA } from "./erroIA";

const erro = (status: number, message: string) =>
  `Anthropic ${status}: ${JSON.stringify({ type: "error", error: { type: "x", message } })}`;

describe("traduzirErroIA", () => {
  it("limite de uso: mostra a volta no horário de Brasília, sem JSON", () => {
    const m = traduzirErroIA(
      erro(
        400,
        "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.",
      ),
    );
    expect(m).toBe(
      "Limite de uso da IA atingido. Volta em 31/12/2026 às 21:00 (Brasília). Escreva o texto à mão ou peça ao admin para aumentar o limite.",
    );
  });

  it("limite de uso sem data reconhecível ainda é traduzido", () => {
    const m = traduzirErroIA(erro(400, "You have reached your specified API usage limits."));
    expect(m).toContain("Limite de uso da IA atingido. Escreva");
  });

  it("sem crédito, 429 e 529", () => {
    expect(traduzirErroIA(erro(400, "Your credit balance is too low"))).toContain("sem crédito");
    expect(traduzirErroIA(erro(429, "rate limited"))).toContain("Muitas requisições");
    expect(traduzirErroIA(erro(529, "Overloaded"))).toContain("sobrecarregado");
  });

  it("outros erros passam sem tradução", () => {
    expect(traduzirErroIA(erro(400, "invalid model"))).toBeNull();
    expect(traduzirErroIA("Sem permissão")).toBeNull();
    expect(traduzirErroIA("")).toBeNull();
  });
});
