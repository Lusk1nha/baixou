<p align="center">
  <img src="apps/desktop/src-tauri/icons/128x128.png" alt="" width="96" height="96">
</p>

<h1 align="center">Baixou</h1>

<p align="center">
  Um acompanhador de preços que mora na bandeja do sistema.<br>
  Português · <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/Lusk1nha/baixou/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Lusk1nha/baixou/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Lusk1nha/baixou/releases/latest"><img alt="Última versão" src="https://img.shields.io/github/v/release/Lusk1nha/baixou?display_name=tag"></a>
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/github/license/Lusk1nha/baixou"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/watchlist-dark.jpg">
    <img alt="A lista do Baixou, com dados de demonstração" src="docs/images/watchlist-light.jpg" width="820">
  </picture>
</p>

Cole o link de um produto, defina uma meta, e o Baixou confere a loja sozinho, guarda o histórico de preços no seu
computador e avisa quando o preço cai, por notificação do sistema e, se quiser, pelo Telegram. A interface é em português do
Brasil e as lojas que ele conhece melhor são brasileiras.

- **Privado por desenho:** sem servidor, sem conta. Tudo fica num único arquivo SQLite no seu computador.
- **Gentil com as lojas:** um pedido por vez em cada loja, intervalo com variação, frequência baixa (a cada 3 h ou mais) e um
  disjuntor que recua quando a loja reclama.
- **Mesmo produto, outras lojas:** procura o produto em outras lojas e pergunta antes de passar a acompanhá-lo.
- **Honesto com os preços:** um alerta só dispara de uma leitura recente e plausível, nunca de dado velho nem de um salto suspeito.
- **Voos:** acompanha uma rota no Google Flights.
- Feito com Tauri 2, Rust, React e TypeScript.

## Baixar

