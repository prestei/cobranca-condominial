# Design system

Tokens em `src/styles/globals.css` (`@theme`). Tipografia: **Open Sans** self-hosted (`src/styles/fonts/open-sans/`, `src/shared/lib/open-sans.ts` + alias `@/lib/fonts/open-sans`; `next/font/local`; sem fetch ao Google Fonts no dev). **Componentes de UI reutilizáveis** em `src/components/ui/` (`@/components/ui/...`). **Casca da aplicação** em `src/components/layout/`. **Telas** em `src/app/(pages)/<rota>/page.tsx`; componentes por módulo em `src/components/<modulo>/`. A rota `/design-system` é o arquivo `src/pages/design-system.tsx`, que só lista componentes de `ui/` e `layout/`.

## Componentes

Importar primitivos de `@/components/ui/...` e layout de `@/components/layout/...`. Não recriar markup ou estilos locais equivalentes.

| Componente | Arquivo | Uso |
| --- | --- | --- |
| `Button` | `ui/button.tsx` | Ações. Variantes: `primary`, `secondary`, `surface` (toolbar: Importar, Exportar, Limpar), `outline`, `ghost`, `critical`. Tamanhos: `sm`, `md`, `lg`. Filtrar em `FilterBar` usa `primary`. |
| `Input`, `Textarea`, `Select` | `ui/input.tsx` | Campos de formulário compactos. Em Sheets de cadastro, `Input`, `Textarea` e `Select` aceitam `icon?: LucideIcon` à esquerda (o `Select` mantém também o `ChevronDown` à direita). **FilterBar** e painéis de filtro **sem** ícone interno. O `Select` abre com o campo Buscar. Prop `invalid` para erro. |
| `PeriodInput` | `ui/period-input.tsx` | Um campo de período: atalhos (hoje, ontem, 7 dias, 30 dias, este mês, todos) e intervalo personalizado no mesmo controle. |
| `Checkbox`, `Radio`, `Switch` | `ui/input.tsx` | Controles de seleção com estilo primário. |
| `CheckboxField`, `RadioField`, `SwitchField` | `ui/input.tsx` | Label ao lado do controle (e descrição opcional). |
| `FormField` | `ui/input.tsx` | Label, obrigatório (`required`) e mensagem de erro. Prop opcional `labelId` para `aria-labelledby` em grupos customizados. |
| `IconChoiceGroup` | `ui/icon-choice-group.tsx` | `layout`: `grid` (grade), `row` (ícones em uma linha), `segmented` (barra Sim/Não). |
| `FiltrosSection` | `ui/filtros-section.tsx` | Título **Filtros** (`text-label-lg`), espaçamento curto e seta para expandir/recolher. Envolve o `FilterBar` em todas as listagens. |
| `FilterBar` | `ui/filter-bar.tsx` | Barra de filtros de listagem: busca, selects, data, período, Limpar e Filtrar. Campos sem ícone interno. |
| `PercentuaisInadimplenciaGlossario` | `debitos/percentuais-inadimplencia-glossario.tsx` | Bloco com as fórmulas **% de inadimplência (valor)** e **(unidades)** (glossário da proposta). |
| `ValorEmitidoCampo` | `debitos/valor-emitido-campo.tsx` | Valor total emitido no mês da data-base (um condomínio filtrado em `/debitos`): denominador do % de inadimplência (valor). |
| `Badge` | `ui/badge.tsx` | Etiquetas. Variantes: `primary`, `secondary`, `neutral` (fundo claro, texto escuro), `success`, `error` (subtle: fundo claro + texto emphasis; `secondary` usa `badge-secondary-*`, alinhado ao navy). |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `ui/tabs.tsx` | Navegação por abas (client component). |
| `CardMetric` | `ui/card-metric.tsx` | Cartão de métrica compacto (`p-md`, ícone `size-9` em caixa `rounded-lg`). Ordem fixa: **valor** (`text-metric` / 22px bold) → **rótulo** (`text-body-md` / 14px) → **detalhe** (`text-body-sm` / 12px, opcional). Variante `resumo` (home administrativa): ícone circular à esquerda, valor, rótulo e tendência alinhados à esquerda. Sem faixa lateral. Sempre `w-full`. Grid típico **4 colunas** no desktop; o resumo da home usa **3**. |
| `CardMetricRow` | `ui/card-metric-row.tsx` | Linha de `CardMetric`: carrossel com snap no mobile (avanço automático a cada 5s e pontos de posição); grid no desktop com colunas de **largura igual** (`desktopCols`, padrão **4**). Respeita `prefers-reduced-motion` (sem autoplay). |
| `PageMetrics` / `PageMetric` | `ui/page-metrics.tsx` | KPIs de listagem: carrossel com snap e pontos no mobile; grid no desktop (usa `CardMetricRow` + `CardMetric`). |
| `KpiMobileCard` | `ui/kpi-mobile-card.tsx` | **Depreciado** — use `PageMetric` dentro de `PageMetrics`. |
| `GraficoBarras`, `GraficoColunas`, `GraficoEmpilhado`, `GraficoRosca`, `GraficoLinha`, `GraficoLinhasMultiplas`, `GraficoMisto`, `Sparkline` | `ui/charts.tsx` | Gráficos de relatório e da home. Crescem ao entrar na tela e de novo quando `chave` muda. Sem dados, recebem o vazio da página. `GraficoMisto` combina barras (eixo esquerdo) e linha com pontos (eixo direito). `GraficoLinhasMultiplas` e `Sparkline` alimentam o painel de inadimplência por situação. |
| `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`, `TableEmpty`, … | `ui/table.tsx` | Listagens tabulares com scroll horizontal no container. |
| `TableMobileCompactCard` | `ui/table-mobile-compact-card.tsx` | Card compacto mobile (cabeçalho, destaque, grade 2×2, rodapé). |
| `Pagination` | `ui/pagination.tsx` | Paginação de listagem. Padrão: 20 registros por página. |
| `EmptyState` | `ui/empty-state.tsx` | Sem dados: título, descrição, ícone e ação opcionais. |
| `Skeleton`, `SkeletonListPage`, `SkeletonTable`, `SkeletonMetrics`, `SkeletonDashboard`, `SkeletonSidebarNav`, `SkeletonAppHeader`, … | `ui/skeleton.tsx` | Loading padrão: blocos com pulse (`motion-safe:animate-pulse`). Não usar spinner/`Loader2` nem texto “Carregando…” em tela cheia. Shell usa `SkeletonAppShellBrand` + `SkeletonSidebarNav` + `SkeletonAppHeader` (`headerCarregando`) durante a sessão. |
| `Icon` | `ui/icon.tsx` | Ícones Lucide com tamanhos `sm`, `md`, `lg` e traço padronizado. |
| `Alert` | `ui/alert.tsx` | Feedback inline. Variantes: `info`, `success`, `warning`, `error` (ícone Lucide por variante). Ação opcional à direita (`action`). |
| `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, … | `ui/dialog.tsx` | Modal controlado (`open`, `onOpenChange`). Painel centralizado com backdrop, sem `<dialog>` nativo. |
| `ConfirmDialog` | `ui/confirm-dialog.tsx` | Confirmação com título, descrição, cancelar e confirmar. Usa `Dialog`. |
| `Sheet`, `SheetContent`, `SheetHeader`, `SheetTitle`, `SheetBody`, `SheetFooter`, `SheetClose`, … | `ui/sheet.tsx` | Painel lateral para cadastro (`open`, `onOpenChange`). Ancorado à direita, largura máx. padrão `max-w-sheet` (`calc(32rem + 150px)` em `@theme`); `SheetContent size="wide"` → 52rem; `size="xl"` → `min(96vw, 80rem)`; `size="conferencia"` → 80vw (wizard de importação). Transição suave de `max-width` ao mudar `size`. Use `SheetForm`, `SheetHeaderLead`, `SheetHeaderIcon`, `SheetPanel`, `SheetToggleRow`, `SheetHelpText` e `SheetFooterForm` como padrão de formulário. |
| `MatrizPermissoesCargo` | `cargos/matriz-permissoes-cargo.tsx` | Permissões do cargo no sheet `/cargos`: contador e barra de progresso, **Restaurar padrão** / **Desmarcar tudo**, cartão por área e checkboxes (Consultar, Cadastrar, Alterar, Excluir, Exportar dados). |
| `FormSteps` | `ui/form-steps.tsx` | Indicador das etapas de um formulário grande dentro do `Sheet`. |
| `ToastProvider`, `useToast` | `ui/toast.tsx` | Notificações temporárias; envolver a app com `ToastProvider` (ver `app/providers.tsx`). O viewport usa a Popover API (top layer) para permanecer acima de `Sheet` e `Dialog` nativos (`showModal`). |
| `AppShell`, `AppShellSidebar`, `AppShellNavLink`, … | `layout/app-shell.tsx` | Modelo clássico: sidebar navy, item ativo em pílula clara, marca compacta, top bar com conta à esquerda e atalhos circulares à direita, drawer mobile (961px). |
| `WorkspaceShell` | `layout/workspace-shell.tsx` | Casca das telas internas: `AppShell` com cobrança, carteira, análise e operação. Relatórios fica em Análise. |
| `PageHeader`, `PageContent` | `layout/page-header.tsx` | Título com ícone Lucide opcional (`icon`) em caixa `size-9` arredondada (`bg-primary-fixed/40 text-primary-container`), descrição opcional (`text-body-sm`, bloco até `max-w-2xl`) e ações. Layout em flex: texto não encolhe com títulos curtos; ações à direita no desktop. |
| `AtalhosContatoAtendente` | `atendimentos/atalhos-contato-atendente.tsx` | Só visão **Atendente** na fila: titular + botões **WhatsApp** (secondary/brass) e **E-mail** (outline brass); `compacto` na tabela desktop. Abre `wa.me`/`mailto` e dispara o sheet de palitagem — sem envio pelo servidor. |

## Gráficos

Use os componentes de `ui/charts.tsx` dentro de um cartão da página (`rounded-xl border border-border-subtle bg-surface-card p-lg shadow-card`). Passe `chave` com o recorte dos dados: o desenho cresce de novo quando o filtro muda. `TomGrafico`: `navy`, `brass`, `settled`, `pending`, `critical`, `mist`.

## Scroll

Barras de rolagem finas e discretas em todo o sistema (`globals.css`, camada `base`): trilho transparente, thumb em `outline-variant` com baixa opacidade (5px no WebKit, `scrollbar-width: thin` no Firefox). Áreas com `overflow-y-auto`, `overflow-auto` ou `overflow-x-auto` usam `scroll-behavior: smooth`; respeita `prefers-reduced-motion`. Carrosséis que escondem a barra (ex.: `CardMetricRow`) mantêm `[scrollbar-width:none]`.

## Botões

- Texto em sentença (só a primeira letra maiúscula), peso semibold.
- Primário: gradiente navy; hover dourado.
- Secundário: gradiente dourado; hover navy.
- Desabilitado: opacidade reduzida e escala de cinza.

Ícones opcionais como filhos (ex.: `Icon` ou `lucide-react` com os mesmos tamanhos de `icon.tsx`), alinhados com `gap-sm`.

## Inputs

- Altura `h-input` (`--spacing-input`, menor que botões).
- Repouso: borda `border-strong`.
- Foco: borda `brass` e anel suave.
- Erro: borda e label `status-critical`; a mensagem fica a `spacing-xs` abaixo do campo, via `FormField` com `error`.

### Ícone no campo

- **Formulários de Sheet (cadastro/edição):** `Input`, `Textarea` e `Select` aceitam `icon?: LucideIcon`, exibido à esquerda do valor (como em `src/app/(pages)/usuarios/page.tsx`). Escolha ícones coerentes com o campo (`Building2`, `Hash`, `Mail`, `Phone`, `Lock`, `MapPin`, `UserRound`, `Briefcase`, `Flag`, `Power`, `Star`, `Reply`, `Calendar`, `FileText`, `DoorOpen`, `Link2`, `LayoutGrid`, etc.). No `Select`, o `ChevronDown` à direita permanece.
- **FilterBar e painéis de filtro:** busca e selects **sem** `icon` — só rótulo acima do campo.
- **Dicas sob o campo:** use `SheetHelpText` (ícone Info + texto), não `<p className="text-body-sm…">` solto.

### Texto e lista

`Input`, `Textarea` e `Select` usam `FormField` com label acima do campo. O `Select` mostra a opção escolhida e um `ChevronDown` a `spacing-md` da borda direita, com o mesmo padding do `Input`. Ao abrir, o primeiro item é o campo **Buscar**: o texto digitado filtra a lista. Campos curtos e relacionados ficam na mesma linha (`grid grid-cols-2 gap-md`); nome, descrição e observação continuam em largura total.

`PeriodInput` ocupa o lugar de um único campo. O valor fechado mostra o atalho ou o intervalo. Ao abrir, a lista traz Hoje, Ontem, Últimos 7 dias, Últimos 30 dias, Este mês, Mês anterior e Todos; em seguida, De e Até formam o período personalizado. Com `appearance="chip"`, o mesmo painel abre a partir de um chip compacto (fila de Atendimentos).

```tsx
<FormField label="Período" htmlFor="periodo">
  <PeriodInput
    id="periodo"
    value={periodo}
    onChange={setPeriodo}
  />
