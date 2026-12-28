---
name: Acervo
colors:
  background: '#fafaf8'
  surface: '#ffffff'
  surface-container: '#efefeb'
  on-surface: '#20221f'
  on-surface-variant: '#62645f'
  outline-variant: '#dedfda'
  primary: '#233e36'
  on-primary: '#ffffff'
  secondary: '#af4024'
  error: '#873721'
---
# Design System: Acervo

## 1. Ambiente
Um estúdio privado de revenda com a clareza de um livro de contas. A página
de trabalho mostra primeiro o que falta fazer. O catálogo dá protagonismo
às peças, com legendas curtas e sem decorações sobre a fotografia principal.

A identidade vem das fontes, da marca angular e das cores já presentes em
`public/style.css` e `public/business.css`. No painel, apresentar as contas e o
gráfico sobre o fundo da página. Reservar o fundo contrastante para as tarefas.

## 2. Cor
Papel (#fafaf8) para a página, branco (#ffffff) para os campos e cinza
(#efefeb) para agrupamentos. Tinta (#20221f) para o texto, cinza (#62645f)
para apoio e pedra (#dedfda) para separar linhas. Pinho (#245346) para o
lucro e verde profundo (#233e36) para a ação principal. Terracota (#af4024)
para seleção, perdas e foco. Barro (#873721) para avisos, sempre com texto.

No escuro, a página é grafite (#19191b), os campos (#202022) e as superfícies
de apoio (#252527) são neutros. A ação principal é marfim (#f0efe9) sobre
grafite, o texto é #f2f1ec e o verde (#9bceba) fica reservado para dados e
seleção. Não inverter nem escurecer as fotografias.

## 3. Tipografia
Instrument Serif local, peso 400, só nos títulos de página (46 px ou 37,6 px
no telemóvel). Entrelinha 1,08 e espaçamento de letras de -0,025 em.
DM Sans local para trabalho: corpo 16 px/1,5, subtítulos de 17 a 19 px/600,
rótulos 14–15 px/550. Lucro mensal em 40 ou 32 px, com algarismos tabulares.

## 4. Componentes
Botões com raio de 7 px, ação principal sólida, alternativas discretas e
contorno de foco de 3 px. Reservar transições breves para interação direta.
Superfícies planas com raio de 6–10 px e separadores finos. Campos com
rótulos sempre visíveis, texto de 16 px e erro junto ao campo.
Galeria com miniaturas verticais 4:5, nome e preço por baixo da imagem,
estado e gestão no rodapé. Fotografia principal sem cortes. No Estúdio,
dar prioridade ao carregamento de fotos e às peças ainda por preparar.
Navegação textual com ícones no telemóvel e indicação da página ativa.

## 5. Disposição
Máximo de 1224 px, margens laterais de 4,5% ou 16 px em ecrãs pequenos.
Alinhar nomes à esquerda, valores comparáveis à direita. Reservar 8–12 px
entre controlos e 24–40 px entre grupos. No estúdio, fotografia à esquerda
e ficha à direita. Até 850 px, empilhar e usar navegação inferior. Até 640 px,
usar duas colunas nas peças recentes. Manter alvos de toque de 44 px.
Respeitar a área segura e movimento reduzido.

## 6. Notas para Stitch
Usar apenas conteúdo sintético. «Desenha uma página de inventário como uma
folha de catálogo em papel marfim, com fotografias verticais, preço legível e
uma ação de gestão por peça.» «Separa o mês selecionado do stock de hoje.
Destaca o lucro pela escala tipográfica e mostra as tarefas numa lista compacta.»
Iterar por ecrã e verificar primeiro o caso vazio, depois nomes longos,
custos em falta, navegação por teclado e modo escuro.
