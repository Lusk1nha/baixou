export const strings = {
  appName: 'Baixou',
  tagline: 'De olho nos preços',
  nav: {
    watchlist: 'Lista',
    flights: 'Voos',
    alerts: 'Alertas',
    settings: 'Configurações',
    search: 'Buscar',
  },
  update: {
    title: (latest: string) => `O Baixou ${latest} já está disponível`,
    bodyInstall: (current: string) =>
      `Você está na ${current}. O Baixou baixa a nova, troca o arquivo e reinicia sozinho. Seus dados ficam.`,
    bodyPackage: (current: string) =>
      `Você está na ${current}. Atualize pelo gerenciador de pacotes (no Arch, yay -Syu) ou baixe a nova versão. Seus dados ficam.`,
    download: 'Baixar',
    install: 'Atualizar agora',
    downloading: (percent: number | null) =>
      percent === null ? 'Baixando…' : `Baixando ${percent}%`,
    restarting: 'Reiniciando…',
    later: 'Depois',
  },
  theme: {
    label: 'Tema',
    system: 'Sistema',
    light: 'Claro',
    dark: 'Escuro',
  },
  commandPalette: {
    title: 'Ir para…',
    description: 'Busque um produto, uma tela ou uma ação.',
    placeholder: 'Buscar produto, tela ou ação',
    empty: 'Nada encontrado.',
    actions: 'Ações',
    add: 'Adicionar produto',
    items: 'Seus produtos',
    screens: 'Telas',
    theme: 'Tema',
    appearance: 'Aparência',
    emptyTitle: 'Nada encontrado',
    emptyHint: 'Tente o nome do produto ou a loja.',
    newAlerts: (count: number) => (count === 1 ? '1 novo' : `${count} novos`),
    needAttention: (count: number) => (count === 1 ? '1 pede atenção' : `${count} pedem atenção`),
    hints: { navigate: 'navegar', open: 'abrir', close: 'fechar' },
  },
  palette: {
    label: 'Paleta',
    volt: 'Volt',
    ayu: 'Ayu',
    ocean: 'Oceano',
    indigo: 'Índigo',
    aurora: 'Aurora',
  },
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
    actionsFor: (name: string) => `Ações para ${name}`,
    cancel: 'Cancelar',
    close: 'Fechar',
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
    'offer.duplicate': 'Esse link já está neste item.',
    'offer.last': 'É a única loja do item. Para parar de acompanhar, arquive o item.',
    'input.invalid': 'Confira os valores e tente de novo.',
    'storage.failed':
      'Não consegui salvar no seu computador. Tente de novo; se continuar, reinicie o Baixou.',
    'notify.telegram_unauthorized':
      'O Telegram não reconheceu esse token. Copie de novo o que o @BotFather mandou (algo como 123456:ABC…).',
    'notify.telegram_no_message':
      'Ainda não chegou mensagem no seu bot. Abra o bot no Telegram, mande um "oi" e tente de novo.',
    'notify.telegram_chat_not_found':
      'O bot não consegue falar com você. Abra o bot no Telegram, toque em Iniciar e conecte de novo.',
    'notify.telegram_offline':
      'Não consegui falar com o Telegram agora. Confira a internet e tente de novo.',
    'notify.telegram_failed': 'O Telegram recusou a mensagem. Tente de novo em alguns minutos.',
    'judge.unreachable':
      'Nada respondeu nesse endereço. Se for o Ollama, confira se ele está aberto (ollama serve) e tente de novo.',
    'judge.unauthorized':
      'O serviço pediu uma chave válida. Cole a sua chave (inteira) e tente de novo.',
    'judge.not_found':
      'Esse endereço não tem esse modelo. Confira o endereço (ele termina em /v1) e escolha um modelo da lista.',
    'judge.failed': 'O serviço de IA não respondeu como esperado. Tente outro modelo.',
    'notify.failed':
      'O sistema não mostrou a notificação. Confira se o Baixou pode enviar notificações.',
    'network.offline':
      'Sem conexão com a internet. Nada foi marcado como erro; tente quando ela voltar.',
    'update.failed':
      'Não consegui atualizar agora. Baixe a nova versão pela página de downloads (botão Baixar) e tente de novo mais tarde.',
    'update.unsupported':
      'Esta instalação é atualizada pelo gerenciador de pacotes. Use o botão Baixar para ver a nova versão.',
    'settings.autostart_failed': 'Não consegui mudar a inicialização com o sistema.',
    generic: 'Algo deu errado. Tente de novo.',
  },
} as const;

type ErrorCode = Exclude<keyof typeof strings.errors, 'generic'>;

/** pt-BR text for an error from the gateway (`AppError { code }` from the shell, or an `Error`). */
/** The stable code of an error from the gateway, or an empty string. */
export function errorCode(error: unknown): string {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : error instanceof Error
      ? error.message
      : '';
}

export function errorText(error: unknown): string {
  const code = errorCode(error);
  return code in strings.errors ? strings.errors[code as ErrorCode] : strings.errors.generic;
}
