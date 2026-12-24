# Pedido de puzzles — 20 conceitos para o Antigravity

Campanha "Os Trabalhos de Ícaro". Os cinco da `puzzles-teste.html` (Mapa, Balança, Espelhos, Porteiros, Astrolábio) ficaram ótimos: **o padrão de arte e de som é aquele**. Este pedido traz mais vinte.

- **Parte A (6 a 15):** encaixam em masmorras e lugares que já estão escritos na campanha.
- **Parte B (16 a 25):** servem em qualquer lugar, para improviso. Trocam de aparência por parâmetro.

**Sem spoiler.** O jogador é quem vai ler este arquivo e testar os puzzles. Por isso, nenhum texto aqui diz onde, quando ou por que cada um aparece. Não invente nome de personagem, de lugar ou de vilão da campanha.

---

## 1. Regras que valem para todos

### Encaixe na oficina
1. Um arquivo por puzzle: `assets/puzzles-teste/p6-pipas.js`, `p7-chao.js` e assim por diante. Usar o `window.PUZZLE_CORE` que já existe (`markSolved`, `setStatus`, `renderHints`, `renderVictory`, `registerTabHook`, `foley`).
2. Acrescentar a chave em `ORDER` e `NAMES`, a aba e a `<section class="puzzle-view">`.
3. Com 25 abas, trocar a fila de botões por uma **estante** com três grupos: Prontos, Masmorras, Improviso.
4. Carregar o `.js` e as imagens de cada puzzle **só quando ele for aberto**.
5. Não gravar no Supabase. Só `localStorage`, dentro de `try/catch`.

### Parâmetros no endereço (o mais importante)
O Mestre manda ao jogador um link que abre um puzzle só, já configurado:

`puzzles-teste.html?p=pipas&seed=4821&nivel=2&solo=1`

| Parâmetro | O que faz |
|---|---|
| `p` | chave do puzzle |
| `seed` | número que gera o arranjo. A mesma seed dá sempre o mesmo puzzle, em qualquer aparelho |
| `nivel` | 1 fácil, 2 médio, 3 difícil |
| `solo=1` | esconde a estante, os outros puzzles e o botão "Próximo" |
| `dica=1` | começa com a primeira dica aberta (é o prêmio de um bom teste de dados) |
| `tema` | só na Parte B: troca a aparência |

Sem `seed`, sortear uma e mostrá-la pequena no rodapé.

### Solução garantida
- Todo arranjo sorteado passa por um **resolvedor** antes de aparecer. Se não tiver solução, sorteia outro.
- Onde o texto abaixo diz "solução única", o resolvedor confere isso também.
- Rodar 500 seeds por nível antes de entregar e dizer quantas falharam. O certo é zero.
- A solução nunca aparece no código como texto pronto, nem no console.

### Ao terminar
A caixa de vitória mostra uma linha curta com botão de copiar, para o jogador colar na conversa com o Mestre:

`Pipas · nível 2 · seed 4821 · resolvido em 14 toques · 1 dica`

Botão **"Desistir"** sempre presente. Ele copia `... · desistiu`. Errar nunca trava a história: o puzzle continua aberto e pode ser tentado de novo.

### Celular primeiro
- Ele joga num **Android, na vertical**. Testar em 360 × 780. Sem rolagem lateral.
- Alvo de toque com 44 px ou mais. Tudo que se arrasta também funciona por toque: toca na peça, toca no destino.
- Nada depende só de som nem só de cor: usar também forma, símbolo ou movimento.
- Respeitar `prefers-reduced-motion`.
- Imagem de fundo com até 250 KB, sem texto dentro.

### Jeito
- Duração: 2 a 5 minutos no nível 2.
- **A regra se entende mexendo.** Uma frase de instrução, no máximo duas. Português do Brasil, simples, sem charada e sem poesia.
- Três dicas em cada um: a primeira diz para onde olhar, a segunda explica a regra, a terceira dá um passo certo.
- O jogador é **professor de física**. Quando houver física, ela tem de estar certa.
- Arte pintada, objetos com peso e desgaste, vistos de perto, como nos cinco primeiros. Nada de painel de botões.

