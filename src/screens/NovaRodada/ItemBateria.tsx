import { useId, useState, type FormEvent } from 'react';
import { lerNumero } from '../../domain/formato';
import { CampoNumero, CampoSelect } from '../../components/Campo';
import type { ItemBateria } from './bateria';

export type Estado = 'pendente' | 'importado' | 'digitado';

export interface EstadoItem {
  estado: Estado;
  arquivo?: string;
  valores?: Record<string, string>;
}

interface Props {
  item: ItemBateria;
  estado: EstadoItem;
  notaSemImportar: string;
  aoArquivo: (arquivo: File) => void;
  aoDigitar: (valores: Record<string, string>) => void;
}

const ROTULO_ESTADO: Record<Estado, string> = {
  pendente: 'pendente',
  importado: 'importado (exemplo)',
  digitado: 'digitado',
};

export function ItemBateriaView({ item, estado, notaSemImportar, aoArquivo, aoDigitar }: Props) {
  const idForm = useId();
  const [aberto, setAberto] = useState(false);

  return (
    <li className="bench">
      <div className="bench-cab">
        <div className="bench-texto">
          <h3 className="bench-nome">
            {item.nome}
            {item.foraDaNota ? <span className="etiqueta etiqueta--mudo">opcional, fora da nota</span> : null}
          </h3>
          <p className="bench-mede">{item.mede}</p>
        </div>
        <p className="bench-estado">
          <span className="sr-only">Estado: </span>
          <span className={`etiqueta ${estado.estado === 'pendente' ? 'etiqueta--mudo' : 'etiqueta--ok'}`}>
            {ROTULO_ESTADO[estado.estado]}
          </span>
          {estado.estado === 'importado' && estado.arquivo ? (
            <span className="bench-arquivo">{estado.arquivo}</span>
          ) : null}
        </p>
      </div>

      <div className="bench-acoes">
        {item.importa ? (
          <ZonaSoltar rotulo={item.importa.rotulo} aceita={item.importa.aceita} aoArquivo={aoArquivo} />
        ) : (
          <p className="bench-sem-importar">{notaSemImportar}</p>
        )}
        <button
          type="button"
          className="botao"
          aria-expanded={aberto}
          aria-controls={aberto ? idForm : undefined}
          onClick={() => setAberto((a) => !a)}
        >
          Digitar resultado
        </button>
      </div>

      {aberto ? (
        <FormularioBench
          id={idForm}
          item={item}
          iniciais={estado.valores}
          aoSalvar={(v) => {
            aoDigitar(v);
            setAberto(false);
          }}
          aoCancelar={() => setAberto(false)}
        />
      ) : null}
    </li>
  );
}

function ZonaSoltar({
  rotulo,
  aceita,
  aoArquivo,
}: {
  rotulo: string;
  aceita: string;
  aoArquivo: (arquivo: File) => void;
}) {
  const id = useId();
  const [sobre, setSobre] = useState(false);

  return (
    <label
      htmlFor={id}
      className={sobre ? 'soltar soltar--sobre' : 'soltar'}
      onDragOver={(e) => {
        e.preventDefault();
        setSobre(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        const arquivo = e.dataTransfer.files[0];
        if (arquivo) aoArquivo(arquivo);
      }}
    >
      <span>Solte o arquivo aqui ou clique pra escolher</span>
      <span className="soltar-formato">{rotulo}</span>
      <input
        id={id}
        type="file"
        accept={aceita}
        className="sr-only"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          if (arquivo) aoArquivo(arquivo);
          e.target.value = '';
        }}
      />
    </label>
  );
}

function FormularioBench({
  id,
  item,
  iniciais,
  aoSalvar,
  aoCancelar,
}: {
  id: string;
  item: ItemBateria;
  iniciais?: Record<string, string>;
  aoSalvar: (valores: Record<string, string>) => void;
  aoCancelar: () => void;
}) {
  const [valores, setValores] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const c of item.campos) {
      v[c.chave] = iniciais?.[c.chave] ?? (c.tipo === 'select' ? (c.padrao ?? c.opcoes?.[0] ?? '') : '');
    }
    return v;
  });
  const [tentou, setTentou] = useState(false);
  const faltando = item.campos.filter((c) => (c.tipo === 'select' ? !valores[c.chave] : lerNumero(valores[c.chave] ?? '') === null));

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTentou(true);
    if (faltando.length === 0) aoSalvar(valores);
  }

  function mudar(chave: string, valor: string) {
    setValores((v) => ({ ...v, [chave]: valor }));
  }

  return (
    <form id={id} className="bench-form" onSubmit={enviar} noValidate aria-label={`Resultado do ${item.nome}`}>
      <div className="bench-form-campos">
        {item.campos.map((c) =>
          c.tipo === 'select' ? (
            <CampoSelect
              key={c.chave}
              rotulo={c.rotulo}
              valor={valores[c.chave] ?? ''}
              aoMudar={(v) => mudar(c.chave, v)}
              opcoes={(c.opcoes ?? []).map((o) => ({ valor: o, rotulo: o }))}
            />
          ) : (
            <CampoNumero
              key={c.chave}
              rotulo={c.rotulo}
              unidade={c.unidade}
              valor={valores[c.chave] ?? ''}
              aoMudar={(v) => mudar(c.chave, v)}
              erro={tentou && !valores[c.chave] ? 'Preencha este campo.' : undefined}
            />
          ),
        )}
      </div>
      {tentou && faltando.length > 0 ? (
        <p className="campo-erro" role="alert">
          Faltam {faltando.length} {faltando.length === 1 ? 'campo' : 'campos'} para salvar.
        </p>
      ) : null}
      <div className="botoes">
        <button type="submit" className="botao botao--primario">
          Salvar resultado
        </button>
        <button type="button" className="botao" onClick={aoCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
