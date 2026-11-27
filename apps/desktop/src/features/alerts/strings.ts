export const alertsStrings = {
  title: 'Alertas',
  description: 'Quedas de preço, metas atingidas e itens que precisam de atenção.',
  emptyTitle: 'Seus alertas aparecem aqui',
  emptyBody:
    'Quando um produto cair ou bater a sua meta, você vê o aviso aqui e recebe uma notificação.',
  markAllSeen: 'Marcar tudo como lido',
  today: 'Hoje',
  yesterday: 'Ontem',
  earlier: 'Antes',
  unseen: 'Novo',
  kinds: {
    below_target: (price: string) => `Chegou na sua meta: ${price}`,
    new_low: (price: string) => `Menor preço já visto: ${price}`,
    drop_percent: (price: string) => `Caiu bastante: ${price}`,
    back_in_stock: (price: string) => `Voltou ao estoque por ${price}`,
    item_broken: 'Parou de atualizar. Veja o que aconteceu.',
  },
  fromPrice: (price: string) => `antes ${price}`,
} as const;