---

## 2. Parte A — para masmorras já escritas

### 6. As Pipas Ligadas (`pipas`)
- **Cena:** adega de pedra. Quatro a seis pipas de alturas diferentes, ligadas por canos com torneiras.
- **Regra:** abrir uma torneira iguala o **nível** das duas pipas, como em vasos comunicantes. Cada pipa tem uma marca riscada na madeira.
- **Vitória:** o vinho de todas as pipas para na marca ao mesmo tempo.
- **Mexer:** tocar na torneira abre; tocar de novo fecha. O líquido se move devagar, à vista.
- **Física:** o que se iguala é a altura, não a quantidade. Pipa larga muda pouco; pipa estreita muda muito.
- **Níveis:** 4 pipas de larguras iguais; 5 de larguras diferentes; 6, sendo uma em degrau mais alto.
- **Se errar:** botão "Encher de novo" volta ao começo.

### 7. O Chão que Estala (`chao`)
- **Cena:** corredor visto de cima, com lajes rachadas e raízes. Do outro lado, uma porta.
- **Regra:** cada laje aguenta um peso. As rachaduras mostram quanto: sem rachadura, uma, duas, três. O jogador leva um grupo de pessoas e uma carga, e escolhe quem pisa onde.
- **Vitória:** todos do outro lado, com a carga.
- **Mexer:** tocar na pessoa, tocar na laje vizinha. O peso somado aparece em pedrinhas ao lado da laje.
- **Física:** a carga pode ser **arrastada numa tábua**, que divide o peso entre duas lajes.
- **Níveis:** grade 4×6 sem tábua; 5×7 com tábua; 5×8 em que cada laje ganha uma rachadura depois de usada.
- **Se errar:** a laje cai, a pessoa volta para a entrada, coberta de pó.

### 8. A Tampa Presa (`tampa`)
- **Cena:** uma tampa de pedra pesada, travada por blocos entalhados, vista de cima.
- **Regra:** cada bloco só desliza no sentido do seu trilho.
- **Vitória:** abrir caminho e puxar a tampa até a borda.
- **Mexer:** arrastar o bloco. Som de pedra raspando.
- **Níveis:** solução mínima de 8, 14 e 22 movimentos, calculada pelo resolvedor. Mostrar o mínimo só na vitória.
- **Se errar:** nunca trava. Tem "Desfazer".

### 9. Os Sinos que Respondem (`sinos`)
- **Cena:** campanário gelado, com oito a doze sinos cobertos de neve.
- **Regra:** quando um sino toca, o par dele, que tem a mesma nota, **treme sozinho** e solta um pouco de neve. Os outros ficam parados.
- **Vitória:** achar todos os pares e tocá-los um logo depois do outro.
- **Mexer:** tocar no sino. O tremor do par é pequeno: tem de olhar.
- **Física:** ressonância. O tamanho não basta para saber, porque alguns sinos são mais grossos.
- **Sem som:** ondas desenhadas na neve, com espaçamento diferente para cada nota.
- **Níveis:** 4 pares; 5 pares; 6 pares e um sino rachado que não responde a ninguém.
- **Se errar:** a neve volta a cobrir os sinos já achados do último par.

### 10. As Escoras (`escoras`)
- **Cena:** galeria de mina em corte lateral. O teto tem rachaduras, e há poucas toras no chão.
- **Regra:** cada trecho do teto pesa. Cada escora segura o trecho em cima dela e metade dos vizinhos. Colocar as toras e depois puxar o carrinho até a saída.
- **Vitória:** o carrinho passa e nada cai.
- **Mexer:** arrastar a tora para um dos pontos marcados. O pó cai mais forte onde falta apoio.
- **Física:** a carga vai para os apoios. Vão comprido no meio racha primeiro.
- **Níveis:** 5 trechos e 3 toras; 7 e 4; 9 e 4, com uma tora mais fraca.
- **Se errar:** cai terra e tapa um pedaço. O carrinho volta.

