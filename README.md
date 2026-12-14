# Computational Science Lab

**Bruno Cerqueira** · Astrofísica, ciência de dados, cálculo e engenharia civil

Este laboratório reúne experimentos que permitem mudar uma variável, observar o efeito e conferir a conta. A ideia nasceu de exercícios do meu mestrado em Astrofísica e das aulas particulares de Cálculo II.

## Experimento disponível

### A01 · A que distância está a NGC 2916?

Se uma galáxia parece dez vezes mais brilhante que outra, a distância também muda por um fator de dez? Varie a diferença de magnitude e a extinção pela poeira para descobrir.

[![Prévia do experimento de distância da NGC 2916](docs/a01/preview.png)](docs/a01/README.md)

**[Guia do A01 e equações](docs/a01/README.md)** · [Código da demonstração](index.html) · [Testes](teste.mjs)

Para executar, baixe o repositório em **Code → Download ZIP**, extraia os arquivos e abra `index.html` no navegador. Não há dependências para a animação. Para verificar os cálculos, use `node --test teste.mjs` na raiz com Node.js 20 ou superior.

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
