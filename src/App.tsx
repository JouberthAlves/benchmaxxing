import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { usePrefereMenosMovimento } from './components/movimento';
import { NavegacaoContexto, type Aba, type ParametrosNav } from './navegacao';
import { criarPlataformaNavegador } from './platform/navegador';
import { PlataformaContexto } from './platform/plataforma';
import { Comparar } from './screens/Comparar/Comparar';
import { FpsEstimado } from './screens/FpsEstimado/FpsEstimado';
import { MeuPc } from './screens/MeuPc/MeuPc';
import { Nota } from './screens/Nota/Nota';
import { NovaRodada } from './screens/NovaRodada/NovaRodada';
import { Ranking } from './screens/Ranking/Ranking';
import { Rodadas } from './screens/Rodadas/Rodadas';
import iconeLogo from './assets/benchmaxxing-icon-escuro.svg';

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
  const plataforma = useMemo(() => criarPlataformaNavegador(), []);
  const reduzido = usePrefereMenosMovimento();
  const [aba, setAba] = useState<Aba>('ranking');
  const [parametros, setParametros] = useState<ParametrosNav>({});
  const [visita, setVisita] = useState(0);
  const [iniciais, setIniciais] = useState('JBA');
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
      tela = <Ranking iniciais={iniciais} aoConfirmarIniciais={setIniciais} />;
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

  return (
    <PlataformaContexto.Provider value={plataforma}>
      <NavegacaoContexto.Provider value={irPara}>
        <div className={reduzido ? 'app sem-movimento' : 'app'}>
          <nav className="abas-coluna" aria-label="Benchmaxxing">
            <div className="logo">
              <img className="logo-icone" src={iconeLogo} alt="" width={30} height={30} />
              <span className="logo-nome">
                Bench<span className="logo-maxx">maxx</span>ing
              </span>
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
              {tela}
            </div>
          </main>
        </div>
      </NavegacaoContexto.Provider>
    </PlataformaContexto.Provider>
  );
}