### 11. O Contrapeso (`contrapeso`)
- **Cena:** poço de elevador de madeira, com roldanas, uma corda velha e uma nova.
- **Regra:** trocar a corda velha pela nova **sem deixar a cabine descer**. A cada passo, alguma coisa precisa segurar o peso: a trava, o contrapeso ou a outra corda.
- **Vitória:** a cabine fica na corda nova, com todas as travas soltas.
- **Mexer:** tocar em nós, travas e pesos. A sequência certa importa.
- **Física:** roldana móvel divide a força por dois. O contrapeso tem de bater com a cabine.
- **Níveis:** 1 roldana móvel; 2; 2 com uma pessoa que entra na cabine no meio do trabalho e muda o peso.
- **Se errar:** a cabine desce um palmo e a trava de segurança agarra. Três vezes, recomeça.

### 12. O Cofre das Etiquetas (`etiquetas`)
- **Cena:** sala cheia de objetos bonitos, cada um com uma etiqueta de preço. No meio, um prato de cofre com um número gravado.
- **Regra:** o cofre abre quando os objetos sobre o prato somam **exatamente** o número. Alguns objetos só valem em par, e outros valem menos se estiverem juntos. A etiqueta diz.
- **Vitória:** soma exata, **solução única**.
- **Mexer:** tocar no objeto para pôr ou tirar.
- **Níveis:** 6 objetos; 8 com um par; 10 com dois pares e um preço riscado que se descobre por diferença.
- **Se errar:** o prato afunda e devolve tudo com um clique seco.

### 13. A Duna que Anda (`duna`)
- **Cena:** dunas vistas de cima, com uma rosa dos ventos e uma ampulheta.
- **Regra:** a cada passo do grupo, o vento empurra as cristas uma casa no sentido dele e muda de direção numa ordem que se repete. Não se passa por cima da crista. Atrás dela há sombra.
- **Vitória:** chegar ao outro lado antes de a água acabar.
- **Mexer:** tocar na casa vizinha. O jogador vê os próximos **dois** ventos.
- **Física:** a duna anda na direção do vento. O lado íngreme fica do lado de lá.
- **Níveis:** grade 6×6 com 2 cristas; 7×8 com 3; 8×9 com 4 e um poço para reabastecer.
- **Se errar:** a areia cobre o grupo, e volta-se três passos.

### 14. As Taças Afinadas (`tacas`)
- **Cena:** mesa comprida com cinco a sete taças de cristal e uma jarra.
- **Regra:** cada taça tem de soar na nota de um diapasão que fica em cima dela. Pôr água abaixa a nota; tirar sobe.
- **Vitória:** passar o dedo em todas, em ordem, e a frase soar inteira.
- **Mexer:** arrastar para cima ou para baixo muda o nível da água.
- **Física:** quando a taça chega perto da nota certa, as duas ondas juntas **batem** (o som pulsa). Quanto mais perto, mais lento o pulso.
- **Sem som:** duas ondas desenhadas uma sobre a outra, com o pulso visível.
- **Níveis:** 5 taças; 6; 7, com uma taça de vidro mais grosso.
- **Se errar:** a frase para na taça desafinada.

### 15. O Sino de Mergulho (`mergulho`)
- **Cena:** poço inundado em corte, com um sino de mergulho aberto embaixo, pendurado numa corrente.
- **Regra:** descer até a porta do fundo e voltar. O ar preso encolhe com a profundidade. O jogador escolhe quando parar para soltar um barril de ar dentro do sino.
- **Vitória:** abrir a porta e voltar com ar sobrando.
- **Mexer:** arrastar a corrente; tocar nos barris.
- **Física:** a cada 10 metros de água, soma-se uma atmosfera. A 10 metros o ar ocupa metade; a 20, um terço; a 30, um quarto. **Conferir as contas.**
- **Níveis:** 10 m e 2 barris; 20 m e 3; 30 m e 3, com uma corrente de água que empurra o sino.
- **Se errar:** a água chega ao queixo, e a equipe puxa o sino de volta.

---

## 3. Parte B — para improviso

Cada um tem **três temas** (`tema=`), que mudam o fundo, os objetos e uma frase. A regra não muda.

