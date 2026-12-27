// Recebe a lista de modulos e submodulos do DoctorSaaS (enviada pelo GitHub
// Actions a cada push na main de la) e atualiza as tabelas daqui.
// { gravar: false } so responde o que faria. As regras estao em plano.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.85.0";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";
import { EMISSOR, origemPermitida, PUBLICO } from "./github.ts";
import { type ModAtual, type ModRecebido, planejar, type SubAtual, validar } from "./plano.ts";

const JWKS = createRemoteJWKSet(new URL(`${EMISSOR}/.well-known/jwks`));
const CORES = ["#0EA5E9", "#F59E0B", "#10B981", "#EF4444", "#A855F7", "#14B8A6", "#F97316", "#6366F1"];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function autorizado(req: Request): Promise<boolean> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: EMISSOR, audience: PUBLICO, algorithms: ["RS256"] });
    return origemPermitida(payload);
  } catch (err) {
    console.warn("[sincronizar-modulos] token recusado:", (err as Error).message);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await autorizado(req))) return json({ error: "Nao autorizado" }, 401);

  const corpo = await req.json().catch(() => null) as { gravar?: unknown; modulos?: unknown } | null;
  const erro = validar(corpo?.modulos);
  if (erro) return json({ error: erro }, 400);
  const gravar = corpo?.gravar === true;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    const [mods, subs] = await Promise.all([
      supabase.from("modulos").select("id, nome, chave_origem"),
      supabase.from("submodulos").select("id, nome, chave_origem, modulo_id"),
    ]);
    if (mods.error) throw mods.error;
    if (subs.error) throw subs.error;
    // O PostgREST corta em 1000 linhas: com a lista cortada, criariamos repetidos.
    if (subs.data.length >= 1000) throw new Error("submodulos demais para uma pagina");

    const recebidos = corpo!.modulos as ModRecebido[];
    const plano = planejar(recebidos, mods.data as ModAtual[], subs.data as SubAtual[]);

    if (gravar) {
      // Ordem: ajustes, modulos novos, submodulos novos. Se cair no meio, a proxima
      // execucao continua de onde parou (tudo e reconhecido pela chave).
      const idPorChave = new Map<string, string>();
      for (const op of plano.operacoes) {
        if (op.tipo !== "atualizar") continue;
        const { error } = await supabase.from(op.tabela).update(op.campos).eq("id", op.id);
        if (error) throw error;
      }
      const novosModulos = plano.operacoes.flatMap((op, i) =>
        op.tipo === "criar_modulo" ? [{ nome: op.nome, chave_origem: op.chave, cor: CORES[i % CORES.length], ativo: true }] : []
      );
      if (novosModulos.length) {
        const { error } = await supabase.from("modulos").insert(novosModulos);
        if (error) throw error;
      }
      const { data, error } = await supabase.from("modulos").select("id, chave_origem").not("chave_origem", "is", null);
      if (error) throw error;
      for (const m of data) idPorChave.set(m.chave_origem, m.id);
      const novosSubs = plano.operacoes.flatMap((op) =>
        op.tipo === "criar_submodulo"
          ? [{ modulo_id: idPorChave.get(op.moduloChave), nome: op.nome, chave_origem: op.chave, ativo: true }]
          : []
      );
      if (novosSubs.length) {
        const { error } = await supabase.from("submodulos").insert(novosSubs);
        if (error) throw error;
      }
    }
    return json({ gravado: gravar, mudancas: plano.mudancas, avisos: plano.avisos });
  } catch (err) {
    console.error("[sincronizar-modulos] erro:", err);
    return json({ error: "Falha ao sincronizar" }, 500);
  }
});
