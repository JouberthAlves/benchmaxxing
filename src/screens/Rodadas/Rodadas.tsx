import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Painel } from '../../components/Painel';
import { nomeCurto, notaDaRodada } from '../../data/derivados';
import { testesFaltando } from '../../data/exemplo';
import { fmt, fmtData } from '../../domain/formato';
import type { Condicoes, Rodada } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePlataforma } from '../../platform/plataforma';
import './Rodadas.css';

function resumoCondicoes(c: Condicoes): string {
  return [
    c.gabineteFechado ? 'gabinete fechado' : 'gabinete aberto',
    `plano ${c.planoEnergia}`,
    `driver ${c.versaoDriverGpu}`,
    `BIOS ${c.perfilBios}`,
    c.ambienteC !== undefined ? `${c.ambienteC} °C no ambiente` : null,
    c.programasFechados ? 'programas fechados' : 'programas abertos',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function Rodadas() {
  const plataforma = usePlataforma();
  const irPara = useIrPara();
  const [rodadas, setRodadas] = useState<Rodada[] | null>(null);
  const [comparando, setComparando] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void plataforma.listarRodadas().then((lista) => {
      if (vivo) setRodadas([...lista].sort((a, b) => a.data.localeCompare(b.data)));
    });
    return () => {
      vivo = false;
    };
  }, [plataforma]);

  function comparar(atual: Rodada, outra: Rodada) {
    const [antes, depois] = atual.data <= outra.data ? [atual, outra] : [outra, atual];
    irPara('comparar', { compararA: antes.id, compararB: depois.id });
  }

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Rodadas</h1>
          <p className="tela-sub">O histórico de todas as rodadas de benchmark do seu PC.</p>
        </div>
        <Button type="button" onClick={() => irPara('nova-rodada')}>
          Nova rodada
        </Button>
      </div>

      <Painel titulo="Histórico" exemplo>
        {rodadas === null ? (
          <p className="mudo" role="status">
            Carregando as rodadas…
          </p>
        ) : (
          <ul className="rodadas-lista">
            {rodadas.map((r) => {
              const nota = notaDaRodada(r.id);
              const faltam = testesFaltando[r.id] ?? [];
              const outras = rodadas.filter((o) => o.id !== r.id);
              const idOpcoes = `comparar-${r.id}`;
              return (
                <li key={r.id} className="rodada">
                  <div className="rodada-linha">
                    <div className="rodada-texto">
                      <h3 className="rodada-nome">{r.nome}</h3>
                      <p className="rodada-meta">
                        <span>{fmtData(r.data)}</span>
                        <span className={`etiqueta ${r.completa ? 'etiqueta--ok' : 'etiqueta--aviso'}`}>
                          {r.completa ? 'completa' : 'incompleta'}
                        </span>
                        {!r.completa && faltam.length ? (
                          <span className="cor-aviso rodada-falta">falta {faltam.join(', ')}</span>
                        ) : null}
                      </p>
                      <p className="rodada-condicoes">{resumoCondicoes(r.condicoes)}</p>
                    </div>
                    <p className="rodada-nota">
                      <span className="rodada-nota-num">{nota === null ? '—' : fmt(nota)}</span>
                      <span className="rodada-nota-rotulo">nota</span>
                    </p>
                  </div>
                  <div className="botoes">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => irPara('nota', { rodadaId: r.id })}
                    >
                      Ver nota
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-expanded={comparando === r.id}
                      aria-controls={comparando === r.id ? idOpcoes : undefined}
                      onClick={() => setComparando(comparando === r.id ? null : r.id)}
                      disabled={outras.length === 0}
                    >
                      Comparar com…
                    </Button>
                  </div>
                  {comparando === r.id ? (
                    <div className="rodada-comparar" id={idOpcoes}>
                      <p className="mudo">Comparar {nomeCurto(r).toLowerCase()} com:</p>
                      <div className="botoes">
                        {outras.map((o) => (
                          <Button key={o.id} type="button" variant="outline" size="sm" onClick={() => comparar(r, o)}>
                            {o.nome}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Painel>
    </div>
  );
}
