# Galaxy Zoo · Das classificações humanas às CNNs

[Abrir painel](https://onirb.github.io/computational-science-lab/galaxy.html) · [Código](../../galaxy.py) · [Resultados agregados](../../results.js)

**Pergunta.** Uma CNN treinada com rotações e reflexões melhora a classificação de quatro morfologias? Neste piloto, B venceu na validação e teve um acerto a menos no teste. Uma semente não permite concluir superioridade ou equivalência.

## Dados e seleção

Usamos os votos da competição [Galaxy Zoo — The Galaxy Challenge](https://www.kaggle.com/competitions/galaxy-zoo-the-galaxy-challenge/data). A tarefa aqui é uma classificação balanceada de quatro alternativas, distinta da previsão de todas as respostas do desafio. Os cortes são estritos e usam as frações fornecidas, sem renormalização.

| Rótulo | Primeiro corte | Segundo corte | Elegíveis |
|---|---|---|---:|
| Lisa redonda | Class1.1 > 0,8 | Class7.1 > 0,6 | 3.403 |
| Lisa intermediária | Class1.1 > 0,8 | Class7.2 > 0,6 | 2.512 |
| Disco de perfil | Class1.2 > 0,8 | Class2.1 > 0,6 | 2.593 |
| Braços espirais | Class1.2 > 0,8 | Class4.1 > 0,6 | 7.853 |

Cada classe fornece 700 imagens de treino, 150 de validação e 150 de teste. A semente 2916 fixa a seleção. O programa exclui IDs e entradas RGB idênticas após recorte central de 256 px e redução Lanczos para 32 px. Isso não elimina duplicatas aproximadas. O balanceamento e os cortes favorecem casos de alto consenso.

## Modelo e resultados

Adaptamos a CNN do trabalho FLAEMING. Duas convoluções de 32 e 64 filtros com ReLU e max pooling dão lugar a dropout, camada de 128 unidades e quatro logits. Usamos Adam, lotes de 64 e dez épocas. A seleção de época e configuração usa somente F1 macro de validação. B inclui giros em múltiplos de 90° e reflexão horizontal.

| Modelo | Filtro | Dropout | Taxa | Aumento | Época | F1 validação | F1 teste |
|---|---:|---:|---:|---|---:|---:|---:|
| A | 5 | 0,20 | 0,001 | Não | 9 | 0,7885 | 0,8364 |
| B | 5 | 0,20 | 0,001 | Sim | 10 | 0,7997 | 0,8331 |
| C | 3 | 0,35 | 0,002 | Sim | 10 | 0,7836 | — |
| D | 3 | 0,35 | 0,001 | Não | 9 | 0,7486 | — |

Só a referência e a vencedora foram ao teste. A acertou 502 e B acertou 501 das 600 imagens. Em 57, apenas uma acertou. A análise compara decisões com votos, sem confirmação física individual.

## Reprodução

Abra galaxy.html na raiz para explorar resultados sem baixar o catálogo. Para conferir as matrizes, execute `node --test galaxy.test.mjs` com Node.js 20 ou superior.

Para treinar, obtenha os dados pelos canais autorizados da competição. Na pasta de entrada mantenha `images_training_rev1.zip` e `training_solutions_rev1/training_solutions_rev1.csv`. A execução de referência usou Python 3.12.10, PyTorch 2.15.0+cpu, NumPy 2.5.5 e Pillow 13.0.0. Na raiz, escolha uma pasta de saída nova.

```powershell
python galaxy.py "CAMINHO_DOS_DADOS" runs/galaxy_v1
```

A execução cria localmente split.csv, pesos, report.json e exemplos de sensibilidade em examples.js. Preserve essas saídas em runs/. O painel usa uma cópia agregada dos resultados do piloto. Os hashes em results.js identificam os bytes do ambiente original e podem mudar com a normalização de fim de linha. Os dados individuais não são distribuídos.
