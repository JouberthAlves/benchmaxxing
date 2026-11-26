import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { fmt, lerNumero } from '../../domain/formato';
import type { EstadoTeste } from '../../domain/rodada';
import { Button } from '@/components/ui/button';
import { CampoNumero, CampoTexto } from '../../components/Campo';
import { ComoPegarArquivo } from '../../tutoriais/Tutorial';
import { NUMEROS_LIDOS, rotuloEstado, type CampoBench, type ItemBateria } from './bateria';
import { correcoes, valoresParaEditar } from './numerosLidos';

/**
 * Estado de um teste da bateria na Nova rodada. v0.8.0: o que veio do arquivo (`importados`, e a
 * série e os trechos do HWiNFO), os avisos da leitura e o erro, quando o arquivo não deu pra ler.
 */
export interface EstadoItem extends EstadoTeste {
  avisos?: string[];
  erro?: string;
  /** HWiNFO: hora da 1ª linha do log (o início da rodada pro aviso do FurMark). */
  inicioLog?: string;
  /** FurMark 2: data e hora do teste lido (o aviso de teste antigo é montado na hora de mostrar). */
  dataTeste?: string;
  /** HWiNFO (Parte 2): os trechos foram conferidos e confirmados à mão. */
  trechosConfirmados?: boolean;
}

interface Props {
  item: ItemBateria;
  estado: EstadoItem;
  /** Navegador: os números são lidos, mas o original não fica guardado. */
  arquivoDeExemplo: boolean;
  /** Lendo o arquivo solto agora. */
  lendo: boolean;
  /** "Versão do programa" (opcional, v0.7.0). */
  versao: string;
  aoMudarVersao: (versao: string) => void;
  aoArquivo: (arquivo: File) => void;
  /** Digitado do zero, ou a correção dos números importados ("Editar números"). */
  aoDigitar: (valores: Record<string, string>) => void;
  /** v0.8.0: a pasta do log escolhida na Preparar (pros caminhos do "Como pegar o arquivo"). */
  pastaLog?: string;
  /** v0.8.0: o "Como pegar o arquivo" abre sozinho (o item ficou pendente depois da procura do app). */
  abrirComoPegar?: boolean;
  /** v0.8.0: botões a mais na linha das ações (HWiNFO: "Marcar início da bateria"). */
  acoesExtras?: ReactNode;
  /** v0.8.0: embaixo dos números lidos (HWiNFO: a conferência dos trechos). */
  depoisDosLidos?: ReactNode;
  /** v0.8.0: o campo da versão com outro nome (CPU-Z: a versão do benchmark) e a dica dele. */
  rotuloVersao?: string;
  placeholderVersao?: string;
  dicaVersao?: string;
}

/** Número lido do arquivo, como aparece embaixo do item. */
function mostrarLido(campo: CampoBench, v: number): string {
  if (campo.chave === 'estrangulou') return v ? 'houve' : 'não houve';
  const casas = Math.abs(v) < 100 && !Number.isInteger(v) ? 1 : 0;
  const texto = casas ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v) : fmt(v);
  return campo.unidade ? `${texto} ${campo.unidade}` : texto;
}

