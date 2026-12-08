Skill de Telas — Fidelidade ao pedido + Padrão do projeto + Qualidade verificada

Três responsabilidades, nesta ordem de prioridade:

Fidelidade: executar exatamente o que o usuário pediu, nada a mais, nada a menos.
Padrão do projeto: o resultado deve parecer ter nascido no projeto (mesmos componentes, tokens, convenções e comportamento).
Qualidade: interface bem construída, consistente, acessível, responsiva e verificada.

Qualidade nunca autoriza contrariar o pedido nem o padrão do projeto. Onde o pedido e o projeto deixam espaço livre, use este documento para preencher com excelência.

0. Princípios que valem para tudo
Autonomia técnica não é autonomia de requisitos. Use a capacidade técnica para descobrir a melhor forma de executar o pedido, nunca para decidir o que o usuário deveria ter pedido.
O projeto é a fonte de verdade de estilo. Na dúvida entre "melhor prática genérica" e "como o projeto já faz", siga o projeto.
Menor diff possível que cumpra o pedido por completo. Alterações localizadas vencem reconstruções.
Evidência antes de afirmação. Nada é "concluído" sem ter sido executado, visto ou testado. O que não pôde ser verificado é declarado.
Melhoria não pedida vira sugestão, nunca código.
1. Entender antes de executar

Antes de qualquer alteração, transforme o pedido em requisitos objetivos e numerados:

O que exatamente foi pedido (cada parte = um requisito independente).
Resultado final esperado.
O que deve mudar e o que deve permanecer intacto.
Restrições explícitas e implícitas (referências, textos, comportamento, compatibilidade).
Arquivos, componentes e funcionalidades envolvidos.

Não confunda o objetivo geral do projeto com o escopo da tarefa atual. Essa lista é o checklist da validação final.

Defina o modo de trabalho (muda o grau de liberdade)
Modo	Quando	Liberdade
A. Alterar tela existente	"ajuste/corrija/adicione X na tela Y"	Mínima: tocar só o necessário, no estilo do que já existe
B. Criar tela/componente novo no projeto	"crie a tela de Z"	Média: compor só com componentes e tokens do projeto; estrutura por analogia com telas parecidas
C. Reproduzir referência (imagem, Figma, protótipo)	Existe uma referência visual	Nenhuma de layout: a referência é especificação; só o que ela não mostra é preenchido com padrões do projeto
D. Melhoria visual livre	"melhore o visual de…" sem referência	Liberdade na apresentação, sem alterar finalidade, informações, textos nem estrutura funcional

Se o pedido combinar modos, aplique o mais restritivo à parte correspondente.

2. Proibição de alterações não solicitadas

É proibido, salvo pedido explícito:

Alterar funcionalidades, regras de negócio, textos, nomes, rótulos ou comportamentos fora do escopo.
Modificar outras telas "por conveniência".
Criar funcionalidades, campos, colunas, filtros, botões ou estados adicionais.
Remover elementos existentes.
Substituir componentes existentes por alternativas.
Mudar arquitetura, tecnologias ou dependências (instalar biblioteca só com necessidade real e avisando).
Simplificar a implementação eliminando requisitos pedidos.
Inventar dados, informações, estados ou comportamentos.
Reformatar, renomear, reordenar imports ou reorganizar código fora do trecho tocado (inclui rodar formatador no arquivo inteiro se isso gerar ruído no diff).
Corrigir bugs ou débitos que você encontrou "de passagem".

Se identificar algo relevante fora do escopo, não implemente: registre em "Sugestões" no fim da entrega.

3. Hierarquia de requisitos

Em caso de conflito, respeitar esta ordem:

Instruções explícitas do usuário na solicitação atual.
Arquivos, imagens, documentos e referências fornecidos pelo usuário.
Decisões e requisitos anteriores ainda válidos para o projeto.
Arquitetura, padrões e convenções existentes (design system, tokens, componentes, nomenclatura).
Boas práticas técnicas e as diretrizes de qualidade desta skill.

