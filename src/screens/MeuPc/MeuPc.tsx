import { useEffect, useState } from 'react';
import { useEstadoGuardado } from '../../estadoGuardado';
import { CampoNumero, CampoSelect } from '../../components/Campo';
import { Button } from '@/components/ui/button';
import { Painel } from '../../components/Painel';
import { CERTIFICACOES, specsExemplo, type PecaBase } from '../../data/exemplo';
import { fmt } from '../../domain/formato';
import type { Specs, TipoPeca } from '../../domain/tipos';
import { usePlataforma } from '../../platform/plataforma';
import { BuscaPeca } from './BuscaPeca';
import './MeuPc.css';

interface ItemPc {
  chave: string;
  tipo: TipoPeca;
  rotulo: string;
  nome: string;
  detalhe: string;
}

function itensDe(s: Specs): ItemPc[] {
  const porModulo = s.ram.modulos > 0 ? s.ram.gb / s.ram.modulos : s.ram.gb;
  return [
    { chave: 'cpu', tipo: 'cpu', rotulo: 'CPU', nome: s.cpu.nome, detalhe: Object.values(s.cpu.detalhes).join(' · ') },
    { chave: 'gpu', tipo: 'gpu', rotulo: 'GPU', nome: s.gpu.nome, detalhe: Object.values(s.gpu.detalhes).join(' · ') },
    {
      chave: 'placa',
      tipo: 'placa',
      rotulo: 'Placa-mãe',
      nome: s.placa.nome,
      detalhe: Object.values(s.placa.detalhes).join(' · '),
    },
    {
      chave: 'ram',
      tipo: 'ram',
      rotulo: 'RAM',
      nome: `${s.ram.modulos}×${fmt(porModulo)} GB ${s.ram.ddr} ${s.ram.mhz} MHz`,
      detalhe: s.ram.modulos >= 2 ? 'Dual channel' : 'Single channel',
    },
    ...s.armazenamento.map((a, i) => ({
      chave: `armazenamento-${i}`,
      tipo: 'armazenamento' as const,
      rotulo: 'Armazenamento',
      nome: a.nome,
      detalhe: a.tipo,
    })),
  ];
}

export function MeuPc() {
  const plataforma = usePlataforma();
  const [specs, setSpecs] = useState<Specs | null>(null);
  const [lidasDoPc, setLidasDoPc] = useState(false);
  const [trocas, setTrocas] = useEstadoGuardado<Record<string, PecaBase>>('meupc.trocas', {});
  const [aberta, setAberta] = useState<string | null>(null);
  const [watts, setWatts] = useEstadoGuardado('meupc.watts', '');
  const [certificacao, setCertificacao] = useEstadoGuardado('meupc.certificacao', '');

  useEffect(() => {
    let vivo = true;
    void plataforma.lerSpecsDoPc().then((lidas) => {
      if (!vivo) return;
      const s = lidas ?? specsExemplo;
      setSpecs(s);
      setLidasDoPc(lidas !== null);
      setWatts((w) => w || String(s.fonte.watts));
      setCertificacao((c) => c || s.fonte.certificacao);
    });
    return () => {
      vivo = false;
    };
  }, [plataforma, setWatts, setCertificacao]);

  function trocar(chave: string, peca: PecaBase) {
    if (chave === 'fonte') {
      if (peca.watts) setWatts(String(peca.watts));
      if (peca.certificacao) setCertificacao(peca.certificacao);
    } else {
      setTrocas((t) => ({ ...t, [chave]: peca }));
    }
    setAberta(null);
  }

  const itens = specs ? itensDe(specs) : [];
  const nomeFonte = `${watts || '—'} W, ${certificacao}`;

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Meu PC</h1>
          <p className="tela-sub">
            {lidasDoPc
              ? 'Specs lidas do seu PC.'
              : 'No app de desktop as specs são lidas sozinhas. No navegador, aparece um PC de exemplo.'}
          </p>
        </div>
        <p className="meupc-ddr4">Por enquanto só DDR4.</p>
      </div>

      <Painel titulo="Peças" exemplo={!lidasDoPc}>
        {specs === null ? (
          <p className="mudo" role="status">
            Lendo as specs…
          </p>
        ) : (
          <ul className="meupc-lista">
            {itens.map((item) => {
              const troca = trocas[item.chave];
              const nome = troca?.nome ?? item.nome;
              const detalhe = troca?.detalhe ?? item.detalhe;
              const idBusca = `busca-${item.chave}`;
              return (
                <li key={item.chave} className="meupc-item">
                  <div className="meupc-linha">
                    <span className="meupc-rotulo">{item.rotulo}</span>
                    <span className="meupc-peca">
                      <span className="meupc-nome">
                        {nome}
                        {troca ? <span className="etiqueta etiqueta--mudo">trocada</span> : null}
                      </span>
                      <span className="meupc-detalhe">{detalhe}</span>
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-expanded={aberta === item.chave}
                      aria-controls={aberta === item.chave ? idBusca : undefined}
                      onClick={() => setAberta(aberta === item.chave ? null : item.chave)}
                    >
                      Trocar peça
                    </Button>
                  </div>
                  {aberta === item.chave ? (
                    <BuscaPeca
                      id={idBusca}
                      tipo={item.tipo}
                      rotuloTipo={item.rotulo}
                      nomeAtual={nome}
                      aoEscolher={(p) => trocar(item.chave, p)}
                    />
                  ) : null}
                </li>
              );
            })}

            <li className="meupc-item">
              <div className="meupc-linha">
                <span className="meupc-rotulo">Fonte</span>
                <span className="meupc-peca">
                  <span className="meupc-nome">{nomeFonte}</span>
                  <span className="meupc-detalhe">Edite os watts e a certificação se não bater com a sua.</span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={aberta === 'fonte'}
                  aria-controls={aberta === 'fonte' ? 'busca-fonte' : undefined}
                  onClick={() => setAberta(aberta === 'fonte' ? null : 'fonte')}
                >
                  Trocar peça
                </Button>
              </div>
              <div className="meupc-fonte-campos">
                <CampoNumero rotulo="Watts" unidade="W" valor={watts} aoMudar={setWatts} />
                <CampoSelect
                  rotulo="Certificação"
                  valor={certificacao}
                  aoMudar={setCertificacao}
                  opcoes={CERTIFICACOES.map((c) => ({ valor: c, rotulo: c }))}
                />
              </div>
              {aberta === 'fonte' ? (
                <BuscaPeca
                  id="busca-fonte"
                  tipo="fonte"
                  rotuloTipo="Fonte"
                  nomeAtual={nomeFonte}
                  aoEscolher={(p) => trocar('fonte', p)}
                />
              ) : null}
            </li>
          </ul>
        )}
      </Painel>
    </div>
  );
}
