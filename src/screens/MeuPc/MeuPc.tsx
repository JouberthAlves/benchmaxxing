import { useRef, useState } from 'react';
import { CampoNumero, CampoSelect } from '../../components/Campo';
import { Button } from '@/components/ui/button';
import { Painel } from '../../components/Painel';
import { AcompanharJogoDialogo, PararDeAcompanharDialogo } from '../../components/jogos/DialogosJogos';
import { useNotasDaTela } from '../../dados';
import { mediasDoPerfil, referenciasDoPerfil, ultimaRodada } from '../../data/derivados';
import { CERTIFICACOES } from '../../data/exemplo';
import type { PecaDaBase } from '../../domain/base';
import { descricaoJogo } from '../../domain/jogos';
import { marcaDoProcessador, TITULO_ENTRE_IGUAIS } from '../../domain/nota';
import {
  chaveDisco,
  comPecaDaBase,
  ddrDaPlataforma,
  detalhePeca,
  detalheRam,
  ERRO_WATTS,
  lerWatts,
  nomeFonte,
  nomeRam,
  placaDigitada,
  placaRelida,
  semBaseId,
  textoDaPlaca,
} from '../../domain/pecas';
import type { LinhaMedia, SpecsPerfil } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma } from '../../platform/plataforma';
import { BuscaPeca, type TipoBusca } from './BuscaPeca';
import { CampoChipset, EditarPlaca, EditarRam } from './EditarPecas';
import { anuncioDaPeca, fonteAoConfirmar } from './fonteDigitada';
import '../../components/jogos/jogos.css';
import './MeuPc.css';

interface ItemPc {
  chave: string;
  /** CPU, GPU e discos: busca na base. Placa-mãe e RAM: digitadas (v0.9.0). */
  edicao: TipoBusca | 'placa' | 'ram';
  rotulo: string;
  nome: string;
  detalhe: string;
  /** v0.9.0: peça sem `baseId` (não casou com a base nem foi escolhida nela). Só CPU, GPU e discos. */
  fora: boolean;
  /** A placa sem chipset conhecido: o Select de chipset aparece na linha. */
  semChipset?: boolean;
  /** "Acima ou abaixo da média" da última rodada (CPU, GPU e o disco testado). */
  medias?: LinhaMedia[];
  /** v0.9.1, só GPU: "Melhor que 62% das …" da última rodada. */
  entreIguais?: string;
  /** A peça atual (pra a busca marcar a "Atual"). */
  atual?: { nome: string; baseId?: string };
  /** Valor medido na última rodada (referência dos "similares" quando a peça está fora da base). */
  referencia?: number;
}

function itensDe(
  s: SpecsPerfil,
  medias: ReturnType<typeof mediasDoPerfil>,
  referencias: ReturnType<typeof referenciasDoPerfil>,
): ItemPc[] {
  // v1.1.0: a placa vale pelo chipset nos PCs AMD e Intel; o Select mostra só os da marca do processador.
  const placa = textoDaPlaca(s.placa, marcaDoProcessador(s.cpu), 'Chipset não encontrado: escolha abaixo.');
  return [
    {
      chave: 'cpu',
      edicao: 'cpu',
      rotulo: 'CPU',
      nome: s.cpu.nome,
      detalhe: detalhePeca(s.cpu),
      fora: semBaseId(s.cpu),
      medias: medias.cpu,
      atual: s.cpu,
      referencia: referencias.cpu,
    },
    {
      chave: 'gpu',
      edicao: 'gpu',
      rotulo: 'GPU',
      nome: s.gpu.nome,
      detalhe: detalhePeca(s.gpu),
      fora: semBaseId(s.gpu),
      medias: medias.gpu,
      entreIguais: medias.gpuEntreIguais,
      atual: s.gpu,
      referencia: referencias.gpu,
    },
    {
      chave: 'placa',
      edicao: 'placa',
      rotulo: 'Placa-mãe',
      nome: s.placa?.nome ?? 'Não sei',
      detalhe: placa.texto,
      fora: false,
      semChipset: placa.escolher,
    },
    {
      chave: 'ram',
      edicao: 'ram',
      rotulo: 'RAM',
      nome: nomeRam(s.ram),
      detalhe: detalheRam(s.ram, ddrDaPlataforma(s.cpu)),
      fora: false,
    },
    ...s.armazenamento.map((a, i) => ({
      chave: chaveDisco(i),
      edicao: 'armazenamento' as const,
      rotulo: 'Armazenamento',
      nome: a.nome,
      detalhe: a.tipo,
      fora: semBaseId(a),
      // A nota testa o primeiro disco (o do sistema).
      medias: i === 0 ? medias.disco : undefined,
      atual: a,
      referencia: i === 0 ? referencias.disco : undefined,
    })),
  ];
}

