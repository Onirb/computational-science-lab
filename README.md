# Computational Science Lab

**Bruno Cerqueira** · Astrofísica, ciência de dados, cálculo e engenharia civil

Este laboratório reúne experimentos que permitem mudar uma variável, observar o efeito e conferir a conta. A ideia nasceu de exercícios do meu mestrado em Astrofísica e das aulas particulares de Cálculo II.

> **English summary:** Interactive, reproducible computational experiments in astrophysics, calculus, data science, and civil engineering built in pure HTML/JS and Python with automated `node --test` verification.

[Explorar o catálogo de 49 temas](https://onirb.github.io/computational-science-lab/catalogo.html) · Filtre por área e disponibilidade. O piloto Galaxy Zoo tem um painel separado.

## Experimentos disponíveis

### C01 · Integral líquida e área geométrica

Explore o cancelamento de áreas em x³ − 2x de −2 a 2. Inverta os limites e compare quatro métodos numéricos com a integral exata.

**[Executar C01 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c01.html)** · [Código](experiments/c/c01.js) · [Testes](tests/c01.test.mjs)

### C02 · Gradiente descendente e escala

Ajuste uma reta por gradiente descendente. Mantenha o passo em 0,04 e altere a escala de 1× para 3× para investigar a divergência.

**[Executar C02 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c02.html)** · [Código](experiments/c/c02.js) · [Testes](tests/c02.test.mjs)

### C03 · Regra da cadeia multivariável

Em uma trajetória circular, as contribuições de x e y podem se cancelar. Mude o peso de y² de 1 para 2,5 e observe como a derivada total muda.

**[Executar C03 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c03.html)** · [Código](experiments/c/c03.js) · [Testes](tests/c03.test.mjs)

### C04 · Equação de Kepler e método de Newton

Compare a órbita circular com uma de excentricidade 0,90. Acompanhe as tangentes e o resíduo para entender por que o algoritmo de 2021 podia parar cedo demais.

**[Executar C04 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c04.html)** · [Código](experiments/c/c04.js) · [Testes](tests/c04.test.mjs)

### C05 · Derivada direcional e vetor gradiente

Gire a direção de caminhada em uma colina. Compare a inclinação máxima com a inclinação na direção tangente à curva de nível.

**[Executar C05 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c05.html)** · [Código](experiments/c/c05.js) · [Testes](tests/c05.test.mjs)

### C06 · Eliminação de Gauss e pivoteamento parcial

Compare a eliminação com e sem troca de linhas. Varie a precisão e observe como um pivô pequeno pode afetar a solução e o resíduo.

**[Executar C06 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c06.html)** · [Código](experiments/c/c06.js) · [Testes](tests/c06.test.mjs)

### C07 · Interpolação polinomial

Compare Lagrange, Newton e Vandermonde na função de Runge. Observe a diferença entre o erro nos nós e o erro nos intervalos entre eles.

**[Executar C07 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c07.html)** · [Código](experiments/c/c07.js) · [Testes](tests/c07.test.mjs)

### C08 · Bisseção, secante e Newton

Explore um caso em que Newton alterna entre dois pontos. Depois, compare os três métodos na equação de Kepler e confira os resíduos.

**[Executar C08 no navegador](https://onirb.github.io/computational-science-lab/experiments/c/c08.html)** · [Código](experiments/c/c08.js) · [Testes](tests/c08.test.mjs)

### D01 · Quando vale a pena pedir revisão humana?

Ajuste os custos de erro e revisão e observe como muda o limiar de aceitação automática. Escolha o limiar nos 200 registros de validação e avalie o custo nos 200 registros de teste. Os dados são sintéticos e reproduzíveis com a semente 42.

**[Executar D01 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d01.html)** · [Código](experiments/d/d01.js) · [Testes](tests/d01.test.mjs)

### D02 · Calibração de probabilidades

Compare a confiança prevista com a frequência de acertos. Varie o tamanho da amostra e o número de faixas para ver como o ECE e o Brier Score respondem.

**[Executar D02 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d02.html)** · [Código](experiments/d/d02.js) · [Testes](tests/d02.test.mjs)

### D03 · Validação semântica de JSON

Edite o JSON de um recibo ou de uma questão de física. Compare a validade da estrutura com a exatidão de cada campo e examine cinco execuções simuladas.

**[Executar D03 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d03.html)** · [Código](experiments/d/d03.js) · [Testes](tests/d03.test.mjs)

### D04 · Convolução e correlação cruzada

Deslize um filtro 3×3 sobre uma galáxia sintética ou uma grade 5×5. Compare a resposta de um filtro simétrico com a do Sobel ao girar o núcleo em 180°.

**[Executar D04 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d04.html)** · [Código](experiments/d/d04.js) · [Testes](tests/d04.test.mjs)

### D07 · Inferência bayesiana e MCMC

Combine até três espectros sintéticos. Compare a estimativa por grade numérica com três cadeias de Metropolis-Hastings e investigue o efeito de um deslocamento Doppler.

**[Executar D07 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d07.html)** · [Código](experiments/d/d07.js) · [Testes](tests/d07.test.mjs)

### D08 · Processos gaussianos em velocidade radial

Reserve um intervalo da série de velocidade radial e compare as previsões do processo gaussiano com o modelo de ruído branco. Injete um sinal planetário e veja quanto dele o modelo absorve.

**[Executar D08 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d08.html)** · [Código](experiments/d/d08.js) · [Testes](tests/d08.test.mjs)

### D10 · Redshift fotométrico

Compare Ridge e k-NN em um catálogo sintético. Troque a divisão aleatória por um teste com objetos mais fracos e observe o efeito do vazamento da variável alvo.

**[Executar D10 no navegador](https://onirb.github.io/computational-science-lab/experiments/d/d10.html)** · [Código](experiments/d/d10.js) · [Testes](tests/d10.test.mjs)

### E01 · Resistência à compressão do concreto

Compare a divisão aleatória com a validação por mistura. Veja como o erro muda quando o modelo precisa prever a resistência de uma composição que nunca viu.

Dados de I-Cheng Yeh, [UCI #165](https://archive.ics.uci.edu/dataset/165/concrete+compressive+strength), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Para reproduzir as previsões com Python e NumPy, extraia a planilha oficial e execute `python concrete.py Concrete_Data.xls experiments/e/e01-data.js` na raiz. O script sorteia cinco grupos de misturas em cada repetição. A página usa os resultados já calculados.

**[Executar E01 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e01.html)** · [Código](experiments/e/e01.js) · [Testes](tests/e01.test.mjs)

### E02 · Cargas distribuídas e esforços internos

Explore como a distribuição de carga altera as reações, o esforço cortante e o momento fletor. Percorra a viga e compare cinco casos, incluindo uma escada.

**[Executar E02 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e02.html)** · [Código](experiments/e/e02.js) · [Testes](tests/e02.test.mjs)

### E03 · Oscilação amortecida

Varie a massa, a rigidez e o amortecimento. Acompanhe a energia mecânica e compare a solução analítica com a integração de Runge–Kutta de quarta ordem.

**[Executar E03 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e03.html)** · [Código](experiments/e/e03.js) · [Testes](tests/e03.test.mjs)

### E04 · Hidrograma urbano pelo método SCS-CN

Altere a fração impermeável da bacia e observe o volume de escoamento, a vazão de pico e o tempo até o pico para uma chuva sintética.

**[Executar E04 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e04.html)** · [Código](experiments/e/e04.js) · [Testes](tests/e04.test.mjs)

### E06 · Orçamento de obras e BDI

Compare o preço de venda com o orçamento inicial. Separe os efeitos das quantidades, dos preços unitários e do BDI.

**[Executar E06 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e06.html)** · [Código](experiments/e/e06.js) · [Testes](tests/e06.test.mjs)

### E07 · Curva S e Earned Schedule

Atrase uma atividade e acompanhe o efeito no prazo e no custo da obra. Compare o SPI clássico com o indicador de prazo do Earned Schedule.

**[Executar E07 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e07.html)** · [Código](experiments/e/e07.js) · [Testes](tests/e07.test.mjs)

### E08 · Resíduos da construção civil

Acompanhe o destino de 100 unidades de resíduos. Compare cinco cenários de obra e demolição e verifique como a separação na fonte altera o reúso e a reciclagem.

**[Executar E08 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e08.html)** · [Código](experiments/e/e08.js) · [Testes](tests/e08.test.mjs)

### E09 · Flambagem de barras de aço e madeira

Varie o comprimento, a seção e os vínculos para comparar a carga crítica de Euler e a esbeltez de quatro barras. Os exemplos usam referências históricas dos exercícios de 2017.

**[Executar E09 no navegador](https://onirb.github.io/computational-science-lab/experiments/e/e09.html)** · [Código](experiments/e/e09.js) · [Testes](tests/e09.test.mjs)

### Galaxy Zoo · O aumento de dados melhora a classificação?

Compare quatro configurações de CNN e explore as confusões entre classes nas 600 imagens de teste. Apenas a referência e a vencedora da validação foram avaliadas no teste.

**[Explorar resultados](https://onirb.github.io/computational-science-lab/galaxy.html)** · [Método e reprodução](docs/galaxy/README.md) · [Código](galaxy.py)

### A03 · O planeta invisível

Como o movimento de uma estrela revela um companheiro que não vemos? Compare duas estrelas, altere o período e a excentricidade e acompanhe a velocidade radial ao longo da órbita.

[![Órbita estelar e curva de velocidade radial](docs/a03/preview.png)](https://onirb.github.io/computational-science-lab/a03.html)

**[Executar A03 no navegador](https://onirb.github.io/computational-science-lab/a03.html)** · [Guia interativo](docs/a03/README.md) · [Método e resultados](METODO.md)

A animação funciona sem arquivos externos. As curvas usam parâmetros ajustados a duas séries do mestrado. As medições originais ficam fora do repositório.

### A01 · A que distância está a NGC 2916?

Se uma galáxia parece dez vezes mais brilhante que outra, a distância também muda por um fator de dez? Varie a diferença de magnitude e a extinção pela poeira para descobrir.

[![Prévia do experimento de distância da NGC 2916](docs/a01/preview.png)](https://onirb.github.io/computational-science-lab/)

[Executar A01 no navegador](https://onirb.github.io/computational-science-lab/) · **[Guia do A01 e equações](docs/a01/README.md)** · [Código da demonstração](index.html) · [Testes](teste.mjs)

Para executar offline, baixe o repositório em **Code → Download ZIP**, extraia os arquivos e abra `index.html` no navegador. Não há dependências para a animação. Para verificar os cálculos, use `node --test teste.mjs science.test.mjs galaxy.test.mjs tests/*.test.mjs` na raiz com Node.js 24.

## O que você vai encontrar

| Área | Perguntas que orientam os experimentos |
| --- | --- |
| Astrofísica | Como estimar distâncias pelo brilho e inferir uma órbita pela velocidade radial? |
| Ciência de dados | Que regiões de uma imagem influenciam a decisão de uma rede neural? |
| Cálculo | Como a escolha dos limites de integração muda a área calculada? |
| Engenharia civil | Como a distribuição de uma carga altera os esforços em uma viga? |

## Como explorar

Cada experimento parte de uma pergunta e apresenta as hipóteses do modelo, os controles, um exemplo numérico e um caminho para verificar o resultado. As demonstrações em HTML podem ser abertas localmente no navegador. Quando uma análise depende de dados externos, a documentação da etapa descreve os insumos necessários.

Os experimentos serão publicados conforme a validação de cada etapa. A lista de áreas indica o escopo do laboratório.