</FormField>
```

No `FilterBar`, o mesmo controle entra como campo `type: "period"`.

### Checkbox, radio e switch

Checkbox, radio e switch usam apenas classes Tailwind em `input.tsx`. Marcado/ativo: fundo `primary-container`; checkbox exibe check branco.

Use `CheckboxField`, `RadioField` ou `SwitchField` para label clicável ao lado. Radio: agrupar com `<fieldset>` e o mesmo `name`.

```tsx
<CheckboxField label="Aceito os termos" htmlFor="terms">
  <Checkbox id="terms" />
</CheckboxField>

<fieldset>
  <legend className="text-label-lg text-primary-container">Situação</legend>
  <RadioField label="Ativo" htmlFor="situation-active">
    <Radio id="situation-active" name="situation" value="ativo" />
  </RadioField>
</fieldset>

<SwitchField label="Notificações" htmlFor="notify">
  <Switch id="notify" />
</SwitchField>
```

## Filtros

`FilterBar` compõe `Input`, `Select`, `PeriodInput` e `Button` sobre fundo `surface-subtle`, com borda `border-subtle`. O título **Filtros** fica fora do `FilterBar`, sempre via `FiltrosSection` (`filtros-section.tsx`): título `text-label-lg`, sem espaçamento vertical até a barra (`gap-0`) e seta à direita para expandir/recolher. Por padrão o painel inicia **fechado no mobile** (&lt;768px) e **expandido no desktop**. Em relatórios, `RelatorioFiltros` reutiliza o mesmo componente. Busca, selects, datas, números e período usam rótulo acima do campo (`FormField`). Em todas as telas o padrão é o mesmo: grade com **no máximo 4 colunas** de **largura igual** (1 no mobile estreito, 2 a partir de ~480px, 4 a partir de 768px; `desktopCols` 2 ou 3 só em container estreito com menos campos); a busca ocupa uma coluna como os demais campos. **Limpar** e **Filtrar** ficam sempre na linha de baixo (`col-span-full`), alinhados à direita, com Filtrar por último. **Limpar** usa `Button` variante **`surface`**, `size="sm"`; **Filtrar** usa **`primary`**, `size="sm"`. A variante `toolbar` permanece disponível para usos compactos pontuais; a fila de Atendimentos usa o padrão `FiltrosSection` + `FilterBar` default.

```tsx
<FiltrosSection>
  <FilterBar
    searchValue={search}
    onSearchChange={setSearch}
    searchPlaceholder="Buscar condomínio..."
    onApply={handleApply}
    onClear={handleClear}
    fields={[
      {
        id: "situation",
        label: "Situação",
        value: situation,
        onChange: setSituation,
        options: [
          { value: "todos", label: "Todos" },
          { value: "ativo", label: "Ativo" },
        ],
      },
    ]}
  />
