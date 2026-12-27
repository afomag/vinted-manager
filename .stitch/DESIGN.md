---
name: Acervo
colors:
  background: '#fbfaf7'
  surface: '#fffefa'
  surface-container: '#f1efe9'
  on-surface: '#25251f'
  on-surface-variant: '#68695f'
  outline-variant: '#e1e0d9'
  primary: '#24493e'
  on-primary: '#fffefa'
  secondary: '#ad3e1f'
  error: '#873721'
---
# Design System: Acervo

## 1. Ambiente
Um estúdio privado de revenda com a clareza de um livro de contas. A página
de trabalho mostra primeiro o que falta fazer. O catálogo dá protagonismo
às peças, com legendas curtas e sem decorações sobre a fotografia principal.

A identidade vem das fontes, da marca angular e das cores já presentes em
`public/style.css` e `public/business.css`. Evitar a repetição de cartões:
uma superfície forte para o resultado, uma lista simples para as decisões.

## 2. Cor
Marfim (#fbfaf7) para a página, papel (#fffefa) para superfícies e linho
(#f1efe9) para agrupamentos. Tinta (#25251f) para texto, oliva (#68695f)
para apoio e pedra (#e1e0d9) para separar linhas. Pinho (#24493e) assinala
resultados e ações principais. Terracota (#ad3e1f) para seleção e foco;
barro (#873721) para avisos, sempre com texto. No escuro, manter a distinção
entre fundo, superfície e seleção sem inverter as fotos.

## 3. Tipografia
Instrument Serif local, peso 400, para títulos de página (48–76 px) e secções
(32–48 px). Entrelinha próxima de 1 e espaçamento de letras de -0,035 em.
DM Sans local para trabalho: corpo 16 px/1,5, subtítulos 18 px/600, rótulos
14–15 px/550. Usar algarismos tabulares para comparar valores em euros.

## 4. Componentes
Botões com raio de 8 px, ação principal sólida, alternativas discretas e
contorno de foco de 3 px. Reservar transições breves para interação direta.
Superfícies planas com raio de 12–16 px e separadores finos. Campos com
rótulos sempre visíveis, texto de 16 px e erro junto ao campo.
Galeria com miniaturas verticais 4:5 e fotografia principal sem cortes.
Navegação textual com ícones no telemóvel e indicação da página ativa.

## 5. Disposição
Máximo de 1224 px, margens laterais de 4,5% ou 16 px em ecrãs pequenos.
Alinhar nomes à esquerda, valores comparáveis à direita. Reservar 8–12 px
entre controlos e 24–40 px entre grupos. No estúdio, fotografia à esquerda
e ficha à direita. Até 850 px, empilhar. Até 640 px, navegação inferior e
alvos de toque de 44 px. Respeitar a área segura e movimento reduzido.

## 6. Notas para Stitch
Usar apenas conteúdo sintético. «Desenha uma página de inventário como uma
folha de catálogo em papel marfim, com fotografias verticais, preço legível e
uma ação de gestão por peça.» «Separa o mês selecionado do stock de hoje.
Destaca o lucro em verde pinho e mostra as tarefas numa lista compacta.»
Iterar por ecrã e verificar primeiro o caso vazio, depois nomes longos,
custos em falta, navegação por teclado e modo escuro.