Escolha o que combina com o seu sistema. Todos os arquivos estão na [página de Releases](https://github.com/Lusk1nha/baixou/releases/latest).

> [!NOTE]
> O `.deb`, o `.rpm` e o pacote do AUR chegam com a primeira versão gerada pelo pipeline novo. Até lá, o AppImage é a opção.

**Arch, CachyOS, Manjaro, EndeavourOS** (AUR, ainda não publicado: o cadastro de novas contas no AUR está fechado por
enquanto, então use o AppImage abaixo até lá):

```bash
yay -S baixou-bin    # ou paru; funciona quando o pacote existir
```

**Debian, Ubuntu e derivadas** (`.deb`), **Fedora e derivadas** (`.rpm`):

```bash
sudo apt install ./Baixou_*_amd64.deb
sudo dnf install ./Baixou-*.rpm
```

**Qualquer outra distro, ou sem root** (AppImage):

```bash
sudo pacman -S --needed fuse2   # base Arch; nas outras instale libfuse2
chmod +x Baixou_*.AppImage
./Baixou_*.AppImage
```

Deixe o AppImage numa pasta fixa: "Abrir com o computador" guarda o caminho dele (os pacotes instalam em `/usr/bin/baixou`,
então não têm esse detalhe).

- **Conferir:** `sha256sum -c --ignore-missing SHA256SUMS` ao lado dos arquivos baixados. Os builds não são assinados, então o
  sistema pode avisar.
- **Bandeja:** no GNOME o ícone da bandeja precisa da extensão AppIndicator (`gnome-shell-extension-appindicator`; o Ubuntu já
  traz). No KDE funciona direto.
- **Atualizar:** uma vez por dia o app procura uma versão nova e mostra uma faixa sob a barra do topo. Com o pacote do AUR é
  `yay -Syu`; com `.deb` ou `.rpm`, instale o arquivo novo por cima; com o AppImage, saia pelo ícone da bandeja e troque o
  arquivo. Seus dados ficam.
- Windows e macOS: ainda sem instalador.

## Primeiros passos

1. **Adicione um produto.** Cole o link na caixa do topo da lista. O Baixou lê a página, mostra o preço que achou e sugere uma
   meta (5%, 10% ou 15% abaixo do preço de hoje, ou a sua). Confirme e ele começa a acompanhar. Ele também procura o mesmo
   produto em outras lojas e pergunta antes de acompanhar qualquer uma.
2. **Deixe na bandeja.** Fechar a janela só a esconde; "Sair" no menu da bandeja encerra. Ele confere cada produto a cada 6 horas
   por padrão (3, 6, 12 ou 24 em Configurações) e recupera o atraso depois que o computador dorme.
3. **Seja avisado.** Quando uma meta é atingida ou um produto chega ao menor preço, você recebe uma notificação do sistema e uma
   entrada em **Alertas**. Em Configurações → Notificações dá para acrescentar o Telegram.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/alerts-dark.png">
    <img alt="A tela de alertas, com dados de demonstração" src="docs/images/alerts-light.png" width="720">
  </picture>
</p>

### Telegram (opcional)

Cada pessoa cria o próprio bot, então nada é compartilhado: crie um com o [@BotFather](https://t.me/BotFather) e cole o token em
Configurações → Notificações → Telegram. Escreva qualquer mensagem para o seu bot e aperte "Já mandei"; o Baixou acha a conversa
e dá um oi. "Enviar teste" manda um alerta de exemplo. O token fica só no seu banco de dados local.

## Quais lojas funcionam

| Loja | Lê o preço | Acha o mesmo produto |
| --- | --- | --- |
| Kabum, Amazon Brasil, Samsung Shop | sim | sim |
| Pichau, Terabyte, Carrefour | sim (pelos dados padrão da página; menos testadas) | sim |
| Magazine Luiza, Casas Bahia | não: bloqueiam a leitura automática, então você **digita o preço** | abre uma busca no navegador |
| Mercado Livre | não: pede login, então você **digita o preço** | não |
| Qualquer outra loja | muitas vezes, quando a página do produto publica dados padrão (schema.org) | não |

As lojas mudam sem aviso e podem bloquear um cliente a qualquer hora; quando isso acontece o Baixou avisa e recua, em vez de
insistir. Os voos vêm do Google Flights.

## Seus dados e sua privacidade

Tudo fica numa pasta: `~/.local/share/br.com.lucasp.baixou/` (o banco `baixou.sqlite` e uma pasta `logs/` com os últimos 7 dias).
Para fazer backup, feche o app e copie a pasta. Antes de uma atualização mudar o banco, é feita uma cópia ao lado dele
(`baixou.before-vN.sqlite`).

O Baixou só se conecta a: as lojas que você acompanha, o Google Flights se você acompanha um voo, o Telegram se você conectou,
`api.github.com` uma vez por dia para procurar versão nova, e o endpoint de IA se você ligou a comparação opcional (um Ollama
local mantém isso na sua máquina).

## Problemas comuns

- **Sem ícone na bandeja no GNOME:** instale e ative a extensão AppIndicator. O app continua rodando; fechar a janela só a esconde.
- **`error loading libfuse.so.2` ao abrir o AppImage:** instale `fuse2` (Arch) ou `libfuse2` (Debian, Ubuntu).
- **Não abre:** inicie por um terminal (`./Baixou_*.AppImage` ou `baixou`) e, para mais detalhe, `RUST_LOG=debug baixou`. O
  arquivo de log está na pasta `logs/` acima.
- **Uma loja aparece como "bloqueada":** a loja está recusando leituras automáticas. O Baixou recua sozinho; você pode pausar a
  loja, tentar com o navegador ou digitar o preço.
- **Outra coisa:** [abra uma issue](https://github.com/Lusk1nha/baixou/issues/new/choose), em português ou inglês.

## Desinstalar

Desligue "Abrir com o computador" em Configurações e remova o app: `sudo pacman -Rns baixou-bin` (AUR), `sudo apt remove baixou`
(`.deb`), `sudo dnf remove baixou` (`.rpm`), ou apague o AppImage junto com `~/.local/share/applications/baixou.desktop` e
`~/.local/share/icons/hicolor/128x128/apps/baixou.png` (o AppImage os cria na primeira execução). Seus dados ficam até você
apagar `~/.local/share/br.com.lucasp.baixou/`.

## Compilar do código

Você precisa de Rust (veja `rust-toolchain.toml`), Node (veja `.nvmrc`), pnpm e das [bibliotecas do Tauri](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm run doctor   # diagnostica a máquina (`pnpm doctor` é um comando do próprio pnpm)
pnpm dev          # app desktop
pnpm dev:web      # só a interface, no navegador, com dados falsos (sem Rust)
pnpm check        # tudo o que o CI roda
pnpm build        # AppImage, .deb e .rpm em target/release/bundle/
```

## Contribuir

Issues e pull requests são bem-vindos: veja o [CONTRIBUTING.md](CONTRIBUTING.md). O desenho está em [docs/](docs/README.md), as
regras para quem contribui (e para agentes de IA) no [AGENTS.md](AGENTS.md), e como uma versão é publicada e como o pacote do AUR é
mantido em [docs/RELEASING.md](docs/RELEASING.md). Para reportar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md).

## Use com responsabilidade

O Baixou lê páginas públicas de produtos como um navegador faria, para uso pessoal e em ritmo baixo. Ele não é afiliado a nenhuma
loja. Os termos de uso das lojas variam e são responsabilidade sua; não aumente a frequência das checagens nem use para coletar
dados em escala. Os preços mostrados podem estar errados ou velhos: confirme na loja antes de comprar.

## Licença

[MIT](LICENSE) © Lucas Pedro da Hora

O ícone do app e as ilustrações foram gerados com o Gemini e são fornecidos como estão, sem qualquer reivindicação de direitos. As
capturas de tela usam dados de demonstração.
