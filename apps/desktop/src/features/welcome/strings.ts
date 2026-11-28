export const welcomeStrings = {
  login: {
    greeting: 'De olho nos preços,',
    greetingAccent: 'sem você precisar olhar.',
    enter: 'Entrar',
    loading: 'Abrindo o Baixou',
    privacy: 'Tudo fica salvo só neste computador.',
  },
  intro: {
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