</FiltrosSection>
```

## Abas

```tsx
<Tabs defaultValue="a">
  <TabsList>
    <TabsTrigger value="a">Aba A</TabsTrigger>
    <TabsTrigger value="b">Aba B</TabsTrigger>
  </TabsList>
  <TabsContent value="a">Conteúdo A</TabsContent>
  <TabsContent value="b">Conteúdo B</TabsContent>
</Tabs>
```

Modo controlado: `value` + `onValueChange`.

## Badges

Pill com `text-body-sm` e variantes de status/marca. Use `neutral` para etiquetas informativas em listagens (bom contraste). Conteúdo curto (uma ou duas palavras), **sem quebra de linha** (`whitespace-nowrap`).

## Tabela

Acima da tabela, alinhado à direita, o controle **Exportar** abre o menu de formato (CSV, XLS e PDF). A listagem deve passar `onExport` para gerar o arquivo; sem handler o botão não aparece. No celular, o mesmo controle fica acima dos cards.

Cabeçalho compacto (`py-sm`, `text-label-md`), fundo `surface-subtle`. **Alinhamento:** `TableHead` e `TableCell` usam `align="left"` por padrão (texto, datas, badges e status). Valores numéricos e monetários usam `align="right"` com `tabular-nums`. Só a coluna de seleção e a de ações (`TableHead actions` / `TableActionsCell`) permanecem centralizadas.

Colunas de dados: `TableHead` com `sortable`, `sortDirection` (`asc` | `desc` | `none`) e `onSort`. Coluna de menu: `TableHead actions` + `TableActionsCell` (ícone de três pontos). O clique abre um menu com `actions` (`label`, `onSelect`, `icon` opcional, `destructive` opcional). No card mobile, o mesmo menu fica em `TableActionsButton`. Linhas com borda inferior bem suave (`border-border-subtle/30`). A tabela usa largura automática (`min-w-max`) dentro de um contêiner com `overflow-x-auto`: colunas não são comprimidas com texto quebrado letra a letra; em telas estreitas aparece rolagem horizontal.

```tsx
<Table aria-label="Condomínios">
  <TableHeader>
    <TableRow className="border-border-subtle/50 hover:bg-transparent">
      <TableHead sortable sortDirection={sortDir} onSort={toggleName}>Nome</TableHead>
      <TableHead align="right" sortable sortDirection={sortDirUnits} onSort={toggleUnits}>
        Unidades
      </TableHead>
      <TableHead actions />
    </TableRow>
  </TableHeader>
  <TableBody>
    {rows.map((row) => (
      <TableRow key={row.id}>
        <TableCell>{row.name}</TableCell>
        <TableCell align="right" className="tabular-nums">{row.units}</TableCell>
        <TableActionsCell
          label={`Ações de ${row.name}`}
          actions={[
            { label: "Editar", icon: Pencil, onSelect: () => openEdit(row) },
            { label: "Excluir", icon: Trash2, destructive: true, onSelect: () => askDelete(row) },
          ]}
        />
      </TableRow>
    ))}
  </TableBody>