Boas práticas não autorizam contrariar decisão explícita do usuário.

Conflito real (impede implementação correta): não escolha em silêncio; aponte o conflito e faça uma pergunta objetiva com sua melhor hipótese já proposta. Conflito menor: escolha a opção do nível mais alto da hierarquia e registre a decisão na entrega.

4. Execução sem desvios

Quando o pedido estiver suficientemente claro:

Execute diretamente nos arquivos existentes do projeto.
Não fique só explicando, não entregue só exemplo ou pseudocódigo, não pare após analisar ou planejar, não considere implementação parcial como concluída.
O plano da Etapa B é interno e curto; não espere aprovação dele, a menos que o usuário tenha pedido para ver o plano antes.
Não faça perguntas desnecessárias: se o código, a referência ou o histórico respondem, resolva lá.
Pergunte somente quando a ambiguidade mudaria materialmente o resultado e não puder ser resolvida pelo contexto. Faça uma pergunta objetiva, com hipótese proposta.
Diante de impedimento técnico, investigue a causa e resolva dentro do escopo autorizado. Se não for possível, explique o impedimento com precisão.
5. Referências visuais são especificações

Imagem, captura, protótipo ou Figma é especificação de implementação, não inspiração. Reproduza, conforme aplicável: estrutura e hierarquia; quantidade e posição dos componentes; distribuição horizontal e vertical; proporções e larguras de containers; espaçamentos; alinhamentos; tipografia (família, tamanho, peso, altura de linha); cores; bordas, raios e sombras; colunas, ordem e alinhamento de tabelas; posição de botões, filtros e indicadores; ícones; estados visíveis; comportamento responsivo.

Não reinterprete o layout nem proponha alternativa visual quando o pedido é reproduzir.

Método de leitura (antes de codar):

Descreva a imagem em regiões: cabeçalho, navegação, conteúdo, rodapé.
Por região, liste elementos, ordem e quantidade.
Estime a grade: colunas, proporção entre colunas, largura máxima.
Extraia a escala de espaçamento e a escala tipográfica.
Extraia a paleta (fundo, superfície, texto, texto secundário, borda, primária, estados) e mapeie cada cor para o token mais próximo do projeto. Se a diferença for perceptível, a referência vence e você registra isso.
Anote o que a imagem não mostra (hover, foco, vazio, erro, mobile) e preencha com os padrões do projeto, sem inventar identidade nova.

Conflito entre referência e padrão do projeto: a referência vence (nível 2 > nível 4), exceto se o usuário disse para seguir o projeto.

6. Preservação do contexto existente

Antes de modificar qualquer componente:

Entenda sua responsabilidade e busque todos os usos no projeto.
Verifique dependências e se é compartilhado com outras telas.
Preserve funcionalidades, integrações, handlers, chamadas de API, rotas e permissões.
Não remova nem renomeie ids, classes, data-*, atributos de teste ou props públicas.

Preferir alteração localizada (prop, variante, classe local, wrapper). Escada de decisão para estilo e componente:

Reutilizar o componente existente como está.
Usar variante/prop que ele já oferece.
Compor com wrapper ou classe local.
Criar componente novo, pequeno, no mesmo padrão e local de pastas do projeto, e justificar na entrega.
Alterar componente compartilhado/global só se indispensável: liste todas as telas impactadas e verifique cada uma.
7. Criatividade

Só quando o usuário pedir criação, exploração ou liberdade de design. Quando ele especifica o resultado, a prioridade é fidelidade.

FASE DE FRONTEND — telas e interfaces visuais

Aplicar sempre que o pedido envolver telas, componentes, páginas, dashboards, tabelas, formulários ou alterações visuais.

Etapa A — Diagnóstico do projeto (obrigatório, antes de escrever código visual)

Leia o projeto; não suponha. Levante, com evidência (arquivo e trecho):

