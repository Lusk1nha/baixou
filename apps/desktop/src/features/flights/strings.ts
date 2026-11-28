import { MAX_FLEX_DAYS, type DealLevel, type FlightInputError, type NoFareReason } from '@/domain';

export const flightsStrings = {
  title: 'Voos',
  count: (n: number) => (n === 1 ? '1 rota acompanhada' : `${n} rotas acompanhadas`),
  add: 'Adicionar voo',
  addHint:
    'Diga a rota e as datas exatas. O Baixou confere o Google Voos a cada 12 horas e mostra se o preço é uma promoção.',
  emptyTitle: 'Nenhum voo acompanhado',
  emptyBody:
    'Escolha os aeroportos e as datas da viagem. O Baixou avisa quando o preço cair ou virar promoção.',
  route: (from: string, to: string) => `${from} → ${to}`,
  oneWay: 'Só ida',
  roundTrip: (days: number) => `Ida e volta · ${days} ${days === 1 ? 'dia' : 'dias'}`,
  /** `ida 4 de fev. · volta 10 de fev.`, or just the way out. */
  trip: (go: string, back: string | null) => (back ? `ida ${go} · volta ${back}` : `ida ${go}`),
  slack: (days: number) => `± ${days} ${days === 1 ? 'dia' : 'dias'} de folga`,
  departAfter: (time: string) => `saída após ${time.replace(':00', 'h')}`,
  passengers: (n: number) => (n === 1 ? '1 adulto' : `${n} adultos`),
  yourDates: 'Suas datas',
  dates: (go: string, back: string | null) => (back ? `${go} → ${back}` : go),
  stops: (n: number) => (n === 0 ? 'direto' : n === 1 ? '1 parada' : `${n} paradas`),
  leaves: (time: string) => `sai ${time}`,
  searching: 'Procurando voos…',
  searchingHint: (dates: number) =>
    dates === 1
      ? 'Uma busca no Google Voos. Leva alguns segundos.'
      : `Uma busca por data de ida, com intervalo entre elas: cerca de ${Math.ceil((dates * 11) / 60)} min.`,
  noFare: 'Nenhum voo nas suas datas',
  noFareReason: {
    not_open:
      'O Google ainda não abriu passagens para essa data (costuma abrir uns 11 meses antes). O Baixou tenta de novo a cada 12 horas.',
    none: 'O Google não listou voos nessa data. Confira os aeroportos, as datas e o filtro de horário.',
    blocked: 'O Google barrou a busca por agora. O Baixou tenta de novo mais tarde.',
    offline: 'Sem conexão na última tentativa. O Baixou tenta de novo em breve.',
  } satisfies Record<NoFareReason, string>,
  deal: {
    label: {
      deal: 'Promoção',
      normal: 'Preço normal',
      high: 'Preço alto',
    } satisfies Record<DealLevel, string>,
    unknown: 'Ainda sem referência de preço',
    below: (percent: number) => `${percent}% abaixo do normal para a rota`,
    belowAmount: (amount: string) => `${amount} a menos`,
    normal: 'Dentro do que costuma custar nessa rota',
    high: 'Acima do que costuma custar nessa rota',
    lowestSeen: 'O menor preço entre as checagens do Baixou',
    aboveLowest: (percent: number) => `${percent}% acima do menor preço que o Baixou viu`,
    source: 'Segundo o histórico do Google Voos',
  },
  nearby: {
    title: 'Dias perto das suas datas',
    hint: 'Só para comparar: o Baixou acompanha primeiro as suas datas.',
    cheaper: (day: string, amount: string) =>
      `Saindo ${day}, o mesmo voo sai ${amount} mais barato.`,
    none: 'Suas datas são as mais baratas da folga.',
  },
  back: 'Voos',
  notFoundTitle: 'Esse voo não está mais na lista',
  notFoundBody: 'Ele pode ter sido removido. O histórico continua salvo.',
  backToList: 'Ver os voos',
  chartTitle: 'Preço ao longo das checagens',
  chartAria: 'Gráfico do preço da passagem a cada checagem.',
  chartBest: 'Suas datas',
  chartByDate: 'Ver por data',
  chartByDateHint: (picked: string | null) =>
    picked
      ? `Linha cheia: as suas datas. Tracejadas: cada data de ida; ${picked} em destaque.`
      : 'Linha cheia: o preço acompanhado. Tracejadas: cada data de ida.',
  chartEmpty: 'O gráfico aparece depois de duas checagens. O Baixou confere a cada 12 horas.',
  lastCheck: 'Última checagem, por data de ida',
  noFlightThatDay: 'Nenhum voo',
  alertsTitle: 'Avisos desta rota',
  alertLine: (price: string, before: string) => `Menor preço já visto: ${price} (antes ${before})`,
  verdictAlertLine: (price: string, below: string | null) =>
    below
      ? `Google diz que está barato: ${price}, ${below} abaixo do normal`
      : `Google diz que está barato: ${price}`,
  flightsOfDay: (n: number) => (n === 1 ? 'Ver o voo' : `Ver os ${n} voos`),
  outsideFilter: (after: string) => `Sai antes das ${after}`,
  daysTitle: 'Datas de ida',
  history: (checks: number) => `Últimas ${checks} checagens`,
  dayLabel: (date: string, price: string | null) =>
    price ? `${date}: ${price}` : `${date}: sem voo`,
  cheapestDay: 'mais barato',
  pickedDay: 'suas datas',
  checked: (when: string) => `Conferido ${when}`,
  archive: 'Parar de acompanhar',
  archived: 'Voo fora da lista. O histórico fica salvo.',
  form: {
    origin: 'De onde',
    destination: 'Para onde',
    originPlaceholder: 'Escolha a origem',
    destinationPlaceholder: 'Escolha o destino',
    pickPlace: 'Escolha um aeroporto',
    searchPlace: 'Buscar cidade ou código',
    noPlace: 'Nenhum aeroporto com esse nome.',
    route: 'Rota',
    swap: 'Inverter origem e destino',
    placeHint: 'Escolha na lista: o Google entende o aeroporto pelo código, sem confundir cidades.',
    trip: 'Viagem',
    roundTrip: 'Ida e volta',
    oneWay: 'Só ida',
    dates: 'Datas da viagem',
    datesHint: {
      empty: 'Toque no dia da ida.',
      picking: 'Agora o dia da volta.',
    },
    slack: 'Folga nas datas',
    slackHint: `Também olha dias perto das suas, só para comparar. Cada dia a mais é uma busca (até ${MAX_FLEX_DAYS} para cada lado).`,
    slackOption: (n: number) => (n === 0 ? 'Exatas' : `± ${n}`),
    passengers: 'Adultos',
    less: (what: string) => `Menos ${what.toLowerCase()}`,
    more: (what: string) => `Mais ${what.toLowerCase()}`,
    departAfter: 'Sair depois de',
    anyTime: 'Qualquer horário',
    hour: (h: number) => `${h}h`,
    summary: {
      go: (day: string) => `Ida ${day}`,
      back: (day: string) => `volta ${day}`,
      searches: (n: number) => (n === 1 ? '1 busca no Google Voos' : `${n} buscas no Google Voos`),
      none: 'Escolha a rota e as datas.',
    },
    submit: 'Acompanhar',
    submitting: 'Procurando voos…',
    added: (route: string) => `${route} adicionado. Conferimos de novo a cada 12 horas.`,
    errors: {
      place_missing: 'Escolha de onde sai e para onde vai.',
      same_place: 'A origem e o destino são o mesmo lugar.',
      date_missing: 'Escolha a data da ida e a da volta.',
      date_past: 'A data da ida já passou.',
      return_before: 'A volta precisa ser depois da ida.',
      trip_too_long: 'A viagem pode ter até 60 dias.',
      flex: `A folga vai de 0 a ${MAX_FLEX_DAYS} dias.`,
      passengers: 'De 1 a 9 adultos.',
    } satisfies Record<FlightInputError, string>,
  },
} as const;
