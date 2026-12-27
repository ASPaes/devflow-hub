// Decide o que muda em modulos/submodulos a partir da lista do DoctorSaaS.
// Funcao pura: nao le nem grava nada.
//
// Regras: so acrescenta, vincula (preenche chave_origem) e renomeia. Nunca apaga,
// nunca reativa o que alguem desativou, nunca troca um submodulo de modulo (as
// demandas guardam os dois ids e ficariam incoerentes): nesses casos, so avisa.

export interface SubRecebido { chave: string; nome: string }
export interface ModRecebido { chave: string; nome: string; submodulos: SubRecebido[] }
export interface ModAtual { id: string; nome: string; chave_origem: string | null }
export interface SubAtual extends ModAtual { modulo_id: string }

export type Operacao =
  | { tipo: "criar_modulo"; chave: string; nome: string }
  | { tipo: "criar_submodulo"; moduloChave: string; chave: string; nome: string }
  | { tipo: "atualizar"; tabela: "modulos" | "submodulos"; id: string; campos: { nome?: string; chave_origem?: string } };

export interface Plano { operacoes: Operacao[]; mudancas: string[]; avisos: string[] }

export const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Devolve a mensagem do que ha de errado, ou null. */
export function validar(modulos: unknown): string | null {
  if (!Array.isArray(modulos) || modulos.length === 0 || modulos.length > 100) return "lista de modulos invalida";
  const chaves = new Set<string>();
  const itemOk = (i: unknown): boolean => {
    const o = i as { chave?: unknown; nome?: unknown } | null;
    if (typeof o?.chave !== "string" || !o.chave || o.chave.length > 200 || chaves.has(o.chave)) return false;
    chaves.add(o.chave);
    return typeof o.nome === "string" && o.nome.trim().length >= 2 && o.nome.length <= 80;
  };
  for (const m of modulos) {
    if (!itemOk(m)) return `modulo invalido ou repetido: ${JSON.stringify(m?.chave ?? null)}`;
    if (!Array.isArray(m.submodulos) || m.submodulos.length === 0 || m.submodulos.length > 200) return `submodulos invalidos em ${m.chave}`;
    for (const s of m.submodulos) if (!itemOk(s)) return `submodulo invalido ou repetido em ${m.chave}: ${JSON.stringify(s?.chave ?? null)}`;
  }
  return null;
}

export function planejar(recebidos: ModRecebido[], modulos: ModAtual[], submodulos: SubAtual[]): Plano {
  const plano: Plano = { operacoes: [], mudancas: [], avisos: [] };

  /** Vincula e/ou renomeia um registro que ja existe. `irmaos`: onde o nome tem de ser unico. */
  function ajustar(tabela: "modulos" | "submodulos", atual: ModAtual, r: SubRecebido, irmaos: ModAtual[], onde: string) {
    const campos: { nome?: string; chave_origem?: string } = {};
    if (!atual.chave_origem) {
      campos.chave_origem = r.chave;
      plano.mudancas.push(`~ vincula ${onde}${atual.nome}`);
    } else if (atual.nome !== r.nome) {
      if (irmaos.some((i) => i.id !== atual.id && normalizar(i.nome) === normalizar(r.nome))) {
        plano.avisos.push(`${onde}${atual.nome} mudou para "${r.nome}", mas ja existe outro com esse nome`);
      } else {
        campos.nome = r.nome;
        plano.mudancas.push(`~ renomeia ${onde}${atual.nome} -> ${r.nome}`);
      }
    }
    if (Object.keys(campos).length) plano.operacoes.push({ tipo: "atualizar", tabela, id: atual.id, campos });
  }

  const achar = <T extends ModAtual>(lista: T[], r: SubRecebido) =>
    lista.find((x) => x.chave_origem === r.chave) ??
    lista.find((x) => !x.chave_origem && normalizar(x.nome) === normalizar(r.nome));

  const chavesRecebidas = new Set<string>();
  for (const m of recebidos) {
    chavesRecebidas.add(m.chave);
    const mod = achar(modulos, m);
    const nomeOcupado = !mod && modulos.some((x) => normalizar(x.nome) === normalizar(m.nome));
    if (nomeOcupado) {
      plano.avisos.push(`modulo "${m.nome}" ja existe vinculado a outra tela; nada foi criado`);
      for (const s of m.submodulos) chavesRecebidas.add(s.chave);
      continue;
    }
    if (mod) ajustar("modulos", mod, m, modulos, "");
    else {
      plano.operacoes.push({ tipo: "criar_modulo", chave: m.chave, nome: m.nome });
      plano.mudancas.push(`+ modulo ${m.nome}`);
    }

    const irmaos = mod ? submodulos.filter((s) => s.modulo_id === mod.id) : [];
    for (const s of m.submodulos) {
      chavesRecebidas.add(s.chave);
      const onde = `${m.nome} > `;
      const sub = achar(irmaos, s);
      if (sub) { ajustar("submodulos", sub, s, irmaos, onde); continue; }
      if (submodulos.some((x) => x.chave_origem === s.chave)) {
        plano.avisos.push(`${onde}${s.nome} mudou de modulo no DoctorSaaS; ajuste a mao se quiser`);
        continue;
      }
      if (irmaos.some((x) => normalizar(x.nome) === normalizar(s.nome))) {
        plano.avisos.push(`${onde}${s.nome} ja existe vinculado a outra tela; nada foi criado`);
        continue;
      }
      plano.operacoes.push({ tipo: "criar_submodulo", moduloChave: m.chave, chave: s.chave, nome: s.nome });
      plano.mudancas.push(`+ submodulo ${onde}${s.nome}`);
    }
  }

  for (const x of [...modulos, ...submodulos]) {
    if (x.chave_origem && !chavesRecebidas.has(x.chave_origem)) {
      plano.avisos.push(`"${x.nome}" (${x.chave_origem}) nao existe mais no DoctorSaaS; desative a mao se quiser`);
    }
  }
  return plano;
}
