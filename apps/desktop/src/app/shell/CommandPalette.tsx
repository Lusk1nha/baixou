import { useNavigate } from '@tanstack/react-router';
import { Bell, Laptop, List, Moon, Palette, Plus, Settings, Sun } from 'lucide-react';
import { useEffect } from 'react';

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useItems } from '@/features/watchlist';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { ProductImage } from '@/shared/ui/ProductImage';
import { formatMoney } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { palettes, usePaletteStore } from '@/shared/state/palette';
import { useThemeStore } from '@/shared/state/theme';
import { useUiStore } from '@/shared/state/ui';

const s = {
  title: 'Ir para…',
  description: 'Busque um produto, uma tela ou uma ação.',
  placeholder: 'Buscar produto, tela ou ação',
  empty: 'Nada encontrado.',
  actions: 'Ações',
  add: 'Adicionar produto',
  items: 'Seus produtos',
  screens: 'Telas',
  theme: 'Tema',
};

export function CommandPalette() {
  const open = useUiStore((state) => state.paletteOpen);
  const setOpen = useUiStore((state) => state.setPaletteOpen);
  const requestFocusAdd = useUiStore((state) => state.requestFocusAdd);
  const setTheme = useThemeStore((state) => state.setTheme);
  const setPalette = usePaletteStore((state) => state.setPalette);
  const navigate = useNavigate();
  const { data: items } = useItems();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen(!useUiStore.getState().paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title={s.title} description={s.description}>
      <Command>
        <CommandInput placeholder={s.placeholder} />
        <CommandList>
          <CommandEmpty>{s.empty}</CommandEmpty>
          <CommandGroup heading={s.actions}>
            <CommandItem
              onSelect={() =>
                run(() => {
                  void navigate({ to: '/' }).then(requestFocusAdd);
                })
              }
            >
              <Plus />
              {s.add}
            </CommandItem>
          </CommandGroup>
          {items?.length ? (
            <CommandGroup heading={s.items}>
              {items.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`${item.name} ${item.store}`}
                  onSelect={() =>
                    run(() => void navigate({ to: '/item/$id', params: { id: item.id } }))
                  }
                >
                  <ProductImage category={item.category} className="size-7 rounded-lg" />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.health === 'healthy' ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {item.price === null ? '' : formatMoney(item.price)}
                    </span>
                  ) : (
                    <HealthBadge health={item.health} />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          <CommandGroup heading={s.screens}>
            <CommandItem onSelect={() => run(() => void navigate({ to: '/' }))}>
              <List />
              {strings.nav.watchlist}
            </CommandItem>
            <CommandItem onSelect={() => run(() => void navigate({ to: '/alerts' }))}>
              <Bell />
              {strings.nav.alerts}
            </CommandItem>
            <CommandItem onSelect={() => run(() => void navigate({ to: '/settings' }))}>
              <Settings />
              {strings.nav.settings}
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading={s.theme}>
            <CommandItem onSelect={() => run(() => setTheme('light'))}>
              <Sun />
              {strings.theme.light}
            </CommandItem>
            <CommandItem onSelect={() => run(() => setTheme('dark'))}>
              <Moon />
              {strings.theme.dark}
            </CommandItem>
            <CommandItem onSelect={() => run(() => setTheme('system'))}>
              <Laptop />
              {strings.theme.system}
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading={strings.palette.label}>
            {palettes.map((name) => (
              <CommandItem key={name} onSelect={() => run(() => setPalette(name))}>
                <Palette />
                {strings.palette[name]}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