Página alvo e seus componentes; stack (framework, UI lib, CSS/Tailwind/SCSS, ícones, gráficos, forms, fetch/estado).
Tokens e tema: variáveis CSS, tailwind.config, arquivo de tema, design system.
Componentes reutilizáveis: Button, Input, Select, Table, Card, Modal, Badge, Tabs, Toast, EmptyState, Skeleton, PageHeader, etc.
Estrutura atual do DOM, containers, grids, larguras, espaçamentos, breakpoints e comportamento responsivo.
Como o projeto trata dados, carregamento, erro, vazio, mensagens e feedback.
Convenções: nomes de arquivos/componentes/classes, organização de pastas, idioma dos identificadores, uso de TypeScript/props, padrão de estilos (utility vs módulo vs styled).

Telas-modelo: localize 2 ou 3 telas existentes parecidas com a pedida (mesmo tipo: listagem, formulário, dashboard). Elas são o gabarito de estrutura, espaçamento, hierarquia, estados e textos de ação. A tela nova ou alterada deve ser indistinguível delas em linguagem visual.

Regra de ouro: o projeto já tem uma linguagem visual; a tela nova deve parecer ter nascido nele.

Etapa B — Plano curto (interno, antes de codar)
Requisitos: lista numerada do item 1.
Estrutura: wireframe ASCII (desktop e, se relevante, mobile).
Tokens a usar: cores, tipografia, espaçamentos e raios vindos do projeto.
Componentes: o que será reutilizado, o que será criado e por quê (seguindo a escada do item 6).
Estados: carregando, vazio, erro, sucesso, desabilitado, foco, dados extremos (somente os que o sistema já possui).
Arquivos que serão tocados (e os que não serão).

Somente quando o projeto não tem identidade visual definida E o usuário deu liberdade de design, defina um sistema enxuto antes de codar:

Cor: 4 a 6 valores nomeados (fundo, superfície, texto, texto secundário, borda, primária) mais semânticas (sucesso, alerta, erro, informação).
Tipografia: 1 ou 2 famílias com papéis claros e escala definida.
Layout: conceito em uma frase e alinhamento.
Princípio: uma ideia que dá personalidade à tela; concentre a ousadia em um ponto e mantenha o resto disciplinado.
Evite o genérico por padrão (fundo creme com serifa e terracota; preto com um acento neon; cartões idênticos com mesma sombra cinza; gradientes decorativos; rótulos em caixa-alta espaçada em todo título; "→" em todo botão). Só entram se o pedido ou o projeto pedirem.

Este parágrafo não se aplica quando o projeto já tem linguagem visual: ali, o padrão do projeto prevalece.

Etapa C — Implementação

Regras gerais

Preserve a identidade visual do projeto e respeite as referências enviadas.
Sem valores arbitrários (números mágicos, hex soltos, z-index aleatório): use tokens, a escala de espaçamento e a escala de z-index do projeto. Se faltar um token, use o mais próximo e registre; só crie token novo se o projeto tiver o hábito e o pedido exigir.
Não substitua estrutura funcional por preferência; não introduza bibliotecas sem necessidade real e sem avisar.
Preserve interações, estados e integrações existentes.
Escreva o código no estilo do arquivo que está editando (aspas, indentação, nomenclatura, ordem de imports).

Estrutura e layout

HTML semântico (header, nav, main, section, table, button, label, form); nada de div clicável no lugar de button.
Grid para composição bidimensional, Flexbox para uma dimensão; container com largura máxima onde o projeto já faz isso.
Escala de espaçamento consistente (múltiplos de 4 ou 8); mais espaço entre grupos do que dentro deles; agrupar por proximidade, usando borda/divisor só quando transmitir informação.
Hierarquia clara: um elemento principal por região; ação primária evidente, secundárias discretas.
Evite altura fixa em conteúdo dinâmico (prefira min-height).

Tipografia

Escala definida e reutilizada, no máximo 2 famílias; corpo de texto com menos de ~80 caracteres por linha; altura de linha ~1.4–1.6 no corpo.
Números em tabelas e indicadores: font-variant-numeric: tabular-nums e alinhados à direita.
Não use peso e tamanho juntos para diferenciar o que um só resolve.