</Table>
```

Lista vazia: uma linha com `TableEmpty` e `colSpan` igual ao número de colunas (incluindo ações).

### Smartphone (&lt; 768px)

Use `ResponsiveTable` com a tabela desktop e a variante mobile em cards. Breakpoint: `min-[768px]`.

```tsx
<ResponsiveTable
  desktop={<Table>...</Table>}
  mobile={
    <TableMobileList aria-label="Lista">
      <TableMobileToolbar>{/* selecionar todos */}</TableMobileToolbar>
      <TableMobileCompactCard
        leadIcon={Building2}
        title="0502"
        position={{ index: 1, total: 10 }}
        trailing={<TableActionsButton label="Ações" actions={[...]} />}
        spotlight={{ icon: User, label: "Responsável", children: "Nome do responsável" }}
        metrics={[
          { icon: CalendarDays, label: "Atraso", children: "115 dias" },
          { icon: Layers, label: "Situação", children: <Badge>Inadimplente</Badge> },
        ]}
        footer={[
          { icon: UserRound, label: "Negociador", children: "—" },
          { label: "Cadastro", statusDot: "success", children: <Badge>Ativa</Badge> },
        ]}
      />
    </TableMobileList>
  }
/>
```

**`TableMobileCompactCard`** (`ui/table-mobile-compact-card.tsx`): padrão compacto — cabeçalho (ícone, título, «n de total», ações), destaque opcional (`spotlight`), grade **2×2** (`metrics`, até 4 itens), rodapé em duas colunas (`footer`). Blocos de baixo nível (`TableMobileSpotlight`, `TableMobileMetricGrid`, …) continuam em `table.tsx` para casos customizados.

Estado vazio mobile: `TableMobileEmpty` com `EmptyState`. Prop `viewport="mobile"` em `ResponsiveTable` força cards no preview do design site.

`TableMobileField` / `TableMobileFields`: legado para layouts fora do padrão compacto; prefira `TableMobileCompactCard`.

## Paginação

Toda listagem usa `Pagination` depois da tabela, com **20** registros por página. Não passar outro `pageSize`.

```tsx
<Pagination page={page} total={total} onPageChange={setPage} />
```

O texto mostra o intervalo visível (`1–20 de 35`). As setas, sem rótulo, ficam desabilitadas nas pontas. A página atual é o único item preenchido. Com lista vazia, a paginação não aparece. No mobile, intervalo e controles alinhados à direita; a partir de 768px, intervalo à esquerda e controles à direita.

## Estado vazio

```tsx
<TableEmpty colSpan={3}>
  <EmptyState
    title="Nenhum registro"
    description="Texto de apoio."
    icon={<Inbox className="size-6" />}
    action={<Button size="sm">Nova ação</Button>}
  />
