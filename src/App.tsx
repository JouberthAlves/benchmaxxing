import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ErroTela } from './components/ErroTela';
import { FundoTema } from './components/tema/DetalhesTema';
import { Logo } from './components/tema/Logo';
import { usePrefereMenosMovimento } from './components/movimento';
import { DadosContexto, useValorDados } from './dados';
import { perfilExemplo } from './data/exemplo';
import { perfilDaBoasVindas, preparacaoAbreSozinha } from './domain/perfil';
import { temaDoPerfil } from './domain/temas';
import type { Perfil } from './domain/tipos';
import { NavegacaoContexto, type Aba, type ParametrosNav } from './navegacao';
import { CONSULTA_ESTREITA, novaRodadaPedePreparacao, proximaAba, rolagemParaMostrar } from './navegacaoAbas';
import { criarPlataformaElectron } from './platform/electron';
import { criarPlataformaNavegador } from './platform/navegador';
import { PerfilContexto, type PerfilValor } from './perfil';
import { PlataformaContexto } from './platform/plataforma';
import { Comparar } from './screens/Comparar/Comparar';
import { FpsEstimado } from './screens/FpsEstimado/FpsEstimado';
import { MeuPc } from './screens/MeuPc/MeuPc';
import { Nota } from './screens/Nota/Nota';
import { NovaRodada } from './screens/NovaRodada/NovaRodada';
import { Ranking } from './screens/Ranking/Ranking';
import { Rodadas } from './screens/Rodadas/Rodadas';
import { Configuracoes } from './screens/Configuracoes/Configuracoes';
import { temaGuardado, useAplicarTema } from './tema';

/** A boas-vindas só carrega quando aparece: o resto do app não paga por ela. */
const BoasVindas = lazy(() => import('./screens/BoasVindas/BoasVindas').then((m) => ({ default: m.BoasVindas })));
/** v0.8.0: a "Preparar a bateria" também (abre antes da primeira rodada e pelo Meu PC). */
const Preparar = lazy(() => import('./screens/Preparar/Preparar').then((m) => ({ default: m.Preparar })));

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'ranking', rotulo: 'Ranking' },
  { id: 'nota', rotulo: 'Nota' },
  { id: 'nova-rodada', rotulo: 'Nova rodada' },
  { id: 'comparar', rotulo: 'Comparar' },
  { id: 'fps', rotulo: 'FPS estimado' },
  { id: 'meu-pc', rotulo: 'Meu PC' },
  { id: 'rodadas', rotulo: 'Rodadas' },
  { id: 'configuracoes', rotulo: 'Configurações' },
];

/** Se a consulta de mídia vale agora (e atualiza quando muda). */
function useMidia(consulta: string): boolean {
  const [vale, setVale] = useState(() => window.matchMedia?.(consulta).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(consulta);
    if (!m) return;
    const mudou = () => setVale(m.matches);
    mudou();
    m.addEventListener('change', mudou);
    return () => m.removeEventListener('change', mudou);
  }, [consulta]);
  return vale;
}

