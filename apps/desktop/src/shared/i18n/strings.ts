export const strings = {
  appName: 'Baixou',
  tagline: 'De olho nos preços',
  nav: {
    watchlist: 'Lista',
    alerts: 'Alertas',
    settings: 'Configurações',
    search: 'Buscar',
  },
  theme: {
    label: 'Tema',
    system: 'Sistema',
    light: 'Claro',
    dark: 'Escuro',
  },
  palette: { label: 'Paleta', volt: 'Volt', ocean: 'Oceano', indigo: 'Índigo', aurora: 'Aurora' },
  health: {
    healthy: { label: 'Atualizado', hint: 'Preço lido na última checagem.' },
    stale: {
      label: 'Desatualizado',
      hint: 'Faz tempo que não conseguimos ler o preço. O valor mostrado pode ter mudado.',
    },
    blocked: {
      label: 'Bloqueado',
      hint: 'A loja está recusando as checagens. Tente de novo mais tarde ou abra a página.',
    },
    price_not_found: {
      label: 'Preço não encontrado',
      hint: 'A página abriu, mas não achamos o preço. O link pode ter mudado.',
    },
    gone: { label: 'Link inválido', hint: 'A página não existe mais ou virou outro produto.' },
    out_of_stock: { label: 'Sem estoque', hint: 'Avisamos quando voltar.' },
    paused: { label: 'Pausado', hint: 'Este item não está sendo checado.' },
  },
  outcome: {
    read: 'Leu o preço',
    out_of_stock: 'Sem estoque',
    blocked: 'Bloqueado pela loja',
    price_not_found: 'Preço não encontrado',
    gone: 'Link inválido',
    network: 'Loja fora do ar',
    suspicious: 'Leitura duvidosa, conferindo',
    missed: 'Computador desligado',
  },
  common: {
    retry: 'Tentar de novo',
    openPage: 'Abrir a página',
    checkNow: 'Verificar agora',
    pause: 'Pausar',
    resume: 'Retomar',
    archive: 'Arquivar',
    markBought: 'Marcar como comprado',
    cancel: 'Cancelar',
    save: 'Salvar',
    seenAgo: (relative: string) => `visto ${relative}`,
    lastSeenAgo: (relative: string) => `último preço visto ${relative}`,
    noPrice: 'Sem preço ainda',
    noChange: 'sem mudança',
    lowestEver: 'Menor preço registrado',
    onGoal: 'Na sua meta',
    goal: (value: string) => `meta ${value}`,
    errorTitle: 'Não deu para carregar',
    errorBody: 'Algo falhou do nosso lado. Seus dados estão salvos; tente de novo.',
    checking: 'Verificando…',
    checked: 'Preço verificado',
    stillFailing: 'Ainda não deu para ler o preço',
    paused: 'Item pausado',
    resumed: 'Checagens retomadas',
    archived: 'Item arquivado. O histórico continua salvo.',
  },
  errors: {
    'item.not_found': 'Esse item não existe mais.',
    'item.invalid_transition': 'Não dá para fazer isso com este item agora.',
    'link.invalid': 'Isso não parece um link de produto.',
    'link.not_readable':
      'Não consegui ler o preço dessa página agora. Tente de novo em alguns minutos.',
    'input.invalid': 'Confira os valores e tente de novo.',
    'storage.failed':
      'Não consegui salvar no seu computador. Tente de novo; se continuar, reinicie o Baixou.',
    'notify.unavailable': 'O Telegram chega na próxima versão do Baixou.',
    'notify.failed':
      'O sistema não mostrou a notificação. Confira se o Baixou pode enviar notificações.',
    'network.offline':
      'Sem conexão com a internet. Nada foi marcado como erro; tente quando ela voltar.',
    'settings.autostart_failed': 'Não consegui mudar a inicialização com o sistema.',
    generic: 'Algo deu errado. Tente de novo.',
  },
} as const;

type ErrorCode = Exclude<keyof typeof strings.errors, 'generic'>;

/** pt-BR text for an error from the gateway (`AppError { code }` from the shell, or an `Error`). */
export function errorText(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : error instanceof Error
        ? error.message
        : '';
  return code in strings.errors ? strings.errors[code as ErrorCode] : strings.errors.generic;
}