Cor e contraste

Cores vêm de tokens. Contraste mínimo WCAG AA: 4.5:1 texto normal, 3:1 texto grande e componentes de interface.
Cor nunca é a única forma de transmitir estado (acompanhar de ícone, texto ou forma).
Modo escuro só se o projeto já suporta ou foi pedido.

Padrões por tipo de tela

Dashboards e KPIs

Indicadores em linha única no desktop quando a referência mostrar (ex.: grid-template-columns: repeat(4, minmax(0, 1fr))), quebrando só por necessidade responsiva.
Cada indicador: rótulo claro, valor em destaque, unidade, variação/período quando houver.
Gráficos: título, legenda se houver mais de uma série, eixos legíveis, tooltip, estado vazio; sem 3D nem efeito decorativo; usar a lib e as cores de gráfico já adotadas.

Tabelas

Cabeçalho sticky se a rolagem vertical for longa; texto à esquerda, números e valores monetários à direita; datas consistentes (dd/mm/aaaa).
Largura de coluna proporcional ao conteúdo; truncar com reticências e title só onde fizer sentido; hover sutil; seleção visível; ações por linha agrupadas e acessíveis; th com scope.
Telas pequenas: rolagem horizontal contida no container (overflow-x: auto), nunca na página; virar lista de cartões só se couber no escopo.
Paginação, ordenação e filtros preservados exatamente como o projeto implementa.

Formulários

Todo campo com label visível associada (for/id); placeholder não substitui label.
Uma coluna no mobile; colunas no desktop conforme referência ou tela-modelo.
Erro junto ao campo, dizendo o que houve e como corrigir; botão primário com verbo + objeto, estado de carregamento e proteção contra duplo envio.
Máscaras e validações do projeto preservadas (CPF, CNPJ, telefone, CEP, moeda); ordem de tabulação lógica; Enter envia onde esperado; Esc fecha modais.

Modais e painéis

Foco entra ao abrir, fica preso e volta ao gatilho ao fechar; Esc fecha; clique no fundo segue o padrão do projeto.
Título, conteúdo e ações separados; ação destrutiva com confirmação que diz o que será removido.

Navegação e filtros

Item ativo evidente; filtros aplicados visíveis; "Limpar filtros" quando houver filtros; títulos e breadcrumbs coerentes com as rotas existentes.

Estados (implementar os que fazem sentido e que o sistema já possui)

Estado	Expectativa
Carregando	Skeleton ou spinner no lugar do conteúdo, sem deslocar o layout
Vazio	Explica o que falta e oferece a ação para resolver
Erro	Diz o que ocorreu e como corrigir; oferece tentar novamente
Sucesso	Confirmação com o mesmo verbo da ação ("Salvo", "Excluído")
Desabilitado	Visualmente claro, com disabled/aria-disabled
Hover / Foco / Ativo	Foco sempre visível por teclado
Dados extremos	Texto longo, número grande, 0, 1 e centenas de itens

Não invente estados ou dados que o sistema não possui; apenas mencione na entrega.

Responsividade

Siga os breakpoints do projeto. Verifique no mínimo ~375px, ~768px, ~1280px e ~1920px.
Sem rolagem horizontal da página em nenhum tamanho; alvos de toque de 40–44px no mobile.
Mudança de composição só quando necessária; no desktop, respeitar exatamente a referência.

Acessibilidade (piso de qualidade)

Foco visível, navegação 100% por teclado, h1 único sem pular níveis.
alt em imagens informativas; aria-label em botão só com ícone; ícones decorativos com aria-hidden.
Respeitar prefers-reduced-motion; não depender de hover para função essencial.

Movimento e performance

Movimento só quando responde a uma ação ou orienta a atenção; 150–250 ms; sem animar entrada de todas as seções.
Imagens com largura e altura definidas; listas grandes com paginação ou virtualização conforme o projeto; evitar re-renders e cálculos pesados no render.

