# Computational Science Lab · caderno de reprodução

## A03 · Velocidades radiais

Fonte local de 2021, disciplina de sistemas planetários, exercícios 1 e 3 de rv.pdf. Dados nos arquivos star1_radialvelocities.dat e star2_radialvelocities.dat. Colunas de tempo em dias, velocidade e incerteza em km/s. Os hashes esperados estão em fit.py. A licença de redistribuição não foi confirmada. Use os arquivos originais sem reformatar. Não há identificação independente das estrelas neste estudo.

O tempo t começa na primeira observação de cada série. O código usa M = 2π(t/P − q), resolve E − e sen E = M e obtém ν por atan2. Ajusta γ + A(cos ν + e) + B sen ν por mínimos quadrados com peso 1/σ². A = K cos ω e B = −K sen ω. Para o modelo circular, q é fixado em zero e ω representa a fase. A orientação é a da órbita estelar. [Referência de velocidade radial, Ford, seção 2.1](https://www2.stat.duke.edu/courses/Fall05/sta395/floyd1.pdf#page=4).

A busca em grade usa os intervalos do estudo de 2021, 20–30 e 500–1.000 dias. Dez pontos iniciais passam por refinamento coordenado. A excentricidade é fixa em zero no primeiro ajuste e limitada a 0–0,9 no segundo. A solução de Kepler é verificada por resíduo. Os intervalos e o método podem deixar soluções alternativas de fora. Não foram calculados intervalos de confiança.

| Série | N | Período (dias) | e | K (m/s) | γ (m/s) | RMS (m/s) | χ² reduzido |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 62 | 24,1598 | 0 fixo | 61,64 | −10.818,61 | 15,46 | 2,23 |
| 2 | 69 | 777,2597 | 0,4056 | 41,69 | 39.307,96 | 4,81 | 2,68 |

O primeiro período reproduz o resultado de 2021. O segundo é uma reanálise. O notebook histórico (células 27–32) reportou 775,9134 dias e e = 0,4313, com mínimos quadrados sem pesos e um teste de convergência que comparava valores já igualados. Não isolamos a contribuição de cada alteração. Os dois χ² reduzidos acima de 2 justificam investigar resíduos, modelo e incertezas antes de inferir propriedades de um planeta.
