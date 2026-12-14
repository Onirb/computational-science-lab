# A01 · A que distância está a NGC 2916?

Duas galáxias espirais têm a mesma luminosidade intrínseca. Uma parece dez vezes mais brilhante. A outra está dez vezes mais longe?

**Experimente.** Abra [index.html](../../index.html) no navegador depois de baixar o repositório. Clique em **Animar comparação** e acompanhe a distância estimada enquanto varia a diferença de magnitude. Os desenhos são esquemáticos. A animação percorre hipóteses de brilho e a régua se adapta à distância calculada.

## Três maneiras de testar a hipótese

| O que variar | O que observar |
| --- | --- |
| Ajuste a diferença de magnitude para zero, sem poeira. | As distâncias coincidem. |
| Restaure os valores iniciais de 18,7 Mpc e 2,5 mag. | A referência é dez vezes mais brilhante. O alvo fica a cerca de 3,16 vezes a distância da referência. |
| Marque **Corrigir a extinção pela poeira**. | A estimativa cai de 59,13 para 58,86 Mpc. Parte da diferença de brilho é atribuída à poeira. |

## Da magnitude à distância

O exercício usa a relação de Tully–Fisher para supor luminosidades iguais na banda observada para espirais comparáveis com a mesma velocidade de rotação corrigida. Ao subtrair os módulos de distância, a magnitude absoluta comum se cancela.

$$
d_{\mathrm{alvo}} = d_{\mathrm{ref}} \times 10^{(\Delta m - \Delta A)/5}
$$

- $d_{\mathrm{ref}}$ é a distância da referência hipotética em Virgem. Um megaparsec (Mpc) equivale a um milhão de parsecs.
- $\Delta m$ é a magnitude aparente do alvo menos a da referência.
- $\Delta A$ é a diferença de extinção na mesma ordem. Com a correção ativada, vale $0{,}073 - 0{,}063 = 0{,}010$ mag.

Sem a correção, a razão entre os fluxos observados é $10^{0{,}4 \times 2{,}5}=10$. A luz se distribui por uma área proporcional ao quadrado da distância. Por isso a razão entre as distâncias é $\sqrt{10}$.

## Origem e limites

Adaptação de um exercício de Bruno Cerqueira para Astronomia Extragaláctica, Universidade do Porto, março de 2023. A referência é hipotética. Os números reproduzem as condições do enunciado e não constituem uma nova medição da NGC 2916. Aplicações observacionais exigem calibração e consideração da dispersão da relação de Tully–Fisher.

O trabalho original registrou 59,16 e 58,88 Mpc. A demonstração evita arredondar a magnitude absoluta em uma etapa intermediária, o que explica a diferença nos centésimos.

## Como verificar

Na raiz do projeto, execute com Node.js 20 ou superior.

```sh
node --test teste.mjs
```

Os quatro testes cobrem igualdade de brilho, diferença de 2,5 mag, sinal da extinção e conferência independente pelo cálculo em parsecs. A implementação está em [index.html](../../index.html) e os testes em [teste.mjs](../../teste.mjs).

[Leitura sobre a escala de distâncias extragalácticas](https://openstax.org/books/astronomy-2e/pages/26-4-the-extragalactic-distance-scale) · [Voltar ao laboratório](../../README.md)