</TableEmpty>
```

`EmptyState` também pode ficar fora da tabela (painel, página inteira).

## Loading (skeleton)

**Padrão obrigatório:** enquanto a tela ou o painel busca dados, use os componentes de `@/components/ui/skeleton`.

**Proibido** como loading de conteúdo: spinner/`Loader2`/`animate-spin`, texto “Carregando…”, ou `EmptyState` com ícone circular. Em campos compactos (ex.: busca), use um bloco `Skeleton` pequeno no lugar do spinner.

| Composição | Uso |
| --- | --- |
| `Skeleton` | Bloco base (largura/altura via `className`). |
| `SkeletonListPage` | Listagem: filtros + métricas + tabela. |
| `SkeletonTable` | Só a tabela / cards mobile. |
| `SkeletonMetrics` | Linha de `CardMetric` — carrossel no mobile (como `PageMetrics`) e grid no desktop. |
| `SkeletonDashboard` | Home administrativa (cabeçalho, roscas, equipe); `layout="compact"` para grade genérica. |
| `SkeletonCardList` | Lista em cards (notificações). |
| `SkeletonPropostaNegociacaoDetalhe` | Tela exclusiva ou corpo incorporado da proposta (alerta, fichas, resumo, parcelas, etapas, histórico). |
| `SkeletonForm` | Corpo de Sheet / formulário. |
| `SkeletonTimeline` | Histórico / linha do tempo (cartões no fundo `surface-subtle`, como os eventos). |
| `SkeletonProfileCard` | Minha conta. |
| `SkeletonLogin` | Login / Suspense. |
| `SkeletonCalendar` | Agenda em calendário. |
| `SkeletonInlineList` | Dropdown compacto (header). |
| `SkeletonAppShellBrand`, `SkeletonSidebarNav` | Marca e menu do `WorkspaceShell` enquanto a sessão/permissões carregam (blocos no tom navy da sidebar). |
| `SkeletonAppHeader` | Header do `AppShell` (avatar, nome, ações) enquanto a sessão carrega — via `headerCarregando`. |

```tsx
{carregando ? (
  <SkeletonListPage metrics={4} rows={8} cols={5} label="Carregando condomínios" />
) : (
  /* conteúdo */
)}
```

O wrapper `SkeletonStatus` (já usado nas composições) expõe `role="status"` e texto acessível via `label`. Respeita `prefers-reduced-motion` (`motion-safe:animate-pulse`).

## Confirmação

`ConfirmDialog` abre um modal com cancelar e confirmar. O pai controla `open` e decide o que fazer em `onConfirm` (fechar, toast, exclusão). Com `confirmVariant="critical"`, a confirmação fica à esquerda em `status-critical` e o cancelar à direita.

```tsx
const [open, setOpen] = useState(false);

