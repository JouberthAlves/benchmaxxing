import { useId, useState, type FormEvent } from 'react';
import { lerNumero } from '../../domain/formato';
import { Button } from '@/components/ui/button';
import { CampoNumero, CampoTexto } from '../../components/Campo';
import { NOTA_ARQUIVO_GUARDADO, rotuloEstado, type CampoBench, type Estado, type ItemBateria } from './bateria';

export interface EstadoItem {
  estado: Estado;
  arquivo?: string;
  valores?: Record<string, string>;
}

interface Props {
  item: ItemBateria;
  estado: EstadoItem;
  notaSemImportar: string;
  /** Navegador: o arquivo não é guardado ("importado (exemplo)"). */
  arquivoDeExemplo: boolean;
  /** "Versão do programa" (opcional, v0.7.0). */
  versao: string;
  aoMudarVersao: (versao: string) => void;
  aoArquivo: (arquivo: File) => void;
  aoDigitar: (valores: Record<string, string>) => void;
}

export function ItemBateriaView({
  item,
  estado,
  notaSemImportar,
  arquivoDeExemplo,
  versao,
  aoMudarVersao,
  aoArquivo,
  aoDigitar,
}: Props) {
  const idForm = useId();
  const [aberto, setAberto] = useState(false);

  return (
    <li className="bench">
      <div className="bench-cab">
        <div className="bench-texto">
          <h3 className="bench-nome">{item.nome}</h3>
          <p className="bench-mede">{item.mede}</p>
        </div>
        <p className="bench-estado">
          <span className="sr-only">Estado: </span>
          <span className={`etiqueta ${estado.estado === 'pendente' ? 'etiqueta--mudo' : 'etiqueta--ok'}`}>
            {rotuloEstado(estado.estado, arquivoDeExemplo)}
          </span>
          {estado.arquivo ? <span className="bench-arquivo">{estado.arquivo}</span> : null}
        </p>
      </div>
      {estado.estado === 'importado' && !arquivoDeExemplo ? (
        <p className="mudo bench-nota-arquivo">{NOTA_ARQUIVO_GUARDADO}</p>
      ) : null}

      <div className="bench-acoes">
        {item.importa ? (
          <ZonaSoltar rotulo={item.importa.rotulo} aceita={item.importa.aceita} aoArquivo={aoArquivo} />
        ) : (
          <p className="bench-sem-importar">{notaSemImportar}</p>
        )}
        <Button
          type="button"
          variant="outline"
          aria-expanded={aberto}
          aria-controls={aberto ? idForm : undefined}
          onClick={() => setAberto((a) => !a)}
        >
          Digitar resultado
        </Button>
      </div>

      {aberto ? (
        <FormularioBench
          id={idForm}
          nome={item.nome}
          campos={item.campos}
          iniciais={estado.valores}
          aoSalvar={(v) => {
            aoDigitar(v);
            setAberto(false);
          }}
          aoCancelar={() => setAberto(false)}
        />
      ) : null}

      {estado.estado !== 'pendente' ? (
        <CampoTexto
          className="bench-versao"
          rotulo="Versão do programa"
          valor={versao}
          aoMudar={aoMudarVersao}
          maxLength={40}
          placeholder="Ex.: 2.0.27"
          dica="Opcional. Ajuda a comparar rodadas feitas com versões diferentes."
        />
      ) : null}
    </li>
  );
}

/** Área de soltar arquivo (bateria e jogos acompanhados). No navegador só marca "importado (exemplo)". */
export function ZonaSoltar({
  rotulo,
  aceita,
  aoArquivo,
  texto = 'Solte o arquivo aqui ou clique pra escolher',
}: {
  rotulo: string;
  aceita: string;
  aoArquivo: (arquivo: File) => void;
  texto?: string;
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
      <span>{texto}</span>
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

/**
 * Formulário de "Digitar resultado": números com a validação de CampoNumero. `conferir` (jogos)
 * olha os valores enquanto a pessoa digita e, se achar problema, avisa e não deixa salvar.
 */
export function FormularioBench({
  id,
  nome,
  campos,
  iniciais,
  aoSalvar,
  aoCancelar,
  conferir,
}: {
  id: string;
  nome: string;
  campos: readonly CampoBench[];
  iniciais?: Record<string, string>;
  aoSalvar: (valores: Record<string, string>) => void;
  aoCancelar: () => void;
  conferir?: (valores: Record<string, number | null>) => string | undefined;
}) {
  const [valores, setValores] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const c of campos) v[c.chave] = iniciais?.[c.chave] ?? '';
    return v;
  });
  const [tentou, setTentou] = useState(false);
  const numeros: Record<string, number | null> = {};
  for (const c of campos) numeros[c.chave] = lerNumero(valores[c.chave] ?? '');
  const faltando = campos.filter((c) => numeros[c.chave] === null);
  const problema = conferir?.(numeros);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTentou(true);
    if (faltando.length === 0 && !problema) aoSalvar(valores);
  }

  function mudar(chave: string, valor: string) {
    setValores((v) => ({ ...v, [chave]: valor }));
  }

  return (
    <form id={id} className="bench-form" onSubmit={enviar} noValidate aria-label={`Resultado do ${nome}`}>
      <div className="bench-form-campos">
        {campos.map((c) => (
          <CampoNumero
            key={c.chave}
            rotulo={
              c.dica ? (
                <>
                  <span title={`${c.rotulo}: ${c.dica}`}>{c.rotulo}</span>
                  <span className="sr-only">: {c.dica}</span>
                </>
              ) : (
                c.rotulo
              )
            }
            unidade={c.unidade}
            valor={valores[c.chave] ?? ''}
            aoMudar={(v) => mudar(c.chave, v)}
            erro={tentou && !valores[c.chave] ? 'Preencha este campo.' : undefined}
          />
        ))}
      </div>
      {problema ? (
        <p className="campo-erro" role="alert">
          {problema}
        </p>
      ) : null}
      {tentou && faltando.length > 0 ? (
        <p className="campo-erro" role="alert">
          Faltam {faltando.length} {faltando.length === 1 ? 'campo' : 'campos'} para salvar.
        </p>
      ) : null}
      <div className="botoes">
        <Button type="submit">Salvar resultado</Button>
        <Button type="button" variant="outline" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
