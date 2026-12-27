---
name: web-design-guidelines
description: Rever a interface do Acervo com as Web Interface Guidelines da Vercel. Usar para auditorias de acessibilidade, UX e qualidade de HTML e CSS.
---

# Revisão da interface do Acervo

Usa a [referência local da Vercel](references/command.md) em cada revisão.
O documento corresponde à [versão 434b7f9](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/command.md).
Não é necessário consultar um serviço externo.

1. Abre os módulos de `public/` que desenham o ecrã em causa. Lê o HTML,
   os estilos partilhados e as regras específicas pela ordem de carregamento.
2. Aplica as diretrizes da referência. Usa português de Portugal, valores em
   euros e os temas claro e escuro. Inspeciona o estilo calculado dos campos
   nativos, em especial ícones e imagens de fundo de `select`.
3. Confirma a navegação por teclado e o foco após uma atualização dinâmica.
   Verifica os ecrãs estreitos com nomes compridos e dados fictícios.
   Mantém termos de pesquisa, custos, fotografias e dados pessoais fora de
   URLs de teste e de relatórios externos.
4. Indica cada problema em `ficheiro:linha`, com o efeito e a correção
   recomendada. Distingue o que foi observado no navegador do que foi
   inferido a partir do código.