export function App() {
  // No desktop o preload expõe window.benchmaxxing (perfil no SQLite); no navegador ela não existe.
  const plataforma = useMemo(
    () => (window.benchmaxxing ? criarPlataformaElectron(window.benchmaxxing) : criarPlataformaNavegador()),
    [],
  );
  const reduzido = usePrefereMenosMovimento();
  // Rodadas salvas e a chave "Dados de exemplo" (v0.7.0).
  const dados = useValorDados(plataforma);
  const [aba, setAba] = useState<Aba>('ranking');
  const [parametros, setParametros] = useState<ParametrosNav>({});
  const [visita, setVisita] = useState(0);
  // v0.13.0: a aba aberta pelas setas. Só o painel muda: a "Preparar a bateria" troca a tela inteira e por
  // isso não abre no foco (WCAG 3.2.1); abre no clique, no Enter ou no Espaço (navegacaoAbas.ts).
  const [porSeta, setPorSeta] = useState(false);
  const estreita = useMidia(CONSULTA_ESTREITA);
  // Perfil do usuário (v0.4.0). null = ainda lendo da plataforma.
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const perfilRef = useRef<Perfil>(perfilExemplo);
  // Boas-vindas reaberta à mão: pela URL (?boas-vindas) ou pelo botão do Meu PC.
  const [boasVindasPedida, setBoasVindasPedida] = useState(() =>
    new URLSearchParams(window.location.search).has('boas-vindas'),
  );
  // "Testar introdução" (v0.7.0, só em desenvolvimento): a boas-vindas do zero, sem salvar nada.
  const [introTeste, setIntroTeste] = useState(false);
  const [avisoTeste, setAvisoTeste] = useState('');
  // "Preparar a bateria" (v0.8.0): pedida pelo Meu PC, ou sozinha ao entrar na Nova rodada antes da
  // primeira rodada (sem a preparação concluída). "Pular por agora" vale até fechar o app.
  const [preparacaoPedida, setPreparacaoPedida] = useState(false);
  const [preparacaoPulada, setPreparacaoPulada] = useState(false);
  // O aviso do fim do teste entra só depois de o app voltar a montar: região viva que já nasce com o
  // texto muitas vezes não é anunciada pelo leitor de tela.
  const avisoPendente = useRef('');
  // v0.10.0: o tema do perfil vai em <html data-tema> assim que o perfil carrega (antes: o da última
  // abertura, guardado no localStorage; sem ele, o padrão).
  const [temaInicial] = useState(temaGuardado);
  const tema = perfil ? temaDoPerfil(perfil) : (temaInicial ?? temaDoPerfil(perfilExemplo));
  useAplicarTema(tema);
  const abasRef = useRef<(HTMLButtonElement | null)[]>([]);
  const painelRef = useRef<HTMLDivElement>(null);
  const focarPainel = useRef(false);

  const ativar = useCallback((nova: Aba, novosParametros: ParametrosNav = {}, seta = false) => {
    setAba(nova);
    setPorSeta(seta);
    setParametros(novosParametros);
    setVisita((v) => v + 1);
    setAvisoTeste('');
    window.scrollTo(0, 0);
  }, []);

  /** Navegação pedida de dentro de uma tela: o foco vai para a tela nova. */
  const irPara = useCallback(
    (nova: Aba, novosParametros: ParametrosNav = {}) => {
      focarPainel.current = true;
      ativar(nova, novosParametros);
    },
    [ativar],
  );

  useEffect(() => {
    let vivo = true;
    void plataforma.lerPerfil().then((lido) => {
      if (!vivo) return;
      const p = lido ?? perfilExemplo;
      perfilRef.current = p;
      setPerfil(p);
    });
    return () => {
      vivo = false;
    };
  }, [plataforma]);

  // v0.13.0: outra aba do navegador gravou: relê o perfil e as rodadas, pra esta aba não seguir com a
  // cópia velha (base da mescla no salvarPerfil e o "Rodada N" padrão). O ouvinte da plataforma foi
  // registrado antes, ao criá-la, então a leitura aqui já vem nova.
  const recarregarDados = dados.recarregar;
  useEffect(() => {
    if (plataforma.tipo !== 'navegador') return;
    const aoMudarEmOutraAba = () => {
      void recarregarDados();
      void plataforma.lerPerfil().then((lido) => {
        const p = lido ?? perfilExemplo;
        perfilRef.current = p;
        setPerfil(p);
      });
    };
    window.addEventListener('storage', aoMudarEmOutraAba);
    return () => window.removeEventListener('storage', aoMudarEmOutraAba);
  }, [plataforma, recarregarDados]);

  const atualizarPerfil = useCallback<PerfilValor['atualizarPerfil']>(
    (mudar) => {
      const novo = typeof mudar === 'function' ? mudar(perfilRef.current) : mudar;
      perfilRef.current = novo;
      setPerfil(novo);
      void plataforma.salvarPerfil(novo);
    },
    [plataforma],
  );

  const abrirBoasVindas = useCallback(() => {
    setBoasVindasPedida(true);
    window.scrollTo(0, 0);
  }, []);

  /** Fecha a boas-vindas e tira o ?boas-vindas da URL (recarregar não reabre). */
  const fecharBoasVindas = useCallback(() => {
    setBoasVindasPedida(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has('boas-vindas')) {
      url.searchParams.delete('boas-vindas');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, []);

  const abrirPreparacao = useCallback(() => {
    setPreparacaoPedida(true);
    window.scrollTo(0, 0);
  }, []);

  const valorPerfil = useMemo<PerfilValor>(
    () => ({ perfil: perfil ?? perfilExemplo, atualizarPerfil, abrirBoasVindas, abrirPreparacao }),
    [perfil, atualizarPerfil, abrirBoasVindas, abrirPreparacao],
  );

  useEffect(() => {
    if (introTeste || !avisoPendente.current) return;
    const t = window.setTimeout(() => {
      setAvisoTeste(avisoPendente.current);
      avisoPendente.current = '';
    }, 150);
    return () => window.clearTimeout(t);
  }, [introTeste]);

  useEffect(() => {
    if (focarPainel.current) {
      focarPainel.current = false;
      painelRef.current?.focus({ preventScroll: true });
    }
  }, [visita]);

  // v0.13.0: na barra das telas estreitas (que rola pro lado), a aba aberta fica à vista.
  useEffect(() => {
    const el = abasRef.current[ABAS.findIndex((a) => a.id === aba)];
    const faixa = el?.parentElement;
    if (!el || !faixa || faixa.scrollWidth <= faixa.clientWidth) return;
    const item = el.getBoundingClientRect();
    const caixa = faixa.getBoundingClientRect();
    const delta = rolagemParaMostrar({ esquerda: item.left, direita: item.right }, { esquerda: caixa.left, direita: caixa.right });
    if (delta !== 0) faixa.scrollLeft += delta;
  }, [aba, estreita]);

  function aoTeclarAba(e: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const proximo = proximaAba(indice, e.key, ABAS.length);
    if (proximo === null) return;
    e.preventDefault();
    const alvo = ABAS[proximo];
    if (!alvo) return;
    if (alvo.id !== aba) ativar(alvo.id, {}, true);
    abasRef.current[proximo]?.focus();
  }

  let tela;
  switch (aba) {
    case 'ranking':
      tela = (
        <Ranking
          iniciais={valorPerfil.perfil.iniciais}
          aoConfirmarIniciais={(iniciais) => atualizarPerfil((p) => ({ ...p, iniciais }))}
        />
      );
      break;
    case 'nota':
      tela = <Nota rodadaInicial={parametros.rodadaId} />;
      break;
    case 'nova-rodada':
      tela = <NovaRodada />;
      break;
    case 'comparar':
      tela = <Comparar inicialA={parametros.compararA} inicialB={parametros.compararB} />;
      break;
    case 'fps':
      tela = <FpsEstimado />;
      break;
    case 'meu-pc':
      tela = <MeuPc />;
      break;
    case 'rodadas':
      tela = <Rodadas rodadaEmFoco={parametros.rodadaId} />;
      break;
    case 'configuracoes':
      tela = <Configuracoes />;
      break;
  }

  const mostrarBoasVindas = perfil !== null && (!perfil.boasVindasConcluida || boasVindasPedida);

  if (perfil === null) {
    return (
      <p className="app-carregando" role="status">
        Carregando…
      </p>
    );
  }

  const carregandoBoasVindas = (
    <p className="app-carregando" role="status">
      Carregando…
    </p>
  );

  // Modo teste: começa do zero e nunca grava o perfil (nem ao concluir).
  if (introTeste) {
    const sairDoTeste = (aviso: string) => {
      setIntroTeste(false);
      irPara(aba, parametros);
      avisoPendente.current = aviso;
    };
    return (
      <PlataformaContexto.Provider value={plataforma}>
        <PerfilContexto.Provider value={valorPerfil}>
          <DadosContexto.Provider value={dados}>
            <div className={reduzido ? 'sem-movimento' : undefined}>
              <Suspense fallback={carregandoBoasVindas}>
                <BoasVindas
                  perfil={perfil}
                  preenchida={false}
                  aoConcluir={() => sairDoTeste('Teste concluído. Nada foi salvo.')}
                  aoSairDoTeste={() => sairDoTeste('')}
                />
              </Suspense>
            </div>
          </DadosContexto.Provider>
        </PerfilContexto.Provider>
      </PlataformaContexto.Provider>
    );
  }

  if (mostrarBoasVindas) {
    const reaberta = perfil.boasVindasConcluida;
    return (
      <PlataformaContexto.Provider value={plataforma}>
        <PerfilContexto.Provider value={valorPerfil}>
          <DadosContexto.Provider value={dados}>
            <div className={reduzido ? 'sem-movimento' : undefined}>
              <Suspense fallback={carregandoBoasVindas}>
                <BoasVindas
                  perfil={perfil}
                  preenchida={reaberta}
                  aoConcluir={(novo) => {
                    // A boas-vindas não mexe na preparação da bateria: a salva continua.
                    atualizarPerfil((atual) => perfilDaBoasVindas(atual, novo));
                    fecharBoasVindas();
                    // O foco vai para a tela aberta (como em toda navegação de dentro do app).
                    irPara('ranking');
                  }}
                  aoSair={
                    reaberta
                      ? () => {
                          fecharBoasVindas();
                          irPara(aba, parametros);
                        }
                      : undefined
                  }
                />
              </Suspense>
            </div>
          </DadosContexto.Provider>
        </PerfilContexto.Provider>
      </PlataformaContexto.Provider>
    );
  }

  // Antes da primeira rodada (nenhuma rodada salva, preparação não concluída), a Nova rodada abre na preparação.
  const prepararAntesDaPrimeira = preparacaoAbreSozinha({
    naNovaRodada: novaRodadaPedePreparacao(aba, porSeta),
    carregando: dados.carregando,
    rodadasSalvas: dados.rodadas.length,
    preparacao: perfil.preparacao,
    pulada: preparacaoPulada,
  });

  if (preparacaoPedida || prepararAntesDaPrimeira) {
    const fecharPreparacao = (pulou: boolean) => {
      setPreparacaoPedida(false);
      if (pulou) setPreparacaoPulada(true);
      // Volta pra tela de onde veio (a Nova rodada ou o Meu PC), com o foco nela.
      irPara(aba, parametros);
    };
    return (
      <PlataformaContexto.Provider value={plataforma}>
        <PerfilContexto.Provider value={valorPerfil}>
          <DadosContexto.Provider value={dados}>
            <div className={reduzido ? 'sem-movimento' : undefined}>
              <Suspense fallback={carregandoBoasVindas}>
                <Preparar aoConcluir={() => fecharPreparacao(false)} aoPular={() => fecharPreparacao(true)} />
              </Suspense>
            </div>
          </DadosContexto.Provider>
        </PerfilContexto.Provider>
      </PlataformaContexto.Provider>
    );
  }

  return (
    <PlataformaContexto.Provider value={plataforma}>
      <PerfilContexto.Provider value={valorPerfil}>
        <DadosContexto.Provider value={dados}>
          <NavegacaoContexto.Provider value={irPara}>
            <div className={reduzido ? 'app sem-movimento' : 'app'}>
              <nav className="abas-coluna" aria-label="Benchmaxxing">
                <div className="logo">
                  <Logo tema={tema} tamanho="barra" />
                </div>
                <div
                  className="abas"
                  role="tablist"
                  aria-orientation={estreita ? 'horizontal' : 'vertical'}
                  aria-label="Telas"
                >
                  {ABAS.map((a, i) => {
                    const ativa = a.id === aba;
                    return (
                      <button
                        key={a.id}
                        ref={(el) => {
                          abasRef.current[i] = el;
                        }}
                        type="button"
                        role="tab"
                        id={`aba-${a.id}`}
                        className="aba"
                        aria-selected={ativa}
                        aria-controls={ativa ? `painel-${a.id}` : undefined}
                        tabIndex={ativa ? 0 : -1}
                        onClick={() => {
                          // Clique, Enter ou Espaço: na aba que as setas abriram, vale como escolha (a
                          // preparação pode abrir).
                          if (!ativa) ativar(a.id);
                          else if (porSeta) setPorSeta(false);
                        }}
                        onKeyDown={(e) => aoTeclarAba(e, i)}
                      >
                        {a.rotulo}
                      </button>
                    );
                  })}
                </div>
                <div className="abas-pe">
                  {import.meta.env.DEV ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="abas-pe-teste"
                      onClick={() => {
                        setIntroTeste(true);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Testar introdução
                    </Button>
                  ) : null}
                  <div className="chave-exemplo">
                    <Switch id="chave-exemplo" checked={dados.verExemplo} onCheckedChange={dados.setVerExemplo} />
                    <Label htmlFor="chave-exemplo" className="chave-exemplo-rotulo">
                      Dados de exemplo
                    </Label>
                  </div>
                  <p className="versao">v{__VERSAO__} · beta</p>
                </div>
              </nav>
              <main className="area-tela" data-aba={aba}>
                {/* v0.10.0: a arte do tema, atrás dos painéis (só nos temas com arte). */}
                <FundoTema tema={tema} />
                {/* Sempre montado (muda só o texto), pra o leitor de tela anunciar. */}
                <p className={avisoTeste ? 'aviso-teste' : 'sr-only'} role="status">
                  {avisoTeste}
                </p>
                <div
                  key={`${aba}-${visita}`}
                  ref={painelRef}
                  role="tabpanel"
                  id={`painel-${aba}`}
                  aria-labelledby={`aba-${aba}`}
                  tabIndex={0}
                  className="painel-tela"
                >
                  <ErroTela aoVoltar={() => irPara('ranking')}>{tela}</ErroTela>
                </div>
              </main>
            </div>
          </NavegacaoContexto.Provider>
        </DadosContexto.Provider>
      </PerfilContexto.Provider>
    </PlataformaContexto.Provider>
  );
}