### 16. A Fechadura (`fechadura`)
- **Temas:** `ferro` (cadeado de cela), `bronze` (baú antigo), `madeira` (tranca de casa).
- **Cena:** a fechadura em corte, com 4 a 6 pinos de molas diferentes.
- **Regra:** empurrar um pino de cada vez até a linha. Só um deles prende de cada vez, e a ordem é o segredo.
- **Pista:** o pino da vez **resiste** mais: treme e range. Os outros balançam soltos.
- **Níveis:** 4 pinos; 5; 6, com um pino falso que prende antes da linha.
- **Se errar:** todos caem. Na terceira vez, a gazua entorta, e aparece `gazua torta` na linha de copiar.

### 17. As Pegadas (`pegadas`)
- **Temas:** `lama`, `neve`, `areia`.
- **Cena:** um trecho de chão visto de cima, com três a cinco trilhas cruzadas.
- **Regra:** pôr em ordem quem passou primeiro e dizer quem carregava peso, quem mancava e quem voltou.
- **Pista:** pegada por cima é mais nova. Pegada funda é peso. Passo curto de um lado é perna machucada.
- **Vitória:** ordem certa e uma resposta certa para cada trilha.
- **Níveis:** 3 trilhas; 4; 5, com uma pessoa que andou de costas (o calcanhar afunda menos que a ponta).
- **Se errar:** o jogo diz quantas respostas estão certas, sem dizer quais.

### 18. A Travessia (`travessia`)
- **Temas:** `ponte` (corda sobre o abismo), `barco` (rio à noite), `tunel` (desabando).
- **Cena:** quatro a seis pessoas de um lado, uma lanterna só.
- **Regra:** passam no máximo dois por vez, sempre com a lanterna. A dupla anda no ritmo do mais lento.
- **Vitória:** todos do outro lado antes de a vela acabar.
- **Mexer:** tocar em um ou dois, tocar em "Ir". A vela derrete conforme os minutos gastos.
- **Níveis:** 4 pessoas com folga de 3 minutos; 4 sem folga; 5 sem folga. **O tempo certo sai do resolvedor.**
- **Se errar:** a vela apaga, e recomeça.

### 19. O Frasco em Camadas (`frasco`)
- **Temas:** `botica`, `cozinha`, `alquimia`.
- **Cena:** um frasco alto, cinco líquidos e três objetos pequenos.
- **Regra:** despejar os líquidos e soltar os objetos para que cada objeto pare numa altura riscada no vidro.
- **Física:** o mais denso vai para o fundo. O objeto para entre um líquido mais denso e outro menos denso que ele. Usar densidades reais: mel 1,42; água do mar 1,03; água 1,00; azeite 0,92; álcool 0,79.
- **Mexer:** antes, dá para testar dois líquidos numa tacinha ao lado.
- **Cuidado:** água doce, água do mar e álcool se misturam entre si. No nível 1, não usar dois deles juntos. Nos outros, é essa a armadilha.
- **Níveis:** 3 líquidos e 1 objeto; 4 e 2; 5 e 3.
- **Se errar:** esvaziar o frasco.

### 20. Os Canais (`canais`)
- **Temas:** `agua` (canais de pedra), `vapor` (tubos de cobre), `luz` (sulcos com cristal líquido).
- **Cena:** piso de lajes giratórias, cada uma com um pedaço de canal.
- **Regra:** girar as lajes para levar o fluxo da nascente a todas as bacias.
- **Vitória:** todas as bacias cheias e nenhum vazamento.
- **Níveis:** 5×5 com 1 bacia; 6×6 com 2; 6×8 com 3 e uma laje presa.
- **Se errar:** o fluxo vaza na primeira emenda errada, e dá para ver onde.

