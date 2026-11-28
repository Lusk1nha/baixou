/** Anchor of a section, so the side list can jump to it. */
export const sectionId = (title: string) =>
  'settings-' +
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
