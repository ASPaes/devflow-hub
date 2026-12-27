-- Identidade da tela do DoctorSaaS de onde o módulo/submódulo veio, gravada pela
-- function sincronizar-modulos. Nulo = cadastrado à mão, a sincronização não mexe.
-- Aplicada em produção pelo SQL Editor em 27/12/2026.
alter table public.modulos add column if not exists chave_origem text unique;
alter table public.submodulos add column if not exists chave_origem text unique;
