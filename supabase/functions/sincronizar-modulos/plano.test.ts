import { describe, expect, it } from "vitest";
import { origemPermitida } from "./github";
import { planejar, validar, type ModRecebido } from "./plano";

const rec = (nome = "Atendimento", sub = "Ligações"): ModRecebido[] => [
  { chave: "g:atd", nome, submodulos: [{ chave: "t:lig", nome: sub }] },
];
const mod = (chave: string | null = "g:atd", nome = "Atendimento") => ({ id: "m1", nome, chave_origem: chave });
const sub = (chave: string | null = "t:lig", nome = "Ligações", modulo_id = "m1") => ({ id: "s1", nome, chave_origem: chave, modulo_id });

describe("planejar", () => {
  it("tudo igual: nada a fazer", () => {
    expect(planejar(rec(), [mod()], [sub()])).toEqual({ operacoes: [], mudancas: [], avisos: [] });
  });
  it("cria módulo e submódulo que não existem", () => {
    expect(planejar(rec(), [], []).operacoes.map((o) => o.tipo)).toEqual(["criar_modulo", "criar_submodulo"]);
  });
  it("cadastrado à mão com o mesmo nome (sem acento) é vinculado, não duplicado", () => {
    expect(planejar(rec(), [mod(null)], [sub(null, "ligacoes")]).operacoes).toEqual([
      { tipo: "atualizar", tabela: "modulos", id: "m1", campos: { chave_origem: "g:atd" } },
      { tipo: "atualizar", tabela: "submodulos", id: "s1", campos: { chave_origem: "t:lig" } },
    ]);
  });
  it("tela renomeada renomeia o mesmo registro", () => {
    expect(planejar(rec("Atendimento", "Telefonia"), [mod()], [sub()]).operacoes).toEqual([
      { tipo: "atualizar", tabela: "submodulos", id: "s1", campos: { nome: "Telefonia" } },
    ]);
  });
  it("não renomeia por cima de outro com o mesmo nome", () => {
    const outro = { ...sub(null, "Telefonia"), id: "s2" };
    const p = planejar(rec("Atendimento", "Telefonia"), [mod()], [sub(), outro]);
    expect(p.operacoes).toEqual([]);
    expect(p.avisos).toHaveLength(1);
  });
  it("tela removida só avisa; cadastrado à mão nem isso", () => {
    const p = planejar(rec(), [mod()], [sub(), { ...sub("t:x", "Antiga"), id: "s2" }, { ...sub(null, "Manual"), id: "s3" }]);
    expect(p.operacoes).toEqual([]);
    expect(p.avisos).toHaveLength(1);
    expect(p.avisos[0]).toContain("Antiga");
  });
  it("submódulo que trocou de módulo não é movido nem duplicado", () => {
    const p = planejar(rec(), [mod(), { id: "m2", nome: "Outro", chave_origem: null }], [sub("t:lig", "Ligações", "m2")]);
    expect(p.operacoes).toEqual([]);
    expect(p.avisos).toHaveLength(1);
  });
});

describe("validar", () => {
  it("aceita a lista certa e recusa vazia, repetida e nome ruim", () => {
    expect(validar(rec())).toBeNull();
    for (const ruim of [null, [], [null], [...rec(), ...rec()], rec("A"), rec("Atendimento", "x".repeat(81)), [{ chave: "a", nome: "Abc", submodulos: [] }]]) {
      expect(validar(ruim)).not.toBeNull();
    }
  });
});

describe("origemPermitida", () => {
  const ok = {
    repository: "ASPaes/aspdoctorsaas", ref: "refs/heads/main", event_name: "push",
    workflow_ref: "ASPaes/aspdoctorsaas/.github/workflows/sincronizar-modulos.yml@refs/heads/main",
  };
  it("só a main do DoctorSaaS, por este workflow", () => {
    expect(origemPermitida(ok)).toBe(true);
    for (const troca of [
      { repository: "outro/repo" }, { ref: "refs/heads/x" }, { event_name: "pull_request" },
      { workflow_ref: ok.workflow_ref.replace("sincronizar-modulos", "outro") },
    ]) expect(origemPermitida({ ...ok, ...troca })).toBe(false);
    expect(origemPermitida({})).toBe(false);
  });
});
