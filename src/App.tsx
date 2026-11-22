import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ErroTela } from './components/ErroTela';
import { LogoAgua } from './components/LogoAgua';
import { usePrefereMenosMovimento } from './components/movimento';
import { perfilExemplo } from './data/exemplo';
import type { Perfil } from './domain/tipos';
import { NavegacaoContexto, type Aba, type ParametrosNav } from './navegacao';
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

/** A boas-vindas só carrega quando aparece: o resto do app não paga por ela. */
const BoasVindas = lazy(() => import('./screens/BoasVindas/BoasVindas').then((m) => ({ default: m.BoasVindas })));

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'ranking', rotulo: 'Ranking' },
  { id: 'nota', rotulo: 'Nota' },
  { id: 'nova-rodada', rotulo: 'Nova rodada' },
  { id: 'comparar', rotulo: 'Comparar' },
  { id: 'fps', rotulo: 'FPS estimado' },
  { id: 'meu-pc', rotulo: 'Meu PC' },
  { id: 'rodadas', rotulo: 'Rodadas' },
];

export function App() {
  // No desktop o preload expõe window.benchmaxxing (perfil no SQLite); no navegador ela não existe.
  const plataforma = useMemo(
    () => (window.benchmaxxing ? criarPlataformaElectron(window.benchmaxxing) : criarPlataformaNavegador()),
    [],
  );
  const reduzido = usePrefereMenosMovimento();
  const [aba, setAba] = useState<Aba>('ranking');
  const [parametros, setParametros] = useState<ParametrosNav>({});
  const [visita, setVisita] = useState(0);
  // Perfil do usuário (v0.4.0). null = ainda lendo da plataforma.
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const perfilRef = useRef<Perfil>(perfilExemplo);
  // Boas-vindas reaberta à mão: pela URL (?boas-vindas) ou pelo botão do Meu PC.
  const [boasVindasPedida, setBoasVindasPedida] = useState(() =>
    new URLSearchParams(window.location.search).has('boas-vindas'),
  );
  const abasRef = useRef<(HTMLButtonElement | null)[]>([]);
  const painelRef = useRef<HTMLDivElement>(null);
  const focarPainel = useRef(false);

  const ativar = useCallback((nova: Aba, novosParametros: ParametrosNav = {}) => {
    setAba(nova);
    setParametros(novosParametros);
    setVisita((v) => v + 1);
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

  const valorPerfil = useMemo<PerfilValor>(
    () => ({ perfil: perfil ?? perfilExemplo, atualizarPerfil, abrirBoasVindas }),
    [perfil, atualizarPerfil, abrirBoasVindas],
  );

  useEffect(() => {
    if (focarPainel.current) {
      focarPainel.current = false;
      painelRef.current?.focus({ preventScroll: true });
    }
  }, [visita]);

  function aoTeclarAba(e: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const total = ABAS.length;
    let proximo: number;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        proximo = (indice + 1) % total;
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        proximo = (indice - 1 + total) % total;
        break;
      case 'Home':
        proximo = 0;
        break;
      case 'End':
        proximo = total - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    const alvo = ABAS[proximo];
    if (!alvo) return;
    if (alvo.id !== aba) ativar(alvo.id);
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
      tela = <Rodadas />;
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

  if (mostrarBoasVindas) {
    const reaberta = perfil.boasVindasConcluida;
    return (
      <PlataformaContexto.Provider value={plataforma}>
        <PerfilContexto.Provider value={valorPerfil}>
          <div className={reduzido ? 'sem-movimento' : undefined}>
            <Suspense
              fallback={
                <p className="app-carregando" role="status">
                  Carregando…
                </p>
              }
            >
              <BoasVindas
                perfil={perfil}
                preenchida={reaberta}
                aoConcluir={(novo) => {
                  atualizarPerfil(novo);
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
        </PerfilContexto.Provider>
      </PlataformaContexto.Provider>
    );
  }

  return (
    <PlataformaContexto.Provider value={plataforma}>
      <PerfilContexto.Provider value={valorPerfil}>
        <NavegacaoContexto.Provider value={irPara}>
          <div className={reduzido ? 'app sem-movimento' : 'app'}>
            <nav className="abas-coluna" aria-label="Benchmaxxing">
              <div className="logo">
                <LogoAgua tamanho="barra" />
              </div>
              <div className="abas" role="tablist" aria-orientation="vertical" aria-label="Telas">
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
                        if (!ativa) ativar(a.id);
                      }}
                      onKeyDown={(e) => aoTeclarAba(e, i)}
                    >
                      {a.rotulo}
                    </button>
                  );
                })}
              </div>
              <p className="versao">v{__VERSAO__} · beta</p>
            </nav>
            <main className="area-tela">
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
      </PerfilContexto.Provider>
    </PlataformaContexto.Provider>
  );
}