<ConfirmDialog
  open={open}
  onOpenChange={setOpen}
  title="Remover condomínio?"
  description="Esta ação remove o condomínio da carteira."
  onConfirm={() => setOpen(false)}
/>
```

Rótulos padrão: `Cancelar` e `Confirmar`. Troque com `cancelLabel` e `confirmLabel`.

## Dialog

Controlado por `open` e `onOpenChange`. Fecha com Escape ou clique no backdrop.

```tsx
const [open, setOpen] = useState(false);

<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent aria-labelledby="title-id" aria-describedby="desc-id">
    <DialogHeader>
      <DialogTitle id="title-id">Título</DialogTitle>
      <DialogDescription id="desc-id">Texto de apoio.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
      <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
      <Button onClick={handleConfirm}>Confirmar</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

## Sheet (cadastro lateral)

Painel fixo à direita, altura total da viewport, backdrop escuro e fechamento com Escape ou clique no backdrop. **Padrão de formulário:** `SheetForm` envolvendo cabeçalho com ícone (`SheetHeaderLead` + `SheetHeaderIcon`), corpo rolável com `FormField`, blocos em `SheetPanel`, switches em `SheetToggleRow`, textos de apoio em `SheetHelpText` e rodapé com `SheetFooterForm` (Fechar + Salvar). No mobile, `SheetHeader` / `SheetBody` / `SheetFooter` usam `px-md`; a partir de 768px, `px-lg`. `SheetPanel` usa `px-sm` / `py-sm` no mobile. `SheetDescription` fica em **no máximo uma linha** (`truncate`); texto longo recebe reticências e `title` nativo para ler o completo no hover.

