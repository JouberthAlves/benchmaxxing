import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CampoNumero, CampoSelect, CampoTexto } from '../../components/Campo';
import { CHIPSETS, chipsetDaPlaca, TEXTO_PLACA_INTEL } from '../../domain/nota';
import { lerRam, placaDigitada, textosDaRam, type ErrosRam, type TextosRam } from '../../domain/pecas';
import type { Peca, SpecsPerfil, TipoDdr } from '../../domain/tipos';

/** Opções do Select de chipset (a lista da nota da placa-mãe, na ordem da tabela). */
const OPCOES_CHIPSET = CHIPSETS.map((c) => ({ valor: c.chipset, rotulo: c.chipset }));

/** O Select de chipset (Meu PC, quando o nome da placa não diz, e o "Trocar peça" da placa). */
export function CampoChipset({
  valor,
  aoMudar,
  dica,
  className,
}: {
  valor: string;
  aoMudar: (chipset: string) => void;
  dica?: string;
  className?: string;
}) {
  return (
    <CampoSelect
      className={className}
      rotulo="Chipset"
      valor={valor}
      aoMudar={aoMudar}
      opcoes={OPCOES_CHIPSET}
      placeholder="Escolha o chipset"
      dica={dica}
    />
  );
}

const OPCOES_DDR: readonly { valor: TipoDdr; rotulo: string }[] = [
  { valor: 'DDR4', rotulo: 'DDR4' },
  { valor: 'DDR5', rotulo: 'DDR5' },
];

/**
 * A memória digitada (v0.9.0: a RAM não vem da base; DDR4 e DDR5 têm nota). Total, velocidade,
 * pentes e tipo; nada é gravado com erro.
 */
export function EditarRam({
  id,
  atual,
  aoEscolher,
}: {
  id: string;
  atual: SpecsPerfil['ram'] | null;
  aoEscolher: (ram: SpecsPerfil['ram']) => void;
}) {
  const [textos, setTextos] = useState<TextosRam>(() => textosDaRam(atual));
  const [erros, setErros] = useState<ErrosRam>({});
  const [envios, setEnvios] = useState(0);

  // v0.13.0: depois de "Usar esta memória" com erro, o foco vai pro primeiro campo com erro.
  useEffect(() => {
    if (envios > 0) document.getElementById(id)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [envios, id]);

  function mudar(campo: keyof TextosRam, valor: string) {
    setTextos((t) => ({ ...t, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: undefined }));
  }

  function usar() {
    const lida = lerRam(textos);
    if ('erros' in lida) {
      setErros(lida.erros);
      setEnvios((n) => n + 1);
      return;
    }
    aoEscolher(lida.ram);
  }

  return (
    <div className="busca" id={id}>
      <div className="meupc-campos">
        <CampoNumero rotulo="Total" unidade="GB" valor={textos.gb} aoMudar={(v) => mudar('gb', v)} erro={erros.gb} erroAlerta />
        <CampoNumero
          rotulo="Velocidade"
          unidade="MT/s"
          valor={textos.mts}
          aoMudar={(v) => mudar('mts', v)}
          erro={erros.mts}
          erroAlerta
        />
        <CampoNumero rotulo="Pentes" valor={textos.pentes} aoMudar={(v) => mudar('pentes', v)} erro={erros.pentes} erroAlerta />
        <CampoSelect
          rotulo="Tipo"
          valor={textos.ddr}
          aoMudar={(v) => mudar('ddr', v === 'DDR5' ? 'DDR5' : 'DDR4')}
          opcoes={OPCOES_DDR}
        />
      </div>
      <div className="botoes">
        <Button type="button" variant="outline" size="sm" onClick={usar}>
          Usar esta memória
        </Button>
      </div>
    </div>
  );
}

/**
 * A placa-mãe digitada (v0.9.0: ela vale pelo chipset). O modelo é opcional; o chipset vem
 * escolhido do nome quando ele diz ("B550M-A PRO" → B550). v1.0.0: com processador Intel, só o
 * modelo (a lista de chipsets é só AMD; a nota da placa ainda não cobre os Intel).
 */
export function EditarPlaca({
  id,
  atual,
  aoEscolher,
  intel = false,
}: {
  id: string;
  atual: Peca | null;
  aoEscolher: (placa: Peca) => void;
  intel?: boolean;
}) {
  const [nome, setNome] = useState(atual?.nome ?? '');
  const [chipset, setChipset] = useState<string>(() => chipsetDaPlaca(atual) ?? '');
  const doNome = nome.trim() ? chipsetDaPlaca({ tipo: 'placa', nome, detalhes: {} }) : null;

  return (
    <div className="busca" id={id}>
      <div className="meupc-campos">
        <CampoTexto
          rotulo="Modelo da placa"
          valor={nome}
          aoMudar={(v) => {
            setNome(v);
            const achado = v.trim() ? chipsetDaPlaca({ tipo: 'placa', nome: v, detalhes: {} }) : null;
            if (achado) setChipset(achado);
          }}
          placeholder={intel ? 'Ex.: PRIME B460M-A' : 'Ex.: B550M-A PRO'}
          dica={intel ? TEXTO_PLACA_INTEL : 'Opcional.'}
        />
        {intel ? null : (
          <CampoChipset
            valor={chipset}
            aoMudar={setChipset}
            dica={doNome ? `O nome diz ${doNome}.` : 'Está na caixa ou no site da placa.'}
          />
        )}
      </div>
      <div className="botoes">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={intel ? !nome.trim() : !chipset && !nome.trim()}
          onClick={() => aoEscolher(intel ? { tipo: 'placa', nome: nome.trim(), detalhes: {} } : placaDigitada(nome, chipset || null))}
        >
          Usar esta placa
        </Button>
      </div>
    </div>
  );
}
