// So aceita o workflow sincronizar-modulos.yml rodando na main do DoctorSaaS.
// O token e emitido e assinado pelo GitHub a cada run; nao ha segredo guardado.
export const EMISSOR = "https://token.actions.githubusercontent.com";
export const PUBLICO = "doctordev-sincronizar-modulos";
const REPO = "ASPaes/aspdoctorsaas";
const MAIN = "refs/heads/main";
const WORKFLOW = `${REPO}/.github/workflows/sincronizar-modulos.yml@${MAIN}`;

/** Confere as claims de um token cuja assinatura, emissor e publico JA foram validados. */
export function origemPermitida(claims: Record<string, unknown>): boolean {
  return claims.repository === REPO &&
    claims.ref === MAIN &&
    claims.workflow_ref === WORKFLOW &&
    (claims.event_name === "push" || claims.event_name === "workflow_dispatch");
}