```tsx
const [open, setOpen] = useState(false);

<Sheet open={open} onOpenChange={setOpen}>
  <SheetContent aria-labelledby="sheet-title" aria-describedby="sheet-desc">
    <SheetForm onSubmit={handleSave}>
      <SheetHeader>
        <SheetHeaderLead>
          <SheetHeaderIcon>{/* ícone da entidade */}</SheetHeaderIcon>
          <SheetHeaderText>
            <SheetTitle id="sheet-title">Título do cadastro</SheetTitle>
            <SheetDescription id="sheet-desc">Texto de apoio.</SheetDescription>
          </SheetHeaderText>
        </SheetHeaderLead>
        <SheetClose />
      </SheetHeader>
      <SheetBody>
        <SheetPanel variant="tint">{/* contexto, ex.: unidade */}</SheetPanel>
        <SheetPanel>
          <SheetToggleRow label="Ativar" htmlFor="active-id" description="Opcional.">
            <Switch id="active-id" />
          </SheetToggleRow>
        </SheetPanel>
        <FormField label="Nome" htmlFor="name" required>
          <Input id="name" name="name" required />
        </FormField>
        <SheetHelpText>Informação complementar ao campo.</SheetHelpText>
      </SheetBody>
      <SheetFooterForm onClose={() => setOpen(false)} />
    </SheetForm>
  </SheetContent>
</Sheet>
```