### 21. O Disco de Cifra (`cifra`)
- **Temas:** `carta`, `parede`, `moeda`.
- **Cena:** uma mensagem em letras trocadas e um disco de bronze com dois anéis.
- **Regra:** girar o anel de dentro até a mensagem fazer sentido.
- **Parâmetro a mais:** `msg=` com o texto em Base64 (UTF-8), para o Mestre escrever a mensagem na hora. Até 120 letras. Sem `msg`, usar frases neutras do tipo "a chave está debaixo do vaso azul". Tratar acentos e mostrar sempre como **texto**, nunca como HTML.
- **Níveis:** um deslocamento só; deslocamento que muda a cada palavra; troca de letras com 8 já reveladas.
- **Pista:** a letra mais repetida quase sempre é A ou E.

### 22. As Sombras (`sombras`)
- **Temas:** `acampamento`, `teatro`, `templo`.
- **Cena:** uma vela, uma parede e uma mesa com 3 a 5 objetos comuns.
- **Regra:** mover e girar os objetos até a sombra deles formar a silhueta marcada na parede.
- **Física:** perto da vela, a sombra cresce. Perto da parede, diminui. **A projeção tem de ser calculada, não desenhada à parte.**
- **Vitória:** 92% de encaixe. Uma linha fina mostra quanto falta.
- **Níveis:** 2 objetos; 3; 4, com um que não serve para nada.
- **Se errar:** não há erro, só ajuste.

### 23. Os Braseiros Irmãos (`braseiros`)
- **Temas:** `fogo`, `cristal`, `agua` (fontes).
- **Cena:** grade de braseiros no chão de um salão, com correntes que ligam uns aos outros.
- **Regra:** tocar num braseiro troca o estado dele **e** dos que estão ligados a ele: aceso apaga, apagado acende.
- **Vitória:** todos acesos.
- **Cuidado:** as ligações são as correntes desenhadas, não a vizinhança. Assim, a regra se vê.
- **Níveis:** 5 braseiros; 7; 9. Começar de um estado que o resolvedor alcança.
- **Se errar:** "Desfazer" sempre disponível.

### 24. O Nó do Marinheiro (`no`)
- **Temas:** `corda`, `raiz`, `teia`.
- **Cena:** pinos de madeira com cordas esticadas entre eles, todas cruzadas.
- **Regra:** arrastar os pinos até que **nenhuma corda cruze outra**.
- **Mexer:** corda cruzada fica tensa, range e aparece com fibra puxada (não só vermelha).
- **Níveis:** 6 pinos; 9; 12, com dois pinos pregados que não se mexem.
- **Garantia:** gerar a partir de um desenho sem cruzamentos e embaralhar.

### 25. A Testemunha (`testemunha`)
- **Temas:** `quarto`, `taverna`, `escritorio`.
- **Cena:** um cômodo visto por alguns segundos. Depois a luz apaga e volta, com coisas trocadas.
- **Regra:** tocar em tudo o que mudou de lugar, sumiu ou apareceu.
- **Vitória:** achar todas as mudanças. O total aparece desde o começo.
- **Níveis:** 3 mudanças e 20 segundos; 4 e 15; 5 e 12, sendo uma delas a **luz** (a sombra aponta para outro lado).
- **Acessível:** botão "Olhar de novo", que conta como dica.
- **Se errar:** um toque errado gasta uma das 5 chances.

---

## 4. Ordem de entrega
1. **A estante, os parâmetros e o modo `solo`** nos cinco puzzles que já existem.
2. **Primeira leva, a mais urgente:** 6 Pipas, 7 Chão, 8 Tampa, 16 Fechadura, 17 Pegadas.
3. **Segunda leva:** 9 Sinos, 10 Escoras, 20 Canais, 21 Cifra, 23 Braseiros.
4. **Terceira leva:** os outros dez.

## 5. Conferir antes de dizer "pronto"
- [ ] Abre pelo link com `solo=1`, sem mostrar mais nada.
- [ ] Mesma `seed`, mesmo puzzle, no celular e no computador.
- [ ] 500 seeds por nível com solução.
- [ ] Jogável só com toque, a 360 px de largura, sem som.
- [ ] As três dicas ajudam, e a terceira dá um passo certo naquele arranjo.
- [ ] A linha de resultado copia.
- [ ] Nenhum erro no console.
- [ ] Nenhum nome da campanha no texto.
