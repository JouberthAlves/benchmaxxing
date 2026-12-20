import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CampoNumero, CampoSelect, CampoTexto } from '../../components/Campo';
import {
  chipsetDaPlaca,
  chipsetParaOSelect,
  gruposDoSelectDeChipset,
  linhaDoChipset,
  type MarcaChipset,
} from '../../domain/nota';
import { dicaDoDdr, lerRam, placaDigitada, textosDaRam, type ErrosRam, type TextosRam } from '../../domain/pecas';
import type { Peca, SpecsPerfil, TipoDdr } from '../../domain/tipos';

/**
 * Opções do Select de chipset (a lista da nota da placa-mãe, na ordem da tabela). v1.1.0: só os da marca
 * do processador; sem marca conhecida, as duas, agrupadas (AMD primeiro).
 */
function opcoesChipset(marca: MarcaChipset | null | undefined): { valor: string; rotulo: string; grupo?: string }[] {
  const grupos = gruposDoSelectDeChipset(marca);
  return grupos.flatMap((g) =>
    g.chipsets.map((c) => ({ valor: c.chipset, rotulo: c.chipset, ...(grupos.length > 1 ? { grupo: g.marca } : {}) })),
  );
}

/** O Select de chipset (Meu PC, quando o nome da placa não diz, e o "Trocar peça" da placa). */
export function CampoChipset({
  valor,
  aoMudar,
  dica,
  className,
  marca,
}: {
  valor: string;
  aoMudar: (chipset: string) => void;
  dica?: string;
  className?: string;
  /** v1.1.0: a marca do processador (o Select mostra só os chipsets dela; sem marca, os AMD e os Intel). */
  marca?: MarcaChipset | null;
}) {
  return (
    <CampoSelect
      className={className}
      rotulo="Chipset"
      valor={valor}
      aoMudar={aoMudar}
      opcoes={opcoesChipset(marca)}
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
 * pentes e tipo; nada é gravado com erro. v1.2.0: com o processador num soquete de um tipo só (AM5 e
 * LGA1851 = DDR5), o tipo começa nele e o outro ganha a dica "Este processador só usa DDR5.".
 */
export function EditarRam({
  id,
  atual,
  aoEscolher,
  ddrDaPlataforma = null,
}: {
  id: string;
  atual: SpecsPerfil['ram'] | null;
  aoEscolher: (ram: SpecsPerfil['ram']) => void;
  /** v1.2.0: o tipo que o processador aceita (`ddrDaPlataforma` do domínio), ou null quando aceita os dois. */
  ddrDaPlataforma?: TipoDdr | null;
}) {
  const [textos, setTextos] = useState<TextosRam>(() => textosDaRam(atual, ddrDaPlataforma));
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
          dica={dicaDoDdr(textos.ddr, ddrDaPlataforma)}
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
 * escolhido do nome quando ele diz ("B550M-A PRO" → B550). v1.1.0: também nos PCs Intel ("PRIME
 * B760M-A" → B760), com o Select só com os chipsets da marca do processador. Sem marca conhecida, o
 * Select tem as duas marcas, o chipset salvo fica e não há dica de "outra marca".
 */
export function EditarPlaca({
  id,
  atual,
  aoEscolher,
  marca = null,
}: {
  id: string;
  atual: Peca | null;
  aoEscolher: (placa: Peca) => void;
  /** v1.1.0: a marca do processador (sem marca, o Select mostra os AMD e os Intel). */
  marca?: MarcaChipset | null;
}) {
  const daMarca = (c: string | null): string | null => chipsetParaOSelect(c, marca);
  const [nome, setNome] = useState(atual?.nome ?? '');
  const [chipset, setChipset] = useState<string>(() => daMarca(chipsetDaPlaca(atual, marca)) ?? '');
  const doNome = nome.trim() ? chipsetDaPlaca({ tipo: 'placa', nome, detalhes: {} }) : null;
  const outraMarca = marca && doNome && !daMarca(doNome) ? linhaDoChipset(doNome)?.marca : undefined;

  return (
    <div className="busca" id={id}>
      <div className="meupc-campos">
        <CampoTexto
          rotulo="Modelo da placa"
          valor={nome}
          aoMudar={(v) => {
            setNome(v);
            const achado = v.trim() ? daMarca(chipsetDaPlaca({ tipo: 'placa', nome: v, detalhes: {} })) : null;
            if (achado) setChipset(achado);
          }}
          placeholder={marca === 'Intel' ? 'Ex.: PRIME B760M-A' : 'Ex.: B550M-A PRO'}
          dica="Opcional."
        />
        <CampoChipset
          valor={chipset}
          aoMudar={setChipset}
          marca={marca}
          dica={
            outraMarca
              ? `O nome diz ${doNome}, que é de placa ${outraMarca}: não combina com o processador.`
              : doNome
                ? `O nome diz ${doNome}.`
                : 'Está na caixa ou no site da placa.'
          }
        />
      </div>
      <div className="botoes">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!chipset && !nome.trim()}
          onClick={() => aoEscolher(placaDigitada(nome, chipset || null))}
        >
          Usar esta placa
        </Button>
      </div>
    </div>
  );
}
