# Base Blender: como gerar a partir do Open Data

A bateria Blender (v0.12.0) compara o seu PC com a **mediana pública** de cada processador e placa de
vídeo no [Blender Open Data](https://opendata.blender.org/). Esses números vêm do snapshot do Open
Data, que a Blender publica com licença **CC0** (domínio público: pode usar e copiar sem pedir).

O app não baixa esse snapshot sozinho. Você baixa à mão, roda um script e confere um relatório. Este
texto explica cada passo.

> Agentes de IA não podem abrir os sites da Blender (o `robots.txt` deles bloqueia). Por isso o
> download é com você, no navegador.

## 1. Baixar o snapshot

1. Abra <https://opendata.blender.org/download/> no navegador.
2. Baixe o arquivo do snapshot completo (um `.zip`, com nome parecido com `opendata-latest.zip`).
   É grande: deixe baixar até o fim.
3. Guarde o zip numa pasta fora do projeto, por exemplo `C:\opendata\`. **Não ponha o zip nem o
   `.jsonl` no git** (são centenas de MB).

## 2. Extrair

No Prompt de Comando ou no PowerShell (não use o Git Bash: o `tar` dele não abre zip), dentro da
pasta do zip:

```
tar -xf opendata-latest.zip
```

O `tar` já vem no Windows 10 e 11. Se preferir o Git Bash, chame o do Windows pelo caminho completo:
`/c/Windows/System32/tar.exe -xf opendata-latest.zip`. Ele tira de dentro do zip um arquivo `.jsonl` (uma execução do
benchmark por linha). Anote o nome dele: muitas vezes tem a data do snapshot, como
`opendata-2026-12-10.jsonl`.

## 3. Rodar o script

Na pasta do Benchmaxxing (no Prompt de Comando, no PowerShell ou no Git Bash):

```
node scripts/gerar-base-blender.mjs C:/opendata/opendata-2026-12-10.jsonl --zip C:/opendata/opendata-latest.zip
```

Use barras normais (`/`) nos caminhos, como acima: funcionam nos três terminais (no Git Bash, a barra
invertida `\` sem aspas some). Caminho com espaço vai entre aspas.

- `--zip` (opcional, recomendado): o SHA-256 que fica registrado na base sai do zip que você baixou.
  Sem ele, sai do `.jsonl`.
- `--data AAAA-MM-DD`: a data do snapshot. Só precisa quando o nome do `.jsonl` não tem a data (se não
  tiver nenhuma das duas, o script para com erro).
- `--saida` e `--pesquisa`: mudam onde os arquivos são gravados (o padrão já é o certo).

O script lê o arquivo aos poucos (não carrega tudo na memória) e demora um pouco. No fim ele mostra
quantas execuções valeram, quantas foram puladas e por quê, e as duas âncoras.

O que ele grava:

| Arquivo | O que é |
|---|---|
| `src/data/base/blender.json` | A base que o app usa (vai pro git). |
| `docs/pesquisa-blender/opendata-4.5.0.json` | De onde veio (arquivo, SHA-256, data), os filtros, as contagens de pulados e todos os dispositivos do Open Data com o número de execuções e a mediana no Windows e no Linux. |
| `docs/pesquisa-blender/cobertura-4.5.0.md` | O relatório de cobertura (o próximo passo). |

Rodar de novo no mesmo snapshot dá exatamente os mesmos arquivos.

### O que entra na conta

- Só execuções do **Blender 4.5.0** com as **3 cenas** (monster, junkshop e classroom), num dispositivo
  só, em CPU, OptiX (NVIDIA), HIP (AMD) ou oneAPI (Intel). CUDA fica de fora: a bateria usa OptiX nas
  NVIDIA.
- Só execuções no **Windows** ou no **Linux**. As do Mac (Darwin) e de outros sistemas ficam de fora
  (contam como puladas por `sistema`).
- A pontuação de uma execução é a soma das amostras por minuto das 3 cenas.
- A referência de cada peça é a **mediana**, de um sistema só:
  - o modelo tem **pelo menos 1 execução no Windows** → mediana só do Windows (mesmo que o Linux tenha
    mais execuções);
  - **nenhuma no Windows** → mediana do Linux (o relatório marca "(Linux)", e a nota avisa que foi feita
    com resultados do Linux);
  - nenhuma nos dois → sem referência.
- Selo, pelo número de execuções da mediana usada: 5 ou mais = **fonte única**; 1 a 4 = **estimativa**.
  Exemplo: 1 execução no Windows e 10 no Linux dá a mediana do Windows, com selo estimativa.

## 4. Ler o relatório de cobertura

Abra `docs/pesquisa-blender/cobertura-4.5.0.md`. Ele tem:

1. **Processadores** e **Placas de vídeo**: cada peça da base do app, o nome que casou no Open Data, as
   execuções no Windows (`n Windows`) e no Linux (`n Linux`), o valor, o selo (com "(Linux)" quando a
   referência veio do Linux) e com quem a referência é dividida. Confira se o nome do Open Data é mesmo
   a peça certa.
2. **Sem referência**: peças da base que não casaram com nenhum nome do Open Data.
3. **Sem suporte no Blender 4.5**: os vídeos integrados Vega e as RX 570/580/590. Essas não têm nota
   Blender de placa de vídeo, e está certo assim.
4. **Nomes do Open Data que não casaram**: os 30 mais frequentes de cada tipo (CPU, OPTIX, HIP,
   ONEAPI), com as execuções no Windows e no Linux. Se você vê ali o nome de uma peça que está em "Sem
   referência", é caso de apelido.

"Compartilhada com" quer dizer que o Open Data não separa os dois modelos (por exemplo, a RX 9060 XT
de 8 GB e a de 16 GB aparecem com o mesmo nome). As duas ficam com o mesmo número, e o app avisa.

## 5. Ajustar o `apelidos.json`

Quando uma peça não casou sozinha (ou casou com o nome errado), diga ao script qual é o nome dela no
Open Data em `docs/pesquisa-blender/apelidos.json` (os nomes abaixo são só um exemplo do formato):

```json
{
  "apelidos": {
    "geforce-gtx-1060-3gb": ["NVIDIA GeForce GTX 1060 3GB"],
    "amd-ryzen-5-5600t": ["AMD Ryzen 5 5600T 6-Core Processor"]
  }
}
```

- A chave é o **id** da peça (o que aparece na primeira coluna do relatório).
- O valor é uma lista com um ou mais nomes **exatamente como aparecem no Open Data** (copie da tabela
  de não casados). Diferença de maiúsculas, `(R)`, `(TM)` e espaços repetidos não importam.
- Quando a peça tem apelido, o script usa **só** os apelidos dela (o casamento automático é ignorado).
- Mais de um nome na lista: as execuções de todos são juntadas antes da mediana.
- Placas: o apelido só casa com o tipo certo do fabricante (NVIDIA com OPTIX, AMD com HIP, Intel com
  ONEAPI).

## 6. Rodar de novo

Rode o mesmo comando do passo 3 e confira o relatório outra vez. Repita até a cobertura ficar boa.
Depois disso, `src/data/base/blender.json` e os dois relatórios vão pro git juntos.

## Se der erro

- `Sem a data do snapshot`: passe `--data AAAA-MM-DD`.
- `Âncora CPU não existe` / `Âncora GPU não existe`: nenhum processador (fora os Threadripper) ou
  nenhuma placa teve selo fonte única (5 execuções ou mais no sistema usado). Quase sempre é o arquivo
  errado (snapshot vazio, cortado ou de outra versão do Blender). Confira o `opendata-4.5.0.json` (contagens e dispositivos).
- Muitos pulados por `json`: o `.jsonl` está cortado. Baixe e extraia de novo.
- Pulados por `sistema`: é normal. São as execuções do Mac (e de sistemas que o Open Data não
  identifica), que ficam de fora de propósito.
