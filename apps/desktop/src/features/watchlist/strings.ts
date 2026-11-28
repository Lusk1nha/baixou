export const watchlistStrings = {
  /** Store chip when the item is watched in several stores: where the best price is, and how many. */
  storeIn: (store: string, n: number) => `${store} · em ${n} lojas`,
  title: 'Sua lista',
  description: 'Os produtos que o Baixou acompanha para você.',
  pastePlaceholder: 'Cole o link de um produto',
  pasteLabel: 'Link do produto',
  addButton: 'Acompanhar',
  pasteEmpty: 'Cole um link primeiro.',
  emptyTitle: 'Comece colando um link',
  emptyBody:
    'Copie o endereço de um produto na loja, cole aqui e o Baixou avisa quando o preço cair.',
  steps: [
    'Copie o link do produto na loja',
    'Cole aqui e confira o preço que lemos',
    'Escolha uma meta e deixe com o Baixou',
  ],
  emptyExample: 'Exemplo: https://www.kabum.com.br/produto/playstation-5-slim',
  stats: {
    watching: 'Acompanhando',
    dropped: 'Caíram esta semana',
    onGoal: 'Na sua meta',
  },
  add: 'Adicionar produto',
  addHint: 'Cole o link do produto na loja.',
  searchPlaceholder: 'Filtrar produtos',
  columns: {
    product: 'Produto',
    price: 'Preço',
    week: '7 dias',
    trend: 'Tendência',
    state: 'Situação',
  },
  count: (n: number) => (n === 1 ? '1 produto' : `${n} produtos`),
  attentionLabel: 'Precisam de atenção',
  attentionUnit: 'itens',
  units: { watching: 'produtos', dropped: 'itens', onGoal: 'metas' },
  filters: {
    all: 'Todos',
    dropping: 'Em queda',
    goal: 'Na meta',
    attention: 'Precisa de atenção',
  },
  filterEmpty: 'Nenhum item aqui agora.',
  preview: {
    reading: 'Lendo o preço nessa página…',
    readOk: (price: string) => `Li ${price} nessa página`,
    nameLabel: 'Nome',
    goalTitle: 'Avise quando chegar a',
    goalNone: 'Sem meta',
    goalCustom: 'Outro valor',
    goalCustomLabel: 'Valor da meta',
    goalCustomError: 'Digite um valor menor que o preço de hoje.',
    goalBelow: (percent: number) => `−${percent}%`,
    noGoalHint: 'Sem meta, avisamos quando for o menor preço já visto.',
    cancel: 'Cancelar',
    confirm: 'Acompanhar',
    added: (name: string) => `Pronto, o Baixou está de olho em ${name}`,
    failTitle: 'Não consegui ler o preço',
    unsupportedTitle: 'Essa loja ainda não funciona no Baixou',
    tryAnother: 'Tentar outro link',
    reasons: {
      invalid_link: 'Isso não parece um link de produto. Copie o endereço completo da página.',
      unsupported:
        'O Baixou ainda não lê essa loja: o Mercado Livre só mostra o preço para quem entra na conta. Procure o mesmo produto em outra loja.',
      blocked:
        'A loja recusou a leitura agora. Algumas lojas bloqueiam por um tempo; tente de novo mais tarde.',
      price_not_found:
        'A página abriu, mas não achei o preço. Confira se é a página do produto, não a de busca.',
      gone: 'Esse link não leva mais a um produto. Ele pode ter saído do ar ou mudado de endereço.',
      out_of_stock: 'O produto está sem estoque agora. Tente adicionar de novo quando voltar.',
      network: 'Não consegui falar com a loja. Confira a internet e tente de novo.',
    },
  },
  banners: {
    offlineTitle: 'Sem conexão',
    offlineBody: 'As checagens voltam sozinhas quando a internet voltar. Nada é marcado como erro.',
    storeTitle: (store: string) => `${store} está bloqueando as checagens`,
    storeBody: (count: number) =>
      count === 1
        ? '1 item não está sendo atualizado. O preço mostrado pode estar velho.'
        : `${count} itens não estão sendo atualizados. Os preços mostrados podem estar velhos.`,
    tryBrowser: 'Tentar com navegador',
    pauseStore: 'Pausar loja por 24 h',
    storePaused: (store: string) => `${store} pausada por 24 horas`,
    retrying: 'Vamos tentar de novo com um navegador na próxima checagem',
  },
} as const;
