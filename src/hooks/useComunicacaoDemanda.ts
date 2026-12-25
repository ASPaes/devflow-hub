import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { traduzirErroIA } from "@/lib/erroIA";
import type {
  CanalComunicacao,
  ComunicacaoDemanda,
  DadosComunicacaoDemanda,
  MensagemGerada,
  MomentoComunicacao,
} from "@/types/comunicacao";

/**
 * A conversa inteira com o cliente nesta demanda — o que saiu e o que ele
 * respondeu — com o texto integral de cada mensagem. Em ordem cronológica: é
 * uma conversa, a resposta tem que vir depois da mensagem que ela responde.
 * Quem enxerga é decidido pela RLS da tabela.
 */
export function useComunicacoesDemanda(demandaId: string | undefined) {
  return useQuery<ComunicacaoDemanda[]>({
    queryKey: ["comunicacoes-demanda", demandaId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demanda_comunicacoes")
        .select(
          "id, canal, direcao, email_destinatario, telefone_destinatario, nome_destinatario, remetente_email, remetente_nome, assunto, corpo_texto, enviado_em, status, erro_detalhe, anexos",
        )
        .eq("demanda_id", demandaId!)
        .order("enviado_em", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as ComunicacaoDemanda[];
    },
    enabled: !!demandaId,
    staleTime: 30_000,
  });
}

/**
 * O invoke() do supabase-js descarta o corpo quando a function responde não-2xx:
 * sobra só "Edge Function returned a non-2xx status code". As nossas functions
 * devolvem o motivo em `{ error }`, então lemos a Response que vem no `context`.
 */
export async function mensagemDoErro(error: unknown, fallback: string): Promise<string> {
  const ctx = (error as { context?: unknown })?.context;
  if (ctx && typeof (ctx as Response).text === "function") {
    const res = ctx as Response;
    let texto = "";
    try {
      texto = (await res.clone().text()).trim();
    } catch {
      // corpo já consumido ou ilegível
    }
    let corpo: { error?: unknown; message?: unknown; msg?: unknown; code?: unknown } | null = null;
    try {
      corpo = texto ? JSON.parse(texto) : null;
    } catch {
      // não era JSON (página de erro, timeout do gateway)
    }
    if (corpo?.error) return String(corpo.error);

    // Resposta que não veio do nosso código: gateway (401 de sessão, 504/546 de
    // tempo ou limite do worker). Sem isto sobrava só a frase genérica e não
    // dava para saber o que houve (DEM-0666, 19/11/2026).
    const porStatus: Record<number, string> = {
      401: "sessão expirada, saia e entre de novo",
      504: "o servidor demorou demais para responder",
      546: "o servidor estourou o limite de processamento",
    };
    const detalhe = String(corpo?.message ?? corpo?.msg ?? corpo?.code ?? texto).slice(0, 200);
    return [`HTTP ${res.status}`, porStatus[res.status], detalhe].filter(Boolean).join(": ");
  }
  return (error as { message?: string })?.message || fallback;
}

/**
 * Contexto pra comunicar o cliente: demanda, solicitante (com e-mail e telefone),
 * todos os pareceres e o histórico de envios.
 * Exige `editar_qualquer_demanda` — a própria RPC barra quem não tem.
 */
export function useDadosComunicacao(demandaId: string | undefined, enabled = true) {
  return useQuery<DadosComunicacaoDemanda>({
    queryKey: ["comunicacao-demanda", demandaId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("obter_dados_comunicacao_demanda", {
        p_demanda_id: demandaId!,
      });
      if (error) throw error;
      return data as unknown as DadosComunicacaoDemanda;
    },
    enabled: !!demandaId && enabled,
    staleTime: 30_000,
  });
}

/** Sugere assunto e corpo com IA. O agente ainda edita antes de enviar. */
export function useGerarMensagemCliente() {
  return useMutation<
    MensagemGerada,
    Error,
    { demandaId: string; canal: CanalComunicacao; momento?: MomentoComunicacao }
  >({
    mutationFn: async ({ demandaId, canal, momento }) => {
      const { data, error } = await supabase.functions.invoke("gerar-mensagem-cliente", {
        body: { demanda_id: demandaId, canal, momento },
      });
      if (error) throw new Error(await mensagemDoErro(error, "Erro ao gerar mensagem"));
      if (data?.error) throw new Error(data.error);
      if (!data?.corpo) throw new Error("A IA devolveu uma mensagem vazia");
      return data as MensagemGerada;
    },
    onError: (err) => {
      const m = err.message || "";
      // Primeiro: o JSON da API pode conter "403" por acaso (request_id).
      const erroIA = traduzirErroIA(m);
      if (erroIA) {
        toast.error(erroIA);
      } else if (m.includes("Nenhum retorno")) {
        toast.error("Registre o parecer na aba Retornos antes de gerar a mensagem");
      } else if (m.includes("permissão") || m.includes("403")) {
        toast.error("Você não tem permissão para comunicar o cliente");
      } else if (m.includes("ANTHROPIC_API_KEY")) {
        toast.error("Configuração da IA pendente. Avise o admin.");
      } else {
        toast.error(`Erro ao gerar mensagem: ${m}`);
      }
    },
  });
}

export interface EnvioComunicacaoInput {
  demandaId: string;
  canal: CanalComunicacao;
  corpo: string;
  assunto?: string;
  /** Sobrescreve o destinatário do cadastro. No WhatsApp, também fica salvo no perfil. */
  email?: string;
  telefone?: string;
}

export function useEnviarComunicacao() {
  const qc = useQueryClient();
  return useMutation<
    { ok: true; canal: CanalComunicacao; destinatario: string },
    Error,
    EnvioComunicacaoInput
  >({
    mutationFn: async ({ demandaId, canal, corpo, assunto, email, telefone }) => {
      const { data, error } = await supabase.functions.invoke("notificar-cliente-demanda", {
        body: {
          demanda_id: demandaId,
          canal,
          corpo,
          assunto,
          email,
          telefone,
        },
      });
      if (error) throw new Error(await mensagemDoErro(error, "Erro ao enviar"));
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (res, vars) => {
      qc.invalidateQueries({ queryKey: ["comunicacao-demanda", vars.demandaId] });
      qc.invalidateQueries({ queryKey: ["comunicacoes-demanda", vars.demandaId] });
      // O envio cria um comentário automático na demanda
      qc.invalidateQueries({ queryKey: ["comentarios", vars.demandaId] });
      toast.success(
        res.canal === "email" ? `E-mail enviado para ${res.destinatario}` : "WhatsApp enviado",
      );
    },
    onError: (err) => {
      const m = err.message || "";
      if (m.includes("sem e-mail")) {
        toast.error("O solicitante não tem e-mail cadastrado");
      } else if (m.includes("Telefone")) {
        toast.error("Informe um telefone válido com DDD");
      } else if (m.includes("SMTP não configurado")) {
        toast.error("Envio de e-mail ainda não configurado. Avise o admin.");
      } else if (m.includes("DEVFLOW_WA_SECRET")) {
        toast.error("Integração de WhatsApp não configurada. Avise o admin.");
      } else {
        toast.error(m.startsWith("HTTP ") ? `Erro ao enviar (${m})` : m || "Erro ao enviar");
      }
    },
  });
}
