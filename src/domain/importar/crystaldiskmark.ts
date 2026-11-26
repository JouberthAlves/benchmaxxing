/**
 * Leitor do TXT do CrystalDiskMark (v0.8.0), o "Copiar" / "Salvar texto" do programa. Os rótulos
 * saem em inglês mesmo com o programa em português (conferido na amostra de 2026-11-26).
 */
import { decodificar, falha, isoSemFuso, linhasDe, type Leitura } from './comum';

export interface ResultadoCdm {
  operacao: 'leitura' | 'escrita';
  /** "SEQ1M Q8T1", "RND4K Q1T1"… */
  teste: string;
  mbps: number;
}

export interface DetalhesCrystalDiskMark {
  /** Os 8 resultados, na ordem do arquivo. */
  resultados: ResultadoCdm[];
  perfil: string | null;
  /** "1 GiB". */
  tamanho: string | null;
  passadas: number | null;
  /** Unidade testada ("C:"). */
  unidade: string | null;
  /** "AAAA-MM-DDTHH:MM:SS" (hora local), ou null. */
  data: string | null;
  /** Versão do programa ("9.0.3"), quando o cabeçalho traz. */
  versao: string | null;
}

export const AVISO_FORA_DO_PADRAO_CDM =
  'Este teste está fora do padrão da bateria (1 GiB, 3 passadas): a comparação pode não valer.';

/** Os 4 números que o app usa: chave → (operação, teste). */
const USADOS: readonly { chave: string; operacao: ResultadoCdm['operacao']; teste: string; rotulo: string }[] = [
  { chave: 'leituraSeq', operacao: 'leitura', teste: 'SEQ1M Q8T1', rotulo: 'leitura sequencial (SEQ1M Q8T1)' },
  { chave: 'escritaSeq', operacao: 'escrita', teste: 'SEQ1M Q8T1', rotulo: 'escrita sequencial (SEQ1M Q8T1)' },
  { chave: 'leitura4k', operacao: 'leitura', teste: 'RND4K Q1T1', rotulo: 'leitura 4K (RND4K Q1T1)' },
  { chave: 'escrita4k', operacao: 'escrita', teste: 'RND4K Q1T1', rotulo: 'escrita 4K (RND4K Q1T1)' },
];

const RESULTADO = /^\s*(SEQ|RND)\s+(\d+)\s*(KiB|MiB)\s*\(\s*Q\s*=\s*(\d+)\s*,\s*T\s*=\s*(\d+)\s*\)\s*:\s*([\d.,]+)\s*MB\/s/i;

/** O texto é de um CrystalDiskMark? Pro `reconhecer`. */
export function pareceCrystalDiskMark(texto: string): boolean {
  return /CrystalDiskMark/i.test(texto) && /^\s*\[(Read|Write)\]/im.test(texto);
}

export function lerCrystalDiskMark(bytes: Uint8Array, nome: string): Leitura<DetalhesCrystalDiskMark> {
  void nome;
  const lido = decodificar(bytes);
  if (!lido.ok) return lido;
  if (!pareceCrystalDiskMark(lido.texto)) {
    return falha('Este arquivo não parece o texto do CrystalDiskMark (o que sai em Arquivo > Salvar texto).');
  }

  const resultados: ResultadoCdm[] = [];
  let operacao: ResultadoCdm['operacao'] | null = null;
  let perfil: string | null = null;
  let tamanho: string | null = null;
  let passadas: number | null = null;
  let unidade: string | null = null;
  let data: string | null = null;
  let versao: string | null = null;

  for (const linha of linhasDe(lido.texto)) {
    const secao = /^\s*\[(Read|Write)\]/i.exec(linha);
    if (secao) {
      operacao = (secao[1] as string).toLowerCase() === 'read' ? 'leitura' : 'escrita';
      continue;
    }
    const r = RESULTADO.exec(linha);
    if (r && operacao) {
      const [, tipo, qtd, unid, q, t, mb] = r as unknown as [string, string, string, string, string, string, string];
      const mbps = Number(mb.replace(',', '.'));
      if (Number.isFinite(mbps)) {
        resultados.push({
          operacao,
          teste: `${tipo.toUpperCase()}${qtd}${unid.toUpperCase().startsWith('M') ? 'M' : 'K'} Q${q}T${t}`,
          mbps,
        });
      }
      continue;
    }
    const v = /CrystalDiskMark\s+(\d+(?:\.\d+)*)/i.exec(linha);
    if (v && versao === null) versao = v[1] ?? null;
    const p = /^\s*Profile\s*:\s*(.+?)\s*$/i.exec(linha);
    if (p) perfil = p[1] ?? null;
    const teste = /^\s*Test\s*:\s*(\d+)\s*(MiB|GiB)\s*\(x(\d+)\)(?:\s*\[\s*([A-Za-z]:)?)?/i.exec(linha);
    if (teste) {
      tamanho = `${teste[1]} ${teste[2]}`;
      passadas = Number(teste[3]);
      unidade = teste[4] ? teste[4].toUpperCase() : null;
    }
    const d = /^\s*Date\s*:\s*(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{1,2}):(\d{1,2})/i.exec(linha);
    if (d) {
      const [ano, mes, dia, h, min, s] = d.slice(1).map(Number) as [number, number, number, number, number, number];
      data = isoSemFuso(ano, mes, dia, h, min, s);
    }
  }

  const valores: Record<string, number> = {};
  const faltam: string[] = [];
  for (const u of USADOS) {
    const achado = resultados.find((r) => r.operacao === u.operacao && r.teste === u.teste);
    if (achado) valores[u.chave] = achado.mbps;
    else faltam.push(u.rotulo);
  }
  if (faltam.length === USADOS.length) {
    return falha('Não achei os resultados de leitura e escrita no texto do CrystalDiskMark (o arquivo pode estar cortado).');
  }

  const avisos: string[] = [];
  if (faltam.length > 0) avisos.push(`Faltou no arquivo: ${faltam.join(', ')}.`);
  if (tamanho?.toLowerCase() !== '1 gib' || passadas !== 3) avisos.push(AVISO_FORA_DO_PADRAO_CDM);

  return {
    ok: true,
    valores,
    avisos,
    detalhes: { resultados, perfil, tamanho, passadas, unidade, data, versao },
  };
}
