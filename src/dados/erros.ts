/** Mensagens em português para erros do Supabase/Postgres (sem expor detalhes internos). */
export function mensagemDeErro(e: unknown): string {
  const err = e as { message?: string; code?: string; status?: number } | null;
  const m = err?.message ?? '';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail antes de entrar.';
  if (/already registered|already exists/i.test(m)) return 'Já existe uma conta com este e-mail.';
  if (/CONVITE_INVALIDO|Database error saving new user/i.test(m)) return 'Código de convite inválido. Confira o código que você recebeu.';
  if (/Password should be|weak.?password/i.test(m)) return 'Senha fraca: use pelo menos 8 caracteres, misturando letras e números.';
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  if (/DATA_FORA_DO_PERIODO/.test(m)) return 'A data não está em nenhum período da turma. Ajuste a data ou o calendário da turma.';
  if (/NOTA_ACIMA_DO_MAXIMO/.test(m)) return 'Há nota acima da nota máxima da avaliação.';
  if (/PERIODOS_SOBREPOSTOS/.test(m)) return 'Há períodos com datas sobrepostas.';
  if (/JWT|not authenticated|NAO_AUTENTICADO/i.test(m)) return 'Sua sessão expirou. Entre de novo.';
  if (err?.code === '23505') return 'Já existe um registro igual (por exemplo, um código de estudante repetido).';
  if (err?.code === '23514' || err?.code === '22P02') return 'Algum valor informado é inválido.';
  if (err?.code === '23503') return 'Este item está ligado a outros registros.';
  if (err?.code === '42501' || err?.code === 'PGRST116' || /NAO_ENCONTRADO/.test(m)) return 'Item não encontrado nesta conta.';
  return 'Não foi possível concluir agora. Tente de novo.';
}

export class ErroDados extends Error {}

export function checar<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw new ErroDados(mensagemDeErro(r.error));
  return r.data;
}
