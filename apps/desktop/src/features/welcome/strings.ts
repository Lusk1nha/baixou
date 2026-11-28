export const welcomeStrings = {
  madeBy: 'Feito por Lucas Pedro da Hora',
  madeByLabel: 'Abrir o portfólio de Lucas Pedro da Hora no navegador',
  login: {
    greeting: 'De olho nos preços,',
    greetingAccent: 'sem você precisar olhar.',
    enter: 'Entrar',
    loading: 'Abrindo o Baixou',
    privacy: 'Tudo fica salvo só neste computador.',
  },
  intro: {
    name: {
      title: 'Como podemos te chamar?',
      body: 'Só para deixar a conversa mais pessoal. Fica neste computador.',
      label: 'Seu nome',
      placeholder: 'Seu nome ou apelido',
    },
    look: {
      title: 'Deixe com a sua cara',
      body: 'Escolha o tema e a cor. Dá para mudar quando quiser.',
    },
    system: {
      title: 'Fique de olho sem abrir o app',
      body: 'O Baixou só vigia enquanto está aberto, então o melhor é ele começar junto com o computador.',
      start: 'Abrir com o computador',
      startHint: 'Ele fica na bandeja, quietinho.',
      notify:
        'Os avisos chegam como notificação do computador. Quer receber no celular? Ligue o Telegram depois, em Configurações.',
      loading: 'Carregando suas configurações',
    },
    skip: 'Pular',
    back: 'Voltar',
    next: 'Continuar',
    start: 'Começar',
    progress: (step: number, total: number) => `Passo ${step} de ${total}`,
    slides: [
      {
        title: 'O que é o Baixou',
        body: 'Um vigia de preços que mora no seu computador. Você mostra o que quer comprar e ele avisa quando o preço cair.',
      },
      {
        title: 'Como funciona',
        body: 'Três passos, e o resto é com a gente.',
        steps: [
          { title: 'Cole o link', body: 'Do produto na loja, ou uma rota de voo.' },
          { title: 'Escolha uma meta', body: 'O preço em que vale a pena comprar.' },
          { title: 'Deixe com o Baixou', body: 'Ele confere de tempos em tempos e avisa você.' },
        ],
      },
      {
        title: 'Sem pressa, sem bagunça',
        body: 'Feito para ser leve e confiável.',
        points: [
          {
            title: 'Gentil com as lojas',
            body: 'Poucas consultas, com intervalo. Ninguém é bloqueado.',
          },
          {
            title: 'Só alerta de verdade',
            body: 'Se o preço parece estranho, o Baixou confere antes de avisar.',
          },
          {
            title: 'Seus dados são seus',
            body: 'Sem conta e sem servidor. O histórico fica com você.',
          },
        ],
      },
    ],
  },
} as const;
