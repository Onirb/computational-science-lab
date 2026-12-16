# A03 · O planeta invisível

**[Abrir a demonstração](https://onirb.github.io/computational-science-lab/a03.html)** · [Voltar ao laboratório](../../README.md)

A estrela também se move em torno do centro de massa do sistema. A seta mostra a componente da velocidade na linha de visada. Valores positivos indicam afastamento. O desenho mostra a órbita estelar em escala normalizada.

![Estrela 2 no modo fase](preview.png)

## Experimento em três passos

1. Selecione **Estrela 1** e **Uma órbita · fase**. Clique em **Animar**. Na órbita circular, a velocidade radial descreve uma senoide. Pause e arraste a barra até a fase 0,5 para comparar a velocidade com a do início.
2. Escolha **Estrela 2**. Reduza a excentricidade de 0,406 para zero e observe a forma da curva. Use **Restaurar ajuste** e varie o giro para investigar como a orientação muda os máximos e mínimos.
3. Troque para **Tempo observado** e aumente o período em 20%. Conte os ciclos na mesma janela de tempo. Volte à fase para ver um ciclo completo. A fase zero corresponde à primeira observação.

## Como interpretar a curva

A velocidade relativa prevista é $v_r-\gamma=K[\cos(\omega+\nu)+e\cos\omega]$. A velocidade sistêmica é $\gamma$, a semiamplitude é $K$, a orientação é $\omega$, a anomalia verdadeira é $\nu$ e a excentricidade é $e$. O controle de giro aplica um deslocamento à orientação ajustada.

A versão pública exibe o RMS do ajuste original mesmo quando você altera a órbita. Para recalcular os resíduos, carregue o arquivo original da série no próprio navegador. O código confere o SHA-256 e processa os dados localmente. Cada resíduo é a velocidade medida menos a prevista.

A periodicidade é compatível com um companheiro. Atividade estelar e efeitos instrumentais também podem contribuir. Consulte os [resultados e limites do ajuste](../../METODO.md).

## Reprodução

Abra `a03.html` na raiz para explorar offline. Com Node.js 20 ou superior, execute `node --test teste.mjs science.test.mjs` na raiz.

Para refazer o ajuste com Python 3.11+, NumPy e os dois arquivos originais, use uma cópia de trabalho separada e execute `python fit.py "CAMINHO_DOS_DADOS"`. O programa regrava `models.js` e cria `observations.js` e `local.html` para uso privado. Execute os testes novamente para verificar também o RMS e o qui-quadrado reduzido.