Textos da interface (pt-BR)

Linguagem simples, voz ativa, caixa de frase; nomear pela perspectiva do usuário; botões dizem o que acontece ("Salvar alterações"); mesmo verbo ao longo do fluxo.
Erros não pedem desculpa e nunca são vagos; vazio é convite à ação.
Formatos: R$ 1.234,56, dd/mm/aaaa, 1.234,5.
Não altere textos existentes sem pedido. Escreva texto novo só onde o pedido exigir, sem inventar informação de negócio, imitando o tom dos textos já existentes.
Etapa D — Com imagem de referência

A imagem é o padrão de comparação. Não basta ser parecido em cores: respeite a composição. Se a imagem mostra 4 indicadores em uma linha, o desktop mostra 4 em uma linha. Confira ponto a ponto: quantidade, ordem, alinhamentos, proporção entre colunas, larguras, altura de linhas, espaçamentos, tamanhos de fonte, pesos, cores, raios, sombras, ícones e posição das ações.

Etapa E — Validação (obrigatória sempre que possível)
Execute a aplicação e abra a página modificada.
Capture a tela (desktop e, quando relevante, mobile).
Compare lado a lado com a referência e com uma tela-modelo do projeto.
Liste as diferenças (estrutura, proporção, espaçamento, tipografia, cor), corrija e repita até convergir.

Verifique também: console sem erros nem avisos novos; navegação por teclado na tela alterada; estados carregando/vazio/erro existentes; outras telas que usam componentes compartilhados tocados; build, lint e testes do projeto.

Compilar não é concluir. Se não for possível executar a aplicação, declare isso e diga o que foi verificado de outra forma.

VALIDAÇÃO CONTRA O PEDIDO ORIGINAL

Antes de finalizar, compare com a lista de requisitos:

Todos os elementos pedidos foram implementados? Algum requisito foi omitido?
A estrutura corresponde à referência? Posições e proporções estão corretas?
Algum elemento foi adicionado sem autorização?
Alguma funcionalidade existente deixou de funcionar?
Revise o diff arquivo por arquivo e linha por linha: toda linha alterada serve a algum requisito numerado? Se não serve, reverta (inclui formatação, renomeações, imports, estilos globais e textos).
O padrão do projeto foi seguido (componentes, tokens, nomenclatura, estrutura de pastas, tom de texto)? Há algum valor arbitrário ou hex solto que deveria ser token?
Textos, nomes e regras de negócio permanecem como estavam?

Em tarefas funcionais, execute os testes pertinentes e verifique o comportamento real. Não declare conclusão com requisito pendente sem justificativa.

Autocrítica final

Olhe a tela como um designer revisor:

O elemento principal está evidente?
Há decoração que não serve ao conteúdo? Remova (se for sua e dentro do escopo).
Espaçamentos e alinhamentos seguem a escala do projeto?
Algo parece "genérico de IA" sem que o pedido ou o projeto peça?
Funciona com dados ruins (texto longo, vazio, erro)?

Ajuste apenas dentro do escopo autorizado.

PROTOCOLO FINAL DE ENTREGA

Informe de forma objetiva e curta:

O que foi solicitado.
O que foi efetivamente realizado.
Arquivos modificados (lista) e, se criados, por que um componente novo foi necessário.
Padrão do projeto seguido: telas-modelo, componentes e tokens reutilizados.
O que foi preservado (funcionalidades, componentes compartilhados, textos).
Testes executados (build, lint, testes, verificação manual).
Validação visual (captura comparada) e/ou funcional, com o resultado.
Decisões tomadas em conflitos menores e limitações ou requisitos não atendidos, se houver.
Sugestões (opcional, separadas): melhorias identificadas e não implementadas.

Regras da entrega:

Nunca afirme que algo foi concluído se não foi implementado ou validado; não esconda requisito não atendido.
A entrega corresponde ao pedido original, não a uma versão reduzida ou reinterpretada.
Sem elogios ao próprio trabalho e sem texto de enchimento.