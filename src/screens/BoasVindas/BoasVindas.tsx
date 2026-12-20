import {
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { REGEXP_ONLY_CHARS } from 'input-otp';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Label } from '@/components/ui/label';
import { CampoNumero, CampoSelect } from '../../components/Campo';
import { Selo } from '../../components/Selo';
import { Logo } from '../../components/tema/Logo';
import { EscolhaJogos, type EscolhaJogosAlca } from '../../components/jogos/EscolhaJogos';
import { CERTIFICACOES, specsExemplo } from '../../data/exemplo';
import type { PecaDaBase } from '../../domain/base';
import { limparIniciais } from '../../domain/iniciais';
import { marcaDoProcessador } from '../../domain/nota';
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
  textoDaPlaca,
} from '../../domain/pecas';
import type { Armazenamento, JogoAcompanhado, Peca, Perfil, SpecsPerfil } from '../../domain/tipos';
import { usePlataforma } from '../../platform/plataforma';
import { useTema } from '../../tema';
import { BuscaPeca, type TipoBusca } from '../MeuPc/BuscaPeca';
import { EditarPlaca, EditarRam } from '../MeuPc/EditarPecas';
import { anuncioDaPeca } from '../MeuPc/fonteDigitada';
import '../MeuPc/MeuPc.css';
import './BoasVindas.css';

type Passo = 1 | 2 | 3;

const TITULOS: Record<Passo, string> = {
  1: 'Suas iniciais',
  2: 'Seu PC',
  3: 'Jogos (opcional)',
};

/** Peças durante a boas-vindas: tudo pode estar vazio até "Continuar". */
interface Rascunho {
  iniciais: string;
  cpu: Peca | null;
  gpu: Peca | null;
  placa: Peca | null;
  ram: SpecsPerfil['ram'] | null;
  /** Um ou mais discos; null = linha ainda sem disco escolhido. */
  armazenamento: (Armazenamento | null)[];
  watts: string;
  certificacao: string;
  jogos: JogoAcompanhado[];
  specsDeExemplo: boolean;
}

function rascunhoDe(perfil: Perfil, preenchida: boolean): Rascunho {
  if (!preenchida) {
    return {
      iniciais: '',
      cpu: null,
      gpu: null,
      placa: null,
      ram: null,
      armazenamento: [null],
      watts: '',
      certificacao: '80 Plus',
      // Primeiro acesso: os chips começam todos desligados (o perfil de exemplo não conta).
      jogos: [],
      specsDeExemplo: false,
    };
  }
  const s = perfil.specs;
  return {
    iniciais: perfil.iniciais,
    cpu: s.cpu,
    gpu: s.gpu,
    placa: s.placa,
    ram: s.ram,
    armazenamento: s.armazenamento.length ? s.armazenamento : [null],
    watts: s.fonte ? String(s.fonte.watts) : '',
    certificacao: s.fonte?.certificacao ?? '80 Plus',
    jogos: perfil.jogos,
    specsDeExemplo: Boolean(perfil.specsDeExemplo),
  };
}

/** Preenche com peças lidas do PC (fonte null: o PC não sabe os watts) ou com o PC de exemplo. */
function comSpecs(r: Rascunho, s: SpecsPerfil, deExemplo: boolean): Rascunho {
  return {
    ...r,
    cpu: s.cpu,
    gpu: s.gpu,
    placa: s.placa,
    ram: s.ram,
    armazenamento: s.armazenamento.length ? s.armazenamento : [null],
    watts: s.fonte ? String(s.fonte.watts) : r.watts,
    certificacao: s.fonte?.certificacao ?? r.certificacao,
    specsDeExemplo: deExemplo,
  };
}

interface Props {
  perfil: Perfil;
  /** Reaberta pelo Meu PC ou por ?boas-vindas com perfil já salvo: vem preenchida. */
  preenchida: boolean;
  aoConcluir: (perfil: Perfil) => void;
  /** Só quando reaberta: volta ao app sem gravar. */
  aoSair?: () => void;
  /**
   * Modo teste (v0.7.0, só em desenvolvimento): faixa "Modo teste: nada é salvo" no topo com "Sair do
   * teste". Quem chama não grava nada ao concluir.
   */
  aoSairDoTeste?: () => void;
}

