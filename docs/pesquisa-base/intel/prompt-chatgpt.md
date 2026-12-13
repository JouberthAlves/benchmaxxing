# Pesquisa dos processadores Intel (1.0.0): prompt para o ChatGPT

Colado no ChatGPT com a **Pesquisa aprofundada** ligada, **uma geração por conversa** (trocando o bloco
"GERAÇÃO DESTA RODADA"), porque a lista de modelos é longa. Cada resposta vira `docs/pesquisa-base/intel/<id>.json`;
as fontes são conferidas por verificadores antes de entrar na base (`src/data/base/base.json`).

Gerações (id → bloco):
- `intel-6-7` → Core de 6ª e 7ª geração (Skylake e Kaby Lake, soquete LGA1151), com os Pentium e Celeron de desktop dessas gerações
- `intel-8-9` → Core de 8ª e 9ª geração (Coffee Lake e Coffee Lake Refresh, LGA1151 v2), com os Pentium Gold e Celeron de desktop
- `intel-10-11` → Core de 10ª e 11ª geração (Comet Lake e Rocket Lake, LGA1200), com os Pentium Gold e Celeron de desktop
- `intel-12-14` → Core de 12ª, 13ª e 14ª geração (Alder Lake, Raptor Lake e Raptor Lake Refresh, LGA1700), com os Pentium Gold, "Intel Processor 300" e Celeron de desktop
- `intel-ultra` → Core Ultra de desktop (série 200S, Arrow Lake, LGA1851) e qualquer outra linha de desktop da Intel lançada depois, até a data da pesquisa

---

## Texto para colar

Você vai montar a base de processadores Intel de um app de benchmark para Windows. O app compara o resultado do
usuário com a média pública do mesmo modelo, então ninguém pode inventar número: cada valor precisa de uma fonte que eu
consiga abrir.

GERAÇÃO DESTA RODADA: <bloco da geração>

QUAIS MODELOS: todos os processadores de DESKTOP dessa geração vendidos no varejo ou em PCs prontos: Core i3, i5, i7 e
i9 (ou Core Ultra 5, 7 e 9), Pentium e Celeron, com as variantes K, KF, KS, F e T. Nada de notebook (H, U, P, HX) nem
Xeon.

O QUE PRECISO DE CADA MODELO:
1. Nome exato (ex.: "Core i5-12400F") e o nome que o Windows e o CPU-Z mostram (ex.: "12th Gen Intel(R) Core(TM)
   i5-12400F").
2. Ficha técnica, da página oficial da Intel (ark.intel.com / intel.com) com a URL: soquete; núcleos de desempenho (P)
   e de eficiência (E) separados (gerações sem núcleo E: só P); threads; memória suportada (DDR3L, DDR4, DDR5) e a
   velocidade oficial máxima de cada uma; TjMax (a Intel chama de "TJUNCTION" ou "Max Operating Temperature"); TDP
   base (PBP) e turbo (MTP), em W; o vídeo integrado (nome exato, ex.: "Intel UHD Graphics 730", ou null nos modelos F
   e KF); data de lançamento.
3. **CPU-Z Bench, versão 17.01.64** (é a versão do benchmark que aparece embaixo da aba Bench do CPU-Z desde a versão
   1.79; números de versões antigas do benchmark, como 15.01, NÃO servem): pontos de **CPU Single Thread** e de **CPU
   Multi Thread**, em configuração de fábrica (sem overclock, memória no perfil padrão ou XMP comum). Onde procurar,
   nesta ordem: a lista de referência e o ranking do próprio CPU-Z (valid.x86.fr/bench e as validações publicadas),
   reviews de laboratório que rodam o CPU-Z Bench, sites de especificação que publicam o CPU-Z (cpu-monkey,
   nanoreview e afins, dizendo de onde eles tiram o número) e vídeos do YouTube com o número na tela (anote o minuto).
   Quero a mediana das fontes independentes e quantas são; fontes que copiam outra contam uma vez só.
4. Vídeo integrado (só nos modelos que têm): pontos do **FurMark 2** no preset "BENCHMARK 1920x1080", API OpenGL,
   teste FurMark, com a fonte (o banco de resultados do próprio FurMark/Geeks3D, reviews ou vídeos). Se não achar
   nada desse preset, deixe null e diga onde procurou.

REGRAS:
1. Cada número com: URL, nome da fonte, data de publicação (ou de acesso), o valor e a versão do benchmark que a fonte
   mostra. Sem a versão 17.01.64 confirmada, marque "versaoConfirmada": false.
2. Com menos de 3 fontes independentes para um número, marque "estimativa": true.
3. Não converta nem extrapole: não tire o número de um modelo a partir de outro (ex.: o 12400F a partir do 12400), nem
   de um benchmark diferente (Cinebench, Geekbench, PassMark). Só o que está publicado para aquele modelo no CPU-Z Bench
   17.01.64. Se não houver, deixe null e diga onde procurou.
4. Ficha técnica só da Intel. Se a Intel não publicar um campo, deixe null e explique em "observacao".
5. Liste no fim os modelos da geração que você sabe que existem mas não achou fonte nenhuma.

FORMATO DA RESPOSTA: só um bloco JSON, sem texto antes ou depois, neste formato:

```json
{
  "geracao": "<id da geração>",
  "dataPesquisa": "AAAA-MM-DD",
  "cpus": [
    {
      "nome": "Core i5-12400F",
      "nomeWindows": "12th Gen Intel(R) Core(TM) i5-12400F",
      "soquete": "LGA1700",
      "nucleosP": 6,
      "nucleosE": 0,
      "threads": 12,
      "memoria": [{ "tipo": "DDR4", "mtsMax": 3200 }, { "tipo": "DDR5", "mtsMax": 4800 }],
      "tjmaxC": 100,
      "tdpBaseW": 65,
      "tdpTurboW": 117,
      "igpu": null,
      "lancamento": "2022-01",
      "fichaUrl": "https://www.intel.com/...",
      "cpuzSingle": {
        "mediana": 0,
        "nFontes": 0,
        "estimativa": true,
        "fontes": [
          { "url": "https://...", "fonte": "nome do site ou canal", "data": "AAAA-MM-DD", "valor": 0, "versaoBench": "17.01.64", "versaoConfirmada": true, "observacao": "" }
        ]
      },
      "cpuzMulti": { "mediana": 0, "nFontes": 0, "estimativa": true, "fontes": [] },
      "furmarkIgpu": null,
      "observacao": ""
    }
  ],
  "naoEncontrados": [{ "nome": "Core i3-12100T", "ondeProcurei": "..." }]
}
```

(Os zeros do exemplo são só o formato: troque pelos números das fontes, ou null quando não houver fonte.)
