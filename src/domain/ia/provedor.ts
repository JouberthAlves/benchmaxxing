/**
 * v0.15.0: de quem é a IA das dicas: Anthropic (o padrão, como na 0.14.0), OpenAI ou Google Gemini, cada
 * um com a sua chave. O resto (o contexto, a conferência da resposta, o que fica na rodada e a tela) é o
 * mesmo pros três. Sem nenhum `import` de valor (só tipo): o perfil, a rodada, o processo principal e a
 * tela importam daqui sem ciclo.
 */
import type { DicasIa, Perfil, ProvedorIa } from '../tipos';

export type { ProvedorIa } from '../tipos';

/** v0.15.0: os provedores, na ordem da tela (o primeiro é o padrão). */
export const IDS_PROVEDORES_IA: readonly ProvedorIa[] = ['anthropic', 'openai', 'google'];

/** v0.15.0: o provedor de quem não escolheu (e das dicas e perfis da 0.14.0, sem o campo). */
export const PROVEDOR_PADRAO: ProvedorIa = 'anthropic';

/** v0.15.0: o que a tela e o processo principal sabem de cada provedor. */
export interface InfoProvedorIa {
  id: ProvedorIa;
  /** O nome na tela ("OpenAI (GPT)"). */
  nome: string;
  /** A empresa, pras frases ("A OpenAI recusou a chave…", "a sua conta da OpenAI"). */
  empresa: string;
  /** O id do modelo das dicas (o que vai no pedido). */
  modelo: string;
  /** O nome do modelo na tela ("GPT-6.3 Astra"). */
  nomeModelo: string;
  /** Onde criar a chave (abre no navegador do sistema). */
  urlChave: string;
  /** O nome do lugar da chave, pro texto ("console da Anthropic", "Google AI Studio"). */
  ondeCriar: string;
  /**
   * Os começos conhecidos da chave, pra dica no campo e na conferência (vazio: sem prefixo conhecido).
   * Com `prefixoObrigatorio`, a chave tem de começar por um deles; sem, é só dica.
   */
  prefixosChave: readonly string[];
  prefixoObrigatorio: boolean;
  /** Começos que são de chave de outro provedor (a da Anthropic também começa com "sk-"). */
  prefixosDeOutro: readonly string[];
  /** O texto de exemplo do campo ("sk-ant-…"). */
  exemploChave: string;
  /** O custo, em uma frase pra tela (os preços são da página oficial, lidos em 2026-12-13). */
  custo: string;
}

/**
 * v0.15.0: a tabela dos provedores. Modelos (agente): o de topo de cada um, pra ficar parelho com o
 * claude-opus-5-5 da 0.14.0. Mais baratos, se o custo pesar: gpt-6.2-sol (US$ 2 / US$ 10 por milhão de
 * tokens) e gemini-4-hydrogen (US$ 1,50 / US$ 7,50, com nível gratuito).
 */
export const PROVEDORES_IA: Readonly<Record<ProvedorIa, InfoProvedorIa>> = {
  anthropic: {
    id: 'anthropic',
    nome: 'Anthropic (Claude)',
    empresa: 'Anthropic',
    modelo: 'claude-opus-5-5',
    nomeModelo: 'Claude Opus 5.5',
    // (agente) o endereço de sempre do console; ele leva pra página das chaves.
    urlChave: 'https://console.anthropic.com/settings/keys',
    ondeCriar: 'console da Anthropic',
    prefixosChave: ['sk-ant-'],
    prefixoObrigatorio: true,
    prefixosDeOutro: [],
    exemploChave: 'sk-ant-…',
    custo: 'Cobra na sua conta da Anthropic: uns centavos por dica.',
  },
  openai: {
    id: 'openai',
    nome: 'OpenAI (GPT)',
    empresa: 'OpenAI',
    // (agente) o modelo de topo da OpenAI (developers.openai.com/api/docs/models, 2026-12-13).
    modelo: 'gpt-6.3-astra',
    nomeModelo: 'GPT-6.3 Astra',
    urlChave: 'https://platform.openai.com/api-keys',
    ondeCriar: 'painel da OpenAI',
    // A documentação não fixa o formato; os exemplos oficiais começam com "sk-" ("sk-proj-" nas de projeto).
    prefixosChave: ['sk-'],
    prefixoObrigatorio: true,
    prefixosDeOutro: ['sk-ant-'],
    exemploChave: 'sk-…',
    custo:
      'Cobra na sua conta da OpenAI: US$ 8 por milhão de tokens de entrada e US$ 40 por milhão de saída (o raciocínio conta como saída), uns centavos por dica.',
  },
  google: {
    id: 'google',
    nome: 'Google (Gemini)',
    empresa: 'Google',
    // (agente) o modelo de raciocínio mais forte do Gemini (aistudio.google.com/docs/models, 2026-12-13).
    modelo: 'gemini-4-carbon',
    nomeModelo: 'Gemini 4 Carbon',
    urlChave: 'https://aistudio.google.com/apikey',
    ondeCriar: 'Google AI Studio',
    // A documentação não fixa o prefixo; relatos do fórum: "AQ." nas novas e "AIza" nas antigas. Só dica.
    prefixosChave: ['AQ.', 'AIza'],
    prefixoObrigatorio: false,
    prefixosDeOutro: ['sk-'],
    exemploChave: 'AQ.… ou AIza…',
    custo:
      'Cobra na sua conta do Google AI Studio (só conta paga, sem nível gratuito neste modelo): US$ 4 por milhão de tokens de entrada e US$ 20 por milhão de saída (o raciocínio conta como saída), uns centavos por dica.',
  },
};

/** v0.15.0: é um dos provedores conhecidos? (o que vem do IPC, do perfil e das dicas guardadas). */
export function ehProvedorIa(v: unknown): v is ProvedorIa {
  return typeof v === 'string' && (IDS_PROVEDORES_IA as readonly string[]).includes(v);
}

/** v0.15.0: o provedor escolhido no perfil (sem o campo, ou sem perfil: o padrão). */
export function provedorDoPerfil(perfil: Pick<Perfil, 'provedorIa'> | null | undefined): ProvedorIa {
  return perfil?.provedorIa ?? PROVEDOR_PADRAO;
}

/** v0.15.0: quem respondeu as dicas guardadas (as da 0.14.0, sem o campo, foram da Anthropic). */
export function provedorDasDicas(dicas: Pick<DicasIa, 'provedor'>): ProvedorIa {
  return dicas.provedor ?? PROVEDOR_PADRAO;
}

/**
 * v0.15.0: a chave começa como as do provedor? Não, quando começa como a de outro (a da Anthropic colada
 * no campo da OpenAI). Sem prefixo obrigatório (Google), o resto passa: o prefixo é só dica. Quem chama
 * já tirou os espaços das pontas.
 */
export function chaveComPrefixoDoProvedor(provedor: ProvedorIa, chave: string): boolean {
  const info = PROVEDORES_IA[provedor];
  if (info.prefixosDeOutro.some((p) => chave.startsWith(p))) return false;
  return !info.prefixoObrigatorio || info.prefixosChave.some((p) => chave.startsWith(p));
}