/** Boas-vindas em 3 passos, tela cheia, sem a coluna de abas. Não é diálogo: Esc não fecha. */
export function BoasVindas({ perfil, preenchida, aoConcluir, aoSair, aoSairDoTeste }: Props) {
  const plataforma = usePlataforma();
  const id = useId();
  const [passo, setPasso] = useState<Passo>(1);
  const [r, setR] = useState<Rascunho>(() => rascunhoDe(perfil, preenchida));
  const [lidasDoPc, setLidasDoPc] = useState<boolean | null>(null);
  // A água do logo toca uma vez por abertura: voltando ao passo 1, ela já aparece assentada.
  const [logoTocado, setLogoTocado] = useState(false);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const primeiraVez = useRef(true);

  // Desktop: as peças vêm lidas sozinhas. Navegador: null, a lista começa vazia.
  useEffect(() => {
    let vivo = true;
    void plataforma.lerSpecsDoPc().then((lidas) => {
      if (!vivo) return;
      setLidasDoPc(lidas !== null);
      if (lidas && !preenchida) setR((atual) => comSpecs(atual, lidas, false));
    });
    return () => {
      vivo = false;
    };
  }, [plataforma, preenchida]);

  // Troca de passo: o foco vai para o título do passo novo (não no primeiro, que foca as caixas).
  useEffect(() => {
    if (primeiraVez.current) {
      primeiraVez.current = false;
      return;
    }
    tituloRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [passo]);

  function concluir(jogos: JogoAcompanhado[]) {
    if (!r.cpu || !r.gpu || !r.ram) return;
    const watts = lerWatts(r.watts);
    if (watts === 'invalido') return;
    aoConcluir({
      iniciais: r.iniciais,
      specs: {
        cpu: r.cpu,
        gpu: r.gpu,
        placa: r.placa,
        ram: r.ram,
        armazenamento: r.armazenamento.filter((d): d is Armazenamento => d !== null),
        fonte: watts === null ? null : { watts, certificacao: r.certificacao },
      },
      jogos,
      boasVindasConcluida: true,
      specsDeExemplo: r.specsDeExemplo,
    });
  }

  return (
    <>
      {aoSairDoTeste ? (
        <div className="bv-teste" role="note">
          <p>
            <strong>Modo teste:</strong> nada é salvo.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={aoSairDoTeste}>
            Sair do teste
          </Button>
        </div>
      ) : null}
      <main className="bv">
        <div className="bv-coluna">
          <div className="bv-progresso" aria-hidden="true">
            {([1, 2, 3] as const).map((p) => (
              <span key={p} className="bv-seg">
                <span className="bv-seg-cheio" data-cheio={p <= passo} />
              </span>
            ))}
          </div>
          <p className="bv-passo-rotulo rotulo-caps">
            Passo {passo} de 3 · {TITULOS[passo]}
          </p>

          <div key={passo} className="bv-passo">
            {passo === 1 ? (
              <Passo1
                id={id}
                iniciais={r.iniciais}
                animarLogo={!logoTocado}
                aoMudar={(iniciais) => setR((v) => ({ ...v, iniciais }))}
                aoContinuar={() => {
                  setLogoTocado(true);
                  setPasso(2);
                }}
                aoSair={aoSair}
              />
            ) : passo === 2 ? (
              <Passo2
                tituloRef={tituloRef}
                r={r}
                setR={setR}
                podeUsarExemplo={lidasDoPc === false}
                lendo={lidasDoPc === null && plataforma.tipo === 'desktop'}
                desktop={plataforma.tipo === 'desktop'}
                aoVoltar={() => setPasso(1)}
                aoContinuar={() => setPasso(3)}
              />
            ) : (
              <Passo3
                tituloRef={tituloRef}
                jogos={r.jogos}
                aoMudar={(jogos) => setR((v) => ({ ...v, jogos }))}
                aoVoltar={() => setPasso(2)}
                aoPular={() => concluir(preenchida ? perfil.jogos : [])}
                aoConcluir={concluir}
              />
            )}
          </div>
        </div>
      </main>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 1 · Suas iniciais                                             */
/* ------------------------------------------------------------------ */

function Passo1({
  id,
  iniciais,
  animarLogo,
  aoMudar,
  aoContinuar,
  aoSair,
}: {
  id: string;
  iniciais: string;
  animarLogo: boolean;
  aoMudar: (v: string) => void;
  aoContinuar: () => void;
  aoSair?: () => void;
}) {
  const tema = useTema();
  const idOtp = `${id}-iniciais`;
  const completo = iniciais.length === 3;

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (completo) aoContinuar();
  }

  return (
    <form className="bv-p1" onSubmit={enviar} noValidate>
      <Logo tema={tema} animar={animarLogo} />
      <h1 className="bv-titulo">Bem-vindo ao Benchmaxxing</h1>
      <Label className="bv-sub" htmlFor={idOtp}>
        Digite as suas iniciais. É assim que o seu PC aparece no placar.
      </Label>
      <InputOTP
        id={idOtp}
        maxLength={3}
        pattern={REGEXP_ONLY_CHARS}
        value={iniciais}
        onChange={(v) => aoMudar(limparIniciais(v))}
        pasteTransformer={limparIniciais}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoFocus
        aria-describedby={`${idOtp}-dica`}
        containerClassName="bv-otp"
      >
        {/* As caixas são só visuais: quem tem o rótulo e o valor é o input real do input-otp. */}
        <InputOTPGroup className="bv-otp-grupo" aria-hidden="true">
          <InputOTPSlot index={0} className="bv-otp-caixa" />
          <InputOTPSlot index={1} className="bv-otp-caixa" />
          <InputOTPSlot index={2} className="bv-otp-caixa" />
        </InputOTPGroup>
      </InputOTP>
      <p className="bv-dica" id={`${idOtp}-dica`} aria-live="polite">
        {completo ? `Iniciais: ${iniciais}.` : '3 letras, de A a Z.'}
      </p>
      <div className={aoSair ? 'bv-botoes' : 'bv-botoes bv-botoes--centro'}>
        {aoSair ? (
          <Button type="button" variant="ghost" onClick={aoSair}>
            Voltar ao app
          </Button>
        ) : null}
        <Button type="submit" disabled={!completo}>
          Continuar
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 2 · Seu PC                                                    */
/* ------------------------------------------------------------------ */

/** "Chipset B550", ou o aviso de que a placa vale pelo chipset (v1.1.0: AMD e Intel, pela marca do processador). */
function textoChipset(placa: Peca, cpu: Peca | null): string {
  return textoDaPlaca(placa, marcaDoProcessador(cpu), 'Chipset não encontrado: dá pra escolher depois, no Meu PC.').texto;
}

/** A peça atual de uma linha da busca (CPU, GPU ou um disco), pra a busca marcar a "Atual". */
function atualDaLinha(r: Rascunho, chave: string): { nome: string; baseId?: string } | null {
  if (chave === 'cpu') return r.cpu;
  if (chave === 'gpu') return r.gpu;
  if (chave.startsWith('disco-')) return r.armazenamento[Number(chave.replace('disco-', ''))] ?? null;
  return null;
}

interface Linha {
  chave: string;
  /** CPU, GPU e discos: busca na base real. Placa-mãe e RAM: digitadas (v0.9.0). */
  edicao: TipoBusca | 'placa' | 'ram';
  rotulo: string;
  nome: string | null;
  detalhe: string;
  /** Placa-mãe pode ficar pra depois. */
  opcional?: boolean;
}

function Passo2({
  tituloRef,
  r,
  setR,
  podeUsarExemplo,
  lendo,
  desktop,
  aoVoltar,
  aoContinuar,
}: {
  tituloRef: RefObject<HTMLHeadingElement | null>;
  r: Rascunho;
  setR: Dispatch<SetStateAction<Rascunho>>;
  podeUsarExemplo: boolean;
  /** Desktop lendo as peças do PC (o PowerShell leva alguns segundos). */
  lendo: boolean;
  desktop: boolean;
  aoVoltar: () => void;
  aoContinuar: () => void;
}) {
  const [aberta, setAberta] = useState<string | null>(null);
  // v0.13.0: o "Trocar"/"Escolher" de cada linha (fica montado): o foco volta pra ele quando o editor
  // fecha ou um disco sai, e a mudança é anunciada numa linha de status sempre montada.
  const trocarRefs = useRef(new Map<string, HTMLButtonElement>());
  const [anuncio, setAnuncio] = useState('');

  const linhas: Linha[] = [
    { chave: 'cpu', edicao: 'cpu', rotulo: 'CPU', nome: r.cpu?.nome ?? null, detalhe: r.cpu ? detalhePeca(r.cpu) : '' },
    { chave: 'gpu', edicao: 'gpu', rotulo: 'GPU', nome: r.gpu?.nome ?? null, detalhe: r.gpu ? detalhePeca(r.gpu) : '' },
    {
      chave: 'placa',
      edicao: 'placa',
      rotulo: 'Placa-mãe',
      nome: r.placa?.nome ?? null,
      detalhe: r.placa ? textoChipset(r.placa, r.cpu) : '',
      opcional: true,
    },
    {
      chave: 'ram',
      edicao: 'ram',
      rotulo: 'RAM',
      nome: r.ram ? nomeRam(r.ram) : null,
      detalhe: r.ram ? detalheRam(r.ram, ddrDaPlataforma(r.cpu)) : '',
    },
    ...r.armazenamento.map((d, i) => ({
      chave: chaveDisco(i),
      edicao: 'armazenamento' as const,
      rotulo: r.armazenamento.length > 1 ? `Armazenamento ${i + 1}` : 'Armazenamento',
      nome: d?.nome ?? null,
      detalhe: d?.tipo ?? '',
    })),
  ];

  const faltando = [
    !r.cpu ? 'CPU' : null,
    !r.gpu ? 'GPU' : null,
    !r.ram ? 'RAM' : null,
    r.armazenamento.every((d) => d === null) ? 'um disco' : null,
  ].filter((x): x is string => x !== null);
  const watts = lerWatts(r.watts);
  const wattsInvalidos = watts === 'invalido';

  /** Qualquer mudança nas peças tira o selo EXEMPLO: o PC já não é o de exemplo. */
  function mudarPecas(mudar: (v: Rascunho) => Rascunho) {
    setR((v) => ({ ...mudar(v), specsDeExemplo: false }));
  }

  /** v0.13.0: fecha o editor com o foco no botão da linha (não no body) e anuncia a mudança. */
  function fecharEFocar(chave: string, texto: string) {
    trocarRefs.current.get(chave)?.focus();
    setAberta(null);
    setAnuncio(texto);
  }

  function escolher(chave: string, rotulo: string, p: PecaDaBase) {
    mudarPecas((v) => comPecaDaBase(v, chave, p));
    fecharEFocar(chave, anuncioDaPeca(rotulo, p.nome));
  }

  const textoFonte = typeof watts === 'number' ? nomeFonte({ watts, certificacao: r.certificacao }) : 'Não sei';

  return (
    <div className="bv-p2">
      <h1 className="bv-titulo" ref={tituloRef} tabIndex={-1}>
        Confira as peças do seu PC
      </h1>
      {lendo ? (
        <p className="mudo" role="status">
          Lendo as peças do PC…
        </p>
      ) : null}
      {podeUsarExemplo ? (
        <div className="bv-exemplo">
          <p className="mudo">
            {desktop
              ? 'Não deu pra ler as peças do PC: escolha cada uma na base ou use o PC de exemplo.'
              : 'No navegador o app não lê as peças sozinho: escolha cada uma na base ou use o PC de exemplo.'}
          </p>
          <Button type="button" variant="outline" onClick={() => setR((v) => comSpecs(v, specsExemplo, true))}>
            Usar o PC de exemplo
          </Button>
        </div>
      ) : null}

      <p className="sr-only" role="status">
        {anuncio}
      </p>

      <div className="bv-cartao">
        {r.specsDeExemplo ? (
          <div className="bv-cartao-selo">
            <Selo />
          </div>
        ) : null}
        <ul className="meupc-lista">
          {linhas.map((l) => {
            const idBusca = `bv-busca-${l.chave}`;
            const ehDisco = l.chave.startsWith('disco-');
            return (
              <li key={l.chave} className="meupc-item">
                <div className="meupc-linha">
                  <span className="meupc-rotulo">{l.rotulo}</span>
                  <span className="meupc-peca">
                    {l.nome ? (
                      <>
                        <span className="meupc-nome">{l.nome}</span>
                        {l.detalhe ? <span className="meupc-detalhe">{l.detalhe}</span> : null}
                      </>
                    ) : (
                      <span className="meupc-detalhe">
                        {l.opcional ? 'Não sei: pode ficar pra depois.' : 'Ainda não escolhida.'}
                      </span>
                    )}
                  </span>
                  <span className="bv-linha-acoes">
                    {ehDisco && r.armazenamento.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Tirar ${l.rotulo.toLowerCase()}`}
                        onClick={() => {
                          const i = Number(l.chave.replace('disco-', ''));
                          mudarPecas((v) => ({ ...v, armazenamento: v.armazenamento.filter((_, j) => j !== i) }));
                          // As linhas são pela posição: só a última sai, então a de cima (ou a primeira) fica.
                          fecharEFocar(chaveDisco(Math.max(0, i - 1)), `${l.rotulo} tirado.`);
                        }}
                      >
                        Tirar
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-expanded={aberta === l.chave}
                      aria-controls={aberta === l.chave ? idBusca : undefined}
                      aria-label={`${l.nome ? 'Trocar' : 'Escolher'}: ${l.rotulo}`}
                      ref={(el) => {
                        if (el) trocarRefs.current.set(l.chave, el);
                        else trocarRefs.current.delete(l.chave);
                      }}
                      onClick={() => setAberta(aberta === l.chave ? null : l.chave)}
                    >
                      {l.nome ? 'Trocar' : 'Escolher'}
                    </Button>
                  </span>
                </div>
                {aberta === l.chave && l.edicao === 'ram' ? (
                  <EditarRam
                    id={idBusca}
                    atual={r.ram}
                    ddrDaPlataforma={ddrDaPlataforma(r.cpu)}
                    aoEscolher={(ram) => {
                      mudarPecas((v) => ({ ...v, ram }));
                      fecharEFocar(l.chave, anuncioDaPeca(l.rotulo, nomeRam(ram)));
                    }}
                  />
                ) : aberta === l.chave && l.edicao === 'placa' ? (
                  <EditarPlaca
                    id={idBusca}
                    atual={r.placa}
                    marca={marcaDoProcessador(r.cpu)}
                    aoEscolher={(placa) => {
                      mudarPecas((v) => ({ ...v, placa }));
                      fecharEFocar(l.chave, anuncioDaPeca(l.rotulo, placa.nome));
                    }}
                  />
                ) : aberta === l.chave && l.edicao !== 'ram' && l.edicao !== 'placa' ? (
                  <BuscaPeca
                    id={idBusca}
                    tipo={l.edicao}
                    rotuloTipo={l.rotulo.replace(/ \d+$/, '')}
                    atual={atualDaLinha(r, l.chave)}
                    foraDaBase={l.nome !== null && !atualDaLinha(r, l.chave)?.baseId}
                    aoEscolher={(p) => escolher(l.chave, l.rotulo, p)}
                  />
                ) : null}
              </li>
            );
          })}

          <li className="meupc-item">
            <div className="bv-adicionar">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const i = r.armazenamento.length;
                  mudarPecas((v) => ({ ...v, armazenamento: [...v.armazenamento, null] }));
                  setAberta(chaveDisco(i));
                }}
              >
                + Adicionar disco
              </Button>
            </div>
          </li>

          <li className="meupc-item">
            <div className="meupc-linha">
              <span className="meupc-rotulo">Fonte</span>
              <span className="meupc-peca">
                <span className="meupc-nome">{textoFonte}</span>
                <span className="meupc-detalhe">A fonte não dá pra ler sozinha: confira. Pode ficar pra depois.</span>
              </span>
            </div>
            <div className="meupc-fonte-campos">
              <CampoNumero
                rotulo="Watts"
                unidade="W"
                valor={r.watts}
                aoMudar={(texto) => mudarPecas((v) => ({ ...v, watts: texto }))}
                dica="Deixe vazio se não souber."
                erro={wattsInvalidos ? ERRO_WATTS : undefined}
                erroAlerta
              />
              <CampoSelect
                rotulo="Certificação"
                valor={r.certificacao}
                aoMudar={(certificacao) => mudarPecas((v) => ({ ...v, certificacao }))}
                opcoes={CERTIFICACOES.map((c) => ({ valor: c, rotulo: c }))}
              />
            </div>
          </li>
        </ul>
      </div>

      <p className="bv-dica" aria-live="polite">
        {faltando.length > 0
          ? `Para continuar, escolha: ${faltando.join(', ')}. Placa-mãe e fonte podem ficar pra depois.`
          : wattsInvalidos
            ? 'Para continuar, corrija os watts da fonte ou deixe o campo vazio.'
            : 'Tudo certo. Placa-mãe e fonte podem ficar pra depois.'}
      </p>
      <div className="bv-botoes">
        <Button type="button" variant="ghost" onClick={aoVoltar}>
          Voltar
        </Button>
        <Button type="button" disabled={faltando.length > 0 || wattsInvalidos} onClick={aoContinuar}>
          Continuar
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 3 · Jogos (opcional)                                          */
/* ------------------------------------------------------------------ */

function Passo3({
  tituloRef,
  jogos,
  aoMudar,
  aoVoltar,
  aoPular,
  aoConcluir,
}: {
  tituloRef: RefObject<HTMLHeadingElement | null>;
  jogos: JogoAcompanhado[];
  aoMudar: (jogos: JogoAcompanhado[]) => void;
  aoVoltar: () => void;
  aoPular: () => void;
  aoConcluir: (jogos: JogoAcompanhado[]) => void;
}) {
  // v0.13.0: o "Concluir" leva também o nome digitado em "+ Outro jogo" e não adicionado.
  const escolhaRef = useRef<EscolhaJogosAlca>(null);
  return (
    <div className="bv-p3">
      <h1 className="bv-titulo" ref={tituloRef} tabIndex={-1}>
        Quais jogos você quer acompanhar?
      </h1>
      <p className="bv-sub">
        Em cada rodada você anota o FPS médio, o 1% low, o 0,1% low e o mínimo de cada um. Os jogos ficam fora da nota.
      </p>
      <div className="bv-cartao">
        <EscolhaJogos ref={escolhaRef} jogos={jogos} aoMudar={aoMudar} />
      </div>
      <div className="bv-botoes">
        <Button type="button" variant="ghost" onClick={aoVoltar}>
          Voltar
        </Button>
        <span className="bv-botoes-fim">
          <Button type="button" variant="ghost" onClick={aoPular}>
            Pular
          </Button>
          <Button
            type="button"
            onClick={() => {
              const lista = escolhaRef.current ? escolhaRef.current.jogosParaSalvar() : jogos;
              if (lista) aoConcluir(lista);
            }}
          >
            Concluir
          </Button>
        </span>
      </div>
    </div>
  );
}
