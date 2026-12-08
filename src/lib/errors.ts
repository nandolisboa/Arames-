const ERROR_TRANSLATIONS: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
  [
    /too many requests|rate limit/i,
    'Muitas tentativas. Aguarde um momento e tente novamente.',
  ],
  [/user not found/i, 'Usuário não encontrado.'],
  [
    /jwt expired|session.*expired|refresh token/i,
    'Sua sessão expirou. Entre novamente.',
  ],
  [
    /failed to fetch|networkerror|network request failed|fetch/i,
    'Falha de conexão. Verifique a internet e tente novamente.',
  ],
  [
    /row-level security|permission denied|not authorized/i,
    'Você não tem permissão para executar esta operação.',
  ],
  [/duplicate key|already exists/i, 'Já existe um registro igual cadastrado.'],
  [/timeout|timed out/i, 'A solicitação demorou mais que o esperado. Tente novamente.'],
];

export function formatAppError(error: unknown, fallback: string): string {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' &&
          error !== null &&
          'message' in error &&
          typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : typeof error === 'string'
          ? error
          : '';

  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;

  for (const [pattern, translation] of ERROR_TRANSLATIONS) {
    if (pattern.test(trimmed)) return translation;
  }

  return trimmed;
}