/** "Na média do Ryzen 7 5700X (+1%)"; na CPU, "Single: … · Multi: …". Bem abaixo: em aviso. */
function LinhaDaMedia({ medias }: { medias: readonly LinhaMedia[] }) {
  const muitoAbaixo = medias.find((m) => m.aviso);
  return (
    <span className={muitoAbaixo ? 'meupc-media cor-aviso' : 'meupc-media'}>
      {medias.map((m) => (medias.length > 1 ? `${m.rotulo}: ${m.texto}` : m.texto)).join(' · ')}
      {muitoAbaixo ? (
        <>
          {'. '}
          <strong>{muitoAbaixo.aviso}</strong>
        </>
      ) : null}
    </span>
  );
}

export function MeuPc() {
  const { perfil, atualizarPerfil, abrirBoasVindas, abrirPreparacao } = usePerfil();
  const specs = perfil.specs;
  // A linha da média é da última rodada da tela (as de exemplo ou as salvas). Com "Dados de exemplo"
  // ligado e as peças já trocadas (perfil real, sem o selo EXEMPLO), a média da rodada de exemplo não
  // aparece nas peças reais.
  const { rodadas, notas, exemplo } = useNotasDaTela();
  const ultima = ultimaRodada(rodadas);
  const misturada = exemplo && !perfil.specsDeExemplo;
  const notaUltima = ultima ? notas.get(ultima.id) : undefined;
  const medias = misturada ? {} : mediasDoPerfil(notaUltima, specs);
  // Peça fora da base: o valor medido na última rodada é a referência dos "similares" da busca.
  const referencias = misturada ? {} : referenciasDoPerfil(ultima, notaUltima, specs);
  const [aberta, setAberta] = useState<string | null>(null);
  const acompanharRef = useRef<HTMLButtonElement>(null);
  // v0.13.0: o "Trocar peça" de cada linha (fica montado): o foco volta pra ele quando o editor fecha,
  // e a troca é anunciada numa linha de status que também fica sempre montada.
  const trocarRefs = useRef(new Map<string, HTMLButtonElement>());
  const [anuncio, setAnuncio] = useState('');
  // O campo guarda o texto digitado (pode estar vazio ou errado no meio da edição); o perfil só
  // recebe watts válidos (100 a 2000) ou null ("Não sei"). "0" nunca é gravado. v0.13.0: grava ao
  // sair do campo ou no Enter (ver fonteAoConfirmar), não a cada tecla.
  const [watts, setWatts] = useState(specs.fonte ? String(specs.fonte.watts) : '');
  // A certificação fica guardada aqui enquanto a fonte for "Não sei" (sem watts não há fonte no perfil).
  const [certificacao, setCertificacao] = useState(specs.fonte?.certificacao ?? '80 Plus');
  const lidos = lerWatts(watts);
  const plataforma = usePlataforma();
  const [lendo, setLendo] = useState(false);
  const [avisoLeitura, setAvisoLeitura] = useState('');

  /**
   * "Ler do PC de novo" (desktop): troca CPU, GPU, placa, RAM e discos pelo que o Windows informa,
   * já casados com a base. A fonte fica como está (o PC não sabe os watts); placa que não deu pra
   * ler mantém a escolhida.
   */
  function lerDoPc() {
    setLendo(true);
    setAvisoLeitura('');
    void plataforma
      .lerSpecsDoPc()
      .then((lidas) => {
        if (!lidas) {
          setAvisoLeitura('Não deu pra ler as peças deste PC. Escolha cada uma na base.');
          return;
        }
        mudarSpecs((s) => ({ ...lidas, placa: placaRelida(lidas.placa, s.placa), fonte: s.fonte }));
        setAvisoLeitura('Peças lidas do PC e atualizadas.');
      })
      .catch(() => setAvisoLeitura('Não deu pra ler as peças deste PC. Escolha cada uma na base.'))
      .finally(() => setLendo(false));
  }

  /** Qualquer troca de peça tira o selo EXEMPLO: o PC já não é o de exemplo. */
  function mudarSpecs(mudar: (s: SpecsPerfil) => SpecsPerfil) {
    atualizarPerfil((p) => ({ ...p, specs: mudar(p.specs), specsDeExemplo: false }));
  }

  /** v0.13.0: fecha o editor com o foco no "Trocar peça" da linha (não no body) e anuncia a troca. */
  function fecharEFocar(chave: string, texto: string) {
    trocarRefs.current.get(chave)?.focus();
    setAberta(null);
    setAnuncio(texto);
  }

  function trocar(chave: string, rotulo: string, peca: PecaDaBase) {
    mudarSpecs((s) => comPecaDaBase(s, chave, peca));
    fecharEFocar(chave, anuncioDaPeca(rotulo, peca.nome));
  }

  function confirmarWatts() {
    const fonte = fonteAoConfirmar(watts, specs.fonte, certificacao);
    if (fonte !== undefined) mudarSpecs((s) => ({ ...s, fonte }));
  }

  function mudarCertificacao(c: string) {
    setCertificacao(c);
    if (specs.fonte) mudarSpecs((s) => ({ ...s, fonte: s.fonte ? { ...s.fonte, certificacao: c } : null }));
  }

  const itens = itensDe(specs, medias, referencias);
  const textoFonte = nomeFonte(specs.fonte);

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Meu PC</h1>
          <p className="tela-sub">
            No app de desktop as peças são lidas sozinhas. No navegador, você escolhe cada uma na base.
          </p>
        </div>
        <div className="meupc-topo">
          {plataforma.tipo === 'desktop' ? (
            <Button type="button" variant="outline" onClick={lerDoPc} disabled={lendo} aria-busy={lendo}>
              {lendo ? 'Lendo as peças…' : 'Ler do PC de novo'}
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={abrirPreparacao}>
            Preparar a bateria
          </Button>
          <Button type="button" variant="outline" onClick={abrirBoasVindas}>
            Ver a boas-vindas de novo
          </Button>
        </div>
      </div>
      <p className="meupc-leitura" role="status">
        {avisoLeitura}
      </p>
      <p className="sr-only" role="status">
        {anuncio}
      </p>

      <Painel titulo="Peças" exemplo={Boolean(perfil.specsDeExemplo)}>
        <ul className="meupc-lista">
          {itens.map((item) => {
            const idBusca = `busca-${item.chave}`;
            return (
              <li key={item.chave} className="meupc-item">
                <div className="meupc-linha">
                  <span className="meupc-rotulo">{item.rotulo}</span>
                  <span className="meupc-peca">
                    <span className="meupc-nome">
                      {item.nome}
                      {item.fora ? (
                        <span className="etiqueta etiqueta--aviso meupc-fora" title="Esta peça não está na base de peças">
                          fora da base
                        </span>
                      ) : null}
                    </span>
                    <span className="meupc-detalhe">{item.detalhe}</span>
                    {item.medias ? <LinhaDaMedia medias={item.medias} /> : null}
                    {item.entreIguais ? (
                      <span className="meupc-media" title={TITULO_ENTRE_IGUAIS}>
                        {item.entreIguais}
                      </span>
                    ) : null}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-expanded={aberta === item.chave}
                    aria-controls={aberta === item.chave ? idBusca : undefined}
                    aria-label={`Trocar peça: ${item.rotulo}`}
                    ref={(el) => {
                      if (el) trocarRefs.current.set(item.chave, el);
                      else trocarRefs.current.delete(item.chave);
                    }}
                    onClick={() => setAberta(aberta === item.chave ? null : item.chave)}
                  >
                    Trocar peça
                  </Button>
                </div>
                {item.semChipset ? (
                  <CampoChipset
                    className="meupc-chipset"
                    marca={marcaDoProcessador(specs.cpu)}
                    valor=""
                    aoMudar={(c) => {
                      mudarSpecs((s) => ({ ...s, placa: placaDigitada(s.placa?.nome ?? '', c) }));
                      setAnuncio(`Chipset ${c}.`);
                      // O Select some com a escolha: o foco vai pro "Trocar peça" da placa. Espera um
                      // quadro, senão a lista do Select (ainda aberta) puxa o foco de volta.
                      requestAnimationFrame(() => trocarRefs.current.get(item.chave)?.focus());
                    }}
                    dica="A nota da placa-mãe vem do chipset."
                  />
                ) : null}
                {aberta === item.chave ? (
                  item.edicao === 'ram' ? (
                    <EditarRam
                      id={idBusca}
                      atual={specs.ram}
                      ddrDaPlataforma={ddrDaPlataforma(specs.cpu)}
                      aoEscolher={(ram) => {
                        mudarSpecs((s) => ({ ...s, ram }));
                        fecharEFocar(item.chave, anuncioDaPeca(item.rotulo, nomeRam(ram)));
                      }}
                    />
                  ) : item.edicao === 'placa' ? (
                    <EditarPlaca
                      id={idBusca}
                      atual={specs.placa}
                      marca={marcaDoProcessador(specs.cpu)}
                      aoEscolher={(placa) => {
                        mudarSpecs((s) => ({ ...s, placa }));
                        fecharEFocar(item.chave, anuncioDaPeca(item.rotulo, placa.nome));
                      }}
                    />
                  ) : (
                    <BuscaPeca
                      id={idBusca}
                      tipo={item.edicao}
                      rotuloTipo={item.rotulo}
                      atual={item.atual ?? null}
                      foraDaBase={item.fora}
                      referencia={item.referencia}
                      aoEscolher={(p) => trocar(item.chave, item.rotulo, p)}
                    />
                  )
                ) : null}
              </li>
            );
          })}

          <li className="meupc-item">
            <div className="meupc-linha">
              <span className="meupc-rotulo">Fonte</span>
              <span className="meupc-peca">
                <span className="meupc-nome">{textoFonte}</span>
                <span className="meupc-detalhe">Edite os watts e a certificação se não bater com a sua.</span>
              </span>
            </div>
            <div
              className="meupc-fonte-campos"
              onBlur={confirmarWatts}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmarWatts();
              }}
            >
              <CampoNumero
                rotulo="Watts"
                unidade="W"
                valor={watts}
                aoMudar={setWatts}
                dica="Deixe vazio se não souber."
                erro={lidos === 'invalido' ? ERRO_WATTS : undefined}
                erroAlerta
              />
              <CampoSelect
                rotulo="Certificação"
                valor={certificacao}
                aoMudar={mudarCertificacao}
                opcoes={CERTIFICACOES.map((c) => ({ valor: c, rotulo: c }))}
              />
            </div>
          </li>
        </ul>
      </Painel>

      <Painel titulo="Jogos acompanhados" acoes={<AcompanharJogoDialogo tamanho="sm" botaoRef={acompanharRef} />}>
        {perfil.jogos.length === 0 ? (
          <p className="mudo">Nenhum jogo acompanhado. Os jogos ficam fora da nota.</p>
        ) : (
          <ul className="jogos-lista">
            {perfil.jogos.map((j, i) => (
              <li key={j.id} className="jogo-bloco meupc-jogo" style={{ animationDelay: `${i * 40}ms` }}>
                <span className="meupc-peca">
                  <span className="meupc-nome">{j.nome}</span>
                  <span className="meupc-detalhe">{descricaoJogo(j, j.trecho)}</span>
                </span>
                <PararDeAcompanharDialogo jogo={j} focarDepois={() => acompanharRef.current?.focus()} />
              </li>
            ))}
          </ul>
        )}
      </Painel>
    </div>
  );
}
