# Acervo

Estúdio privado para preparar anúncios de artigos em segunda mão. O utilizador guarda várias fotos por peça, escolhe a capa, lê etiquetas, regista defeitos, compara preços pedidos e revê o texto do anúncio. A leitura de texto usa o Tesseract no navegador. A Vinted recebe a pesquisa quando o utilizador abre o respetivo link. Não há publicação automática.

## Desenvolvimento local

Com Node.js 22.13 ou superior e npm, executa `npm ci`, `npm test`, `npm run build` e `npm run dev`. Abre [o estúdio local](http://127.0.0.1:8766/). Volta a executar o build depois de editar os ficheiros. A pré-visualização funciona apenas na interface local e usa SQLite e ficheiros em `data/`. Não exposes este servidor na rede. Para mover registos entre instalações, usa a exportação e a importação em Inventário. As cópias JSON incluem fotos.

## Interface e instalação

O Acervo usa o tema do sistema até escolheres o modo claro ou escuro no cabeçalho. A escolha fica neste navegador. No telemóvel e em janelas estreitas, a navegação passa para a parte inferior. Em **Estúdio**, podes fotografar diretamente, arrastar ou carregar várias imagens. A secção **Continuar a preparar** dá prioridade a até oito peças ainda por rever, sem venda nem ligação a um anúncio publicado. Se não houver peças pendentes, mostra as mais recentes.

O Acervo é uma aplicação web instalável (PWA): abre no navegador e pode ficar no ecrã principal como uma app. Com HTTPS ou no servidor local, usa **Instalar Acervo** no rodapé quando o navegador apresentar essa opção. No iPhone, usa **Partilhar → Adicionar ao ecrã principal**. É necessário acesso ao servidor para consultar e guardar o inventário. O service worker guarda só a interface pública (páginas, estilos e scripts). Não guarda fichas, fotografias nem respostas da API. A pré-visualização em `127.0.0.1` só é acessível no próprio computador.

As decisões visuais estão em `.stitch/DESIGN.md`. As quatro skills adaptadas ao projeto em `.cursor/skills/` são documentação de desenvolvimento e não entram no site.

## Alojamento

A versão privada usa a identidade autenticada pelo Sites, a base D1 e o armazenamento R2. Mantém o acesso reservado ao proprietário. Para atualizar, testa o commit, gera o build e publica uma versão privada no projeto Sites existente. A ligação a um segundo repositório GitHub serve para histórico e revisão do código. As atualizações do site exigem publicação no Sites.

O campo opcional de segredo de servidor `BRAVE_SEARCH_API_KEY` ativa a consulta de resultados públicos indexados pela Brave. Só os termos pesquisados são enviados à API. É preciso uma conta com acesso à pesquisa na web. A cobertura, a disponibilidade e a atualidade dos preços dependem do índice. Confirma os links e remove comparáveis inadequados. A importação de capturas ou texto e a estimativa por preço de loja funcionam sem chave. A mediana usa todos os anúncios retidos, incluindo os de menor semelhança. Quando há anúncios mais próximos da peça, o estúdio mostra também uma mediana próxima e deixa escolher qual o valor a usar. O intervalo pelo preço original segue a [orientação da Vinted](https://www.vinted.pt/help/360/376-definir-o-preco-do-artigo).

## Histórico

O protótipo original usava IndexedDB. A versão atual mantém os dados da aplicação fora do Git. O servidor de pré-visualização lê a pasta compilada. Os testes usam uma base temporária independente. As imagens ilustrativas são privadas. A cópia pública gera ilustrações vetoriais durante o build. A configuração de alojamento fica no repositório privado.

## Preparação de anúncios

Quando há pelo menos três anúncios com preços válidos e alguma variação, a comparação propõe três estratégias: venda rápida (percentil 25), equilibrado (mediana) e maior margem (percentil 75). Se houver pelo menos três anúncios próximos, usa apenas esses. São preços pedidos, não previsões de venda. Escolher um preço ou voltar da comparação repõe a fotografia e o separador da peça.

O estúdio permite editar e copiar o texto, rever preços e descarregar um ZIP com a capa em primeiro lugar. Os ficheiros privados ficam fora da seleção. Cada exportação é montada em memória no navegador. A fotografia original deve representar o artigo à venda. Guarda as variantes geradas apenas para comparação privada. Ao gerar o rascunho, o Acervo cria uma lista de revisão local. A peça só fica revista depois de confirmares esses pontos. Podes reordenar as fotografias e guardar o URL do anúncio depois de o publicares na Vinted. A publicação continua manual.

O serviço opcional de entrega inicial admite apenas a criação de uma ficha num espaço separado. Requer as variáveis secretas ACERVO_DROP_ID, ACERVO_DROP_OWNER e ACERVO_DROP_SECRET no servidor, além do controlo de acesso do alojamento privado. A gravação fecha após a criação da ficha. Só a conta do destinatário pode consultar e editar a entrega. Preserva o identificador e o destinatário entre versões. A exportação e a importação de inventário permitem migrar a ficha.

## Painel e inventário

O painel compara as contas com o mês anterior. Usa as setas ao lado do mês para avançar ou recuar, ou escolhe um mês no seletor ou no gráfico. O destaque de margem usa o lucro apurado dividido pelo valor final da venda. Os alertas abrem o inventário filtrado com as peças correspondentes.

Na grelha ou na lista, podes combinar filtros de marca, tamanho, preço, estado da venda, condição e estado do anúncio. A seleção em lote altera a localização ou o fornecedor das peças em stock. Uma venda não pode entrar no lote. O modo **Privacidade** oculta custos, lucros e localizações na listagem; não é um controlo de acesso e não altera o painel financeiro, a ficha nem os ficheiros exportados.

O painel calcula a faturação do mês pela data e pelo preço efetivo da venda. Os estados Vendido, Enviado e Concluído contam uma única vez por peça. Voltar a um estado anterior a Vendido retira a venda do relatório. O lucro desconta a compra e as despesas adicionais de cada venda. Deixa o custo vazio se estiver por confirmar e indica zero se a peça foi oferecida. Sem o custo de todas as vendas, o lucro mensal fica por apurar. As despesas vazias contam como zero. Os cálculos usam cêntimos e não incluem impostos ou despesas gerais não registadas.

O stock é o atual, mesmo ao consultar meses anteriores. O capital corresponde ao custo das peças por vender e o valor potencial usa os preços anunciados. Os totais parciais indicam quantas peças não têm valores. As fichas anteriores começam em stock. A duração média usa apenas vendas com data de compra conhecida. O painel assinala stock com 30 dias ou mais, peças anunciadas sem preço e vendas do mês sem custo.

Em Inventário, abre Gerir para registar uma venda, a localização, o fornecedor, uma referência interna e comprovativos em imagem. Os comprovativos ficam separados da galeria do anúncio e só entram na cópia privada do inventário. Podes retirar um comprovativo em Gerir. O histórico mantém as últimas 250 alterações de estado e preço por peça desde a ativação. As novas propriedades usam o JSON da ficha existente. Não é necessária migração de dados. A exportação de vendas gera um CSV local com data, peça, marca, custo, valor, despesas e lucro.

## Reconhecimento automático

Carrega primeiro uma fotografia do artigo inteiro e junta uma imagem nítida da etiqueta. A análise começa depois de guardar as fotos. Podes pará-la ou voltar a usar **Analisar fotos** na ficha. O processamento de reconhecimento corre no navegador. Nenhuma foto é enviada a serviços externos de reconhecimento. As fotografias continuam a ser guardadas no inventário privado.

O leitor procura texto junto de códigos de barras, lê até duas faixas de referências e até três fotos com mais contraste com Tesseract em português e inglês. Combina palavras, marcas e códigos conhecidos e pode reutilizar os dados de produto de uma referência já registada. Se faltar o tipo de artigo, usa MobileNet V1 com TensorFlow.js e WebAssembly sobre a primeira imagem e, se necessário, tenta uma segunda fotografia com detalhe e sem código de barras detetado. A primeira utilização pode descarregar cerca de 19 MB de recursos visuais do próprio Acervo, além do leitor de texto. O modelo identifica uma seleção de categorias. Nem todos os produtos e logótipos são reconhecíveis.

Durante a análise, o navegador compara os ficheiros para detetar duplicados exatos e estima a nitidez pelo contraste dos contornos. Uma superfície lisa também pode gerar um aviso. Nada é apagado automaticamente. Os resultados ficam em memória durante a sessão; usa **Analisar fotos** para repetir a verificação em todas as fotografias originais.

Os resultados são sugestões editáveis. O sistema preenche campos vazios, preserva textos manuais e não estima estado, preço ou autenticidade. Se só reconhecer a marca ou o tamanho, completa o nome e gera o rascunho. Confirma os dados e retira da seleção fotos com informações pessoais ou números de série antes de exportar.

## IA local e fotografias

Nesta cópia local, o Acervo pode usar o Ollama neste computador para escrever o título e a descrição. Prefere um modelo já descarregado, como DeepSeek, Qwen ou Llama. Só envia os campos da ficha, sem custos, localização nem fotografias. Se a IA local não estiver pronta, gera um texto factual a partir da ficha. Revê sempre o resultado.

**Melhorar foto** corrige luz, contraste e enquadramento no navegador. Se o fundo for uniforme, aplica um fundo claro. A fotografia original permanece no inventário. Não uses a edição para esconder defeitos.

O primeiro build requer ligação para obter os pesos públicos MobileNet 1.0 224 do armazenamento do TensorFlow. O build verifica o conteúdo e guarda os ficheiros em .model-cache, fora do Git. As versões seguintes reutilizam a cópia local. A licença e a atribuição acompanham os recursos no diretório ocr.