Rodapé customizado: use `SheetFooter` com `Button` manualmente em vez de `SheetFooterForm`. `SheetFooter` mantém os botões em **uma linha** no mobile (`flex-nowrap`).

Formulário grande (mais de 6 campos, ou mais de um bloco) divide o mesmo sheet em etapas. `FormSteps` fica no topo do `SheetBody` e só a etapa atual é renderizada. A etapa atual usa círculo `primary-container` com halo `primary-fixed` e rótulo semibold. A concluída mostra o check. A próxima fica com círculo vazado em `border-strong`. A primeira etapa usa Fechar e Continuar; as seguintes, Voltar (`onBack`) e Continuar; a última, Voltar e Salvar.

```tsx
const steps = ["Dados", "Endereço"] as const;
const [step, setStep] = useState(0);

<SheetBody>
  <FormSteps steps={steps} current={step} />
  {step === 0 ? /* campos da etapa */ : null}
  {step === 1 ? /* campos da etapa */ : null}
</SheetBody>
<SheetFooterForm
  onClose={() => setOpen(false)}
  onBack={step > 0 ? () => setStep((current) => current - 1) : undefined}
  saveLabel={step < steps.length - 1 ? "Continuar" : "Salvar"}
/>
```

Referência em `/design-system` → **Dialog, sheet e toast**.

## Toast

Incluir `Providers` (ou `ToastProvider`) no layout. Disparar de qualquer client component. O viewport é um `popover` manual: fica na top layer e permanece visível sobre sheet/dialog abertos (z-index no `document` não atravessa `<dialog>.showModal()`).

```tsx
const { toast } = useToast();

toast({
  variant: "success",
  title: "Salvo com sucesso",
  description: "Opcional.",
});
```

## Layout da aplicação

Modelo da aplicação: `app-layout` → sidebar → `app-main` (header global + conteúdo).

```text
app-layout
├── sidebar (264px, marca, menu, ajuda/config)
└── app-main
    ├── header (busca, notificações, conta)
    └── main
        ├── PageHeader (título e ações)
        └── PageContent (FilterBar, métricas, tabela responsiva, etc.)
```

Compor telas internas com `AppShell` + `PageHeader` + `PageContent`. Passe `user` e `notificationCount` ao `AppShell` para o header. No smartphone (&lt; 961px), a sidebar abre em drawer.

```tsx
<AppShell
  sidebar={
    <AppShellSidebar>
      <AppShellBrand title="Cobrança" subtitle="Carteira ativa" />
      <AppShellNav>
        <AppShellNavSection title="Carteira">
          <AppShellNavLink href="/condominios" icon={Building} active>
            Condomínios
          </AppShellNavLink>
        </AppShellNavSection>
      </AppShellNav>
      <AppShellSidebarFooter>{/* usuário */}</AppShellSidebarFooter>
    </AppShellSidebar>
  }
  user={{ name: "Bruna Souza", initials: "BS", menuSubtitle: "Cobrança · Carteira ativa" }}
  notificationCount={2}
>
  <AppShellMain>
    <PageContent>
      <PageHeader
        icon={Building2}
        title="Condomínios"
        description="Texto de apoio."
        actions={<Button>Novo</Button>}
      />
      {/* conteúdo */}
    </PageContent>
  </AppShellMain>
</AppShell>
```

Breakpoint do drawer mobile: **961px**. Catálogo de componentes em `/design-system`.

## Novos componentes

Só criar componente global após alinhamento com o time. Ao adicionar: implementar em `src/components/ui/`, documentar neste arquivo e incluir o exemplo em `src/pages/design-system.tsx`.