/** Números lidos (com as correções por cima) embaixo do item importado. */
function NumerosLidos({ item, estado }: { item: ItemBateria; estado: EstadoItem }) {
  const campos = NUMEROS_LIDOS[item.id] ?? item.campos;
  const valores: Record<string, number> = { ...(estado.importados ?? {}) };
  for (const [chave, texto] of Object.entries(estado.valores ?? {})) {
    const n = lerNumero(texto);
    if (n !== null) valores[chave] = n;
  }
  const lidos = campos.filter((c) => valores[c.chave] !== undefined);
  if (lidos.length === 0) return <p className="mudo bench-lidos-vazio">Nenhum número saiu deste arquivo.</p>;
  return (
    <dl className="bench-lidos" aria-label={`Números lidos do ${item.nome}`}>
      {lidos.map((c) => (
        <div key={c.chave} className="bench-lido">
          <dt>{c.rotulo}</dt>
          <dd className="num">
            {mostrarLido(c, valores[c.chave] as number)}
            {estado.valores?.[c.chave] !== undefined ? <span className="bench-lido-editado"> (editado)</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Avisos da leitura e o erro, embaixo do item ou do jogo. */
export function MensagensLeitura({ avisos, erro }: { avisos?: readonly string[]; erro?: string }) {
  return (
    <>
      {erro ? (
        <p className="campo-erro bench-erro" role="alert">
          {erro}
        </p>
      ) : null}
      {avisos && avisos.length > 0 ? (
        <ul className="bench-avisos">
          {avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** Exemplo do campo "Versão do programa" no formato que cada programa mostra (versões deste PC em 2026-11-26). */
const EXEMPLO_VERSAO: Partial<Record<ItemBateria['id'], string>> = {
  hwinfo: '8.60',
  furmark2: '2.11.0.4',
  crystaldiskmark: '9.0.3',
};

export function ItemBateriaView({
  item,
  estado,
  arquivoDeExemplo,
  lendo,
  versao,
  aoMudarVersao,
  aoArquivo,
  aoDigitar,
  pastaLog,
  abrirComoPegar = false,
  acoesExtras,
  depoisDosLidos,
  rotuloVersao = 'Versão do programa',
  placeholderVersao = `Ex.: ${EXEMPLO_VERSAO[item.id] ?? '1.0'}`,
  dicaVersao = 'Opcional. Ajuda a comparar rodadas feitas com versões diferentes.',
}: Props) {
  const idForm = useId();
  const [aberto, setAberto] = useState(false);
  const importado = estado.estado === 'importado';
  const editado = importado && Object.keys(estado.valores ?? {}).length > 0;
  const chaves = item.campos.map((c) => c.chave);
  // "Editar números" de um importado: obrigatório só o que veio do arquivo (o HWiNFO sem o trecho do
  // FurMark 2 não tem a temperatura da GPU, e ninguém precisa inventar uma pra corrigir a da CPU).
  const exigidos = importado ? chaves.filter((c) => estado.importados?.[c] !== undefined) : undefined;

  return (
    <li className="bench" data-estado={estado.estado}>
      <div className="bench-cab">
        <div className="bench-texto">
          {/* tabIndex -1: recebe o foco quando o cartão dos arquivos achados fecha. */}
          <h3 className="bench-nome" tabIndex={-1}>
            {item.nome}
          </h3>
          <p className="bench-mede">{item.mede}</p>
        </div>
        <p className="bench-estado">
          <span className="sr-only">Estado: </span>
          <span className={`etiqueta ${estado.estado === 'pendente' ? 'etiqueta--mudo' : 'etiqueta--ok'}`}>
            {lendo ? 'lendo…' : rotuloEstado(estado.estado, editado)}
          </span>
          {estado.arquivo ? <span className="bench-arquivo">{estado.arquivo}</span> : null}
        </p>
      </div>

      {importado ? <NumerosLidos item={item} estado={estado} /> : null}
      {depoisDosLidos}
      <MensagensLeitura avisos={importado ? estado.avisos : undefined} erro={estado.erro} />
      {importado && arquivoDeExemplo ? (
        <p className="mudo bench-nota-arquivo">No navegador os números são lidos, mas o arquivo original não fica guardado.</p>
      ) : null}

      <div className="bench-acoes">
        {item.importa ? (
          <ZonaSoltar rotulo={item.importa.rotulo} aceita={item.importa.aceita} aoArquivos={([a]) => a && aoArquivo(a)} />
        ) : (
          <p className="bench-sem-importar">{item.comoDigitar}</p>
        )}
        <Button
          type="button"
          variant="outline"
          aria-expanded={aberto}
          aria-controls={aberto ? idForm : undefined}
          onClick={() => setAberto((a) => !a)}
        >
          {importado ? 'Editar números' : 'Digitar resultado'}
        </Button>
        {acoesExtras}
      </div>

      {aberto ? (
        <FormularioBench
          id={idForm}
          nome={item.nome}
          campos={item.campos}
          exigidos={exigidos}
          iniciais={importado ? valoresParaEditar(chaves, estado.importados, estado.valores) : estado.valores}
          aoSalvar={(v) => {
            aoDigitar(importado ? (correcoes(v, estado.importados) ?? {}) : v);
            setAberto(false);
          }}
          aoCancelar={() => setAberto(false)}
        />
      ) : null}

      {estado.estado !== 'pendente' ? (
        <CampoTexto
          className="bench-versao"
          rotulo={rotuloVersao}
          valor={versao}
          aoMudar={aoMudarVersao}
          maxLength={40}
          placeholder={placeholderVersao}
          dica={dicaVersao}
        />
      ) : null}

      <ComoPegarArquivo programa={item.id} pastaLog={pastaLog} abertoSozinho={abrirComoPegar} />
    </li>
  );
}

/** Área de soltar arquivo (bateria e jogos acompanhados). `multiplos`: aceita mais de um de uma vez. */
export function ZonaSoltar({
  rotulo,
  aceita,
  aoArquivos,
  multiplos = false,
  texto = 'Solte o arquivo aqui ou clique pra escolher',
}: {
  rotulo: string;
  aceita: string;
  aoArquivos: (arquivos: File[]) => void;
  multiplos?: boolean;
  texto?: string;
}) {
  const id = useId();
  const [sobre, setSobre] = useState(false);

  function receber(lista: FileList | null | undefined) {
    const arquivos = [...(lista ?? [])];
    if (arquivos.length > 0) aoArquivos(multiplos ? arquivos : arquivos.slice(0, 1));
  }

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
        receber(e.dataTransfer.files);
      }}
    >
      <span>{texto}</span>
      <span className="soltar-formato">{rotulo}</span>
      <input
        id={id}
        type="file"
        accept={aceita}
        multiple={multiplos}
        className="sr-only"
        onChange={(e) => {
          receber(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/**
 * Formulário de "Digitar resultado": números com a validação de CampoNumero. `conferir` (jogos)
 * olha os valores enquanto a pessoa digita e, se achar problema, avisa e não deixa salvar.
 * `exigidos`: as chaves que precisam de número (sem ele, todas); as outras podem ficar vazias.
 */
export function FormularioBench({
  id,
  nome,
  campos,
  iniciais,
  aoSalvar,
  aoCancelar,
  conferir,
  exigidos,
}: {
  id: string;
  nome: string;
  campos: readonly CampoBench[];
  exigidos?: readonly string[];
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
  const exigido = (c: CampoBench) => exigidos === undefined || exigidos.includes(c.chave);
  // Falta: o exigido sem número, e o opcional com um texto que não é número.
  const faltando = campos.filter(
    (c) => numeros[c.chave] === null && (exigido(c) || (valores[c.chave] ?? '').trim() !== ''),
  );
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
            erro={tentou && exigido(c) && !valores[c.chave] ? 'Preencha este campo.' : undefined}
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
