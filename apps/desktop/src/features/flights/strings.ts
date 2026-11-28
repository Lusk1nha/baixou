import { MAX_WINDOW_DAYS, type FlightInputError } from '@/domain';

export const flightsStrings = {
  title: 'Voos',
  count: (n: number) => (n === 1 ? '1 rota acompanhada' : `${n} rotas acompanhadas`),
  add: 'Adicionar voo',
  addHint: 'O Baixou procura cada data de ida no Google Voos e confere de novo a cada 12 horas.',
  emptyTitle: 'Nenhum voo acompanhado',
  emptyBody:
    'Diga a rota e as datas possíveis. O Baixou acha o dia mais barato e avisa quando o preço cair.',
  route: (from: string, to: string) => `${from} → ${to}`,
  oneWay: 'Só ida',
  roundTrip: (days: number) => `Ida e volta · ${days} ${days === 1 ? 'dia' : 'dias'}`,
  window: (start: string, end: string | null) =>
    end ? `ida de ${start} a ${end}` : `ida em ${start}`,
  departAfter: (time: string) => `saída após ${time.replace(':00', 'h')}`,
  passengers: (n: number) => (n === 1 ? '1 adulto' : `${n} adultos`),
  best: 'Melhor escolha',
  dates: (go: string, back: string | null) => (back ? `${go} → ${back}` : go),
  stops: (n: number) => (n === 0 ? 'direto' : n === 1 ? '1 parada' : `${n} paradas`),
  leaves: (time: string) => `sai ${time}`,
  earlier: (cheapest: string, amount: string) =>
    `Em ${cheapest} sai ${amount} mais barato; preferimos a data mais cedo.`,
  searching: 'Procurando voos…',
  searchingHint: (dates: number) =>
    dates === 1
      ? 'Uma busca no Google Voos. Leva alguns segundos.'
      : `Uma busca por data de ida, com intervalo entre elas: cerca de ${Math.ceil((dates * 11) / 60)} min.`,
  noFare: 'Nenhum voo encontrado nessas datas',
  noFareHint: 'Confira se a cidade está escrita como no Google Voos, ou tire o filtro de horário.',
  verdict: {
    low: (amount: string | null) =>
      amount ? `Preço baixo agora · ${amount} abaixo do normal` : 'Preço baixo agora',
    normal: 'Preço normal para a rota',
    high: 'Preço alto para a rota',
  },
  verdictSource: 'Segundo o histórico do Google Voos',
  back: 'Voos',
  notFoundTitle: 'Esse voo não está mais na lista',
  notFoundBody: 'Ele pode ter sido removido. O histórico continua salvo.',
  backToList: 'Ver os voos',
  chartTitle: 'Preço ao longo das checagens',
  chartAria: 'Gráfico do preço da passagem a cada checagem.',
  chartBest: 'Melhor escolha',
  chartByDate: 'Ver por data',
  chartByDateHint: (picked: string | null) =>
    picked
      ? `Linha cheia: a melhor escolha. Tracejadas: cada data de ida; ${picked} em destaque.`
      : 'Linha cheia: a melhor escolha. Tracejadas: cada data de ida.',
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
  pickedDay: 'escolhido',
  checked: (when: string) => `Conferido ${when}`,
  archive: 'Parar de acompanhar',
  archived: 'Voo fora da lista. O histórico fica salvo.',
  form: {
    origin: 'De onde',
    destination: 'Para onde',
    originPlaceholder: 'São Paulo',
    destinationPlaceholder: 'Calama',
    route: 'Rota',
    swap: 'Inverter origem e destino',
    placeHint: 'Nome da cidade funciona melhor que o código do aeroporto.',
    trip: 'Viagem',
    roundTrip: 'Ida e volta',
    oneWay: 'Só ida',
    dates: 'Datas de ida',
    datesHint: {
      empty: 'Toque no primeiro dia em que você poderia ir.',
      picking: `Agora o último dia possível, até ${MAX_WINDOW_DAYS} datas. Ou deixe só esse.`,
    },
    tripDays: 'Dias de viagem',
    passengers: 'Adultos',
    less: (what: string) => `Menos ${what.toLowerCase()}`,
    more: (what: string) => `Mais ${what.toLowerCase()}`,
    departAfter: 'Sair depois de',
    anyTime: 'Qualquer horário',
    hour: (h: number) => `${h}h`,
    summary: {
      window: (start: string, end: string) =>
        start === end ? `Ida em ${start}` : `Ida entre ${start} e ${end}`,
      back: (days: number) => `volta ${days} ${days === 1 ? 'dia' : 'dias'} depois`,
      searches: (n: number) => (n === 1 ? '1 busca no Google Voos' : `${n} buscas no Google Voos`),
      none: 'Escolha a rota e as datas.',
    },
    submit: 'Acompanhar',
    submitting: 'Procurando voos…',
    added: (route: string) => `${route} adicionado. Conferimos de novo a cada 12 horas.`,
    errors: {
      place_missing: 'Preencha de onde sai e para onde vai.',
      same_place: 'A origem e o destino são o mesmo lugar.',
      date_missing: 'Escolha as datas de ida.',
      date_past: 'A primeira data de ida já passou.',
      window_reversed: 'A última data de ida vem antes da primeira.',
      window_too_long: `Escolha até ${MAX_WINDOW_DAYS} datas de ida.`,
      trip_days: 'A viagem precisa ter de 1 a 60 dias.',
      passengers: 'De 1 a 9 adultos.',
    } satisfies Record<FlightInputError, string>,
  },
} as const;
