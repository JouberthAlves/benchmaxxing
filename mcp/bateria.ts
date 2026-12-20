/**
 * v1.5.0: as ferramentas do MCP que conduz a bateria, do lado do servidor (Node puro). `estado_da_bateria`,
 * `pedir_teste` e `cancelar_teste` perguntam ao app aberto pela ponte (`ponte.ts`); `guia_do_teste` só
 * monta o passo a passo fixo (com a versão da última rodada, do `resumo.json`, quando há). O servidor
 * nunca roda programa nenhum: quem roda é o app, depois do clique em Rodar na janela dele. Nada do que
 * vem do pipe chega ao Claude como texto livre: o erro é uma das frases fixas do app (`lerRespostaPonte`),
 * o estado e as respostas do pedir e do cancelar são remontados pelas formas conferidas.
 */
import {
  conferirEstadoBateria,
  conferirRespostaPedido,
  ehTesteGuiado,
  ehTestePedivel,
  ERRO_APP_FECHADO,
  ERRO_INTERNO_PONTE,
  ERRO_TESTE_NAO_PEDIVEL,
  estadoParaClaude,
  TESTES_GUIADOS,
} from '../src/domain/mcp/bateria';
import { guiaDoTeste } from '../src/domain/mcp/guias';
import { lerResumoDaPasta } from './dados';
import { pedirAoApp } from './ponte';

/** O fim de uma ferramenta: o texto (JSON legível ou a frase) e se é erro. */
export interface FimFerramentaBateria {
  texto: string;
  erro: boolean;
}

function ok(dados: unknown): FimFerramentaBateria {
  return { texto: JSON.stringify(dados, null, 2), erro: false };
}

function falha(frase: string): FimFerramentaBateria {
  return { texto: frase, erro: true };
}

export const ERRO_GUIA_DESCONHECIDO = `O guia vai pra ${TESTES_GUIADOS.join(', ')}. O FurMark 2 o app roda: use pedir_teste.`;

/** `estado_da_bateria`: com o app fechado, a frase de abrir o app (e a lista fixa de testes), sem erro. */
export async function estadoDaBateria(pastaDados: string): Promise<FimFerramentaBateria> {
  const fim = await pedirAoApp(pastaDados, 'estado');
  if (fim.fechado) return ok(estadoParaClaude(null));
  if (!fim.resposta.ok) return falha(fim.resposta.erro);
  const estado = conferirEstadoBateria(fim.resposta.dados);
  return estado ? ok(estadoParaClaude(estado)) : falha(ERRO_INTERNO_PONTE);
}

/** `pedir_teste`: o app abre a janela de confirmação e responde na hora (`aguardando-confirmacao`). */
export async function pedirTeste(pastaDados: string, teste: string): Promise<FimFerramentaBateria> {
  if (!ehTestePedivel(teste)) return falha(ERRO_TESTE_NAO_PEDIVEL);
  const fim = await pedirAoApp(pastaDados, 'pedir', { teste });
  if (fim.fechado) return falha(ERRO_APP_FECHADO);
  if (!fim.resposta.ok) return falha(fim.resposta.erro);
  const resposta = conferirRespostaPedido(fim.resposta.dados);
  if (!resposta) return falha(ERRO_INTERNO_PONTE);
  return ok({
    ...resposta,
    proximoPasso:
      'A pessoa precisa clicar em Rodar na janela do Benchmaxxing. Acompanhe com estado_da_bateria (o FurMark leva uns 2 minutos com a abertura).',
  });
}

/** `cancelar_teste`: fecha a janela de confirmação ou mata a árvore do FurMark pedido pelo Claude. */
export async function cancelarTeste(pastaDados: string): Promise<FimFerramentaBateria> {
  const fim = await pedirAoApp(pastaDados, 'cancelar');
  if (fim.fechado) return falha(ERRO_APP_FECHADO);
  if (!fim.resposta.ok) return falha(fim.resposta.erro);
  const resposta = conferirRespostaPedido(fim.resposta.dados);
  return resposta ? ok(resposta) : falha(ERRO_INTERNO_PONTE);
}

/** `guia_do_teste`: o passo a passo fixo do app; não precisa do app aberto. */
export function guiaDoTesteNaPasta(pastaDados: string, teste: string): FimFerramentaBateria {
  if (!ehTesteGuiado(teste)) return falha(ERRO_GUIA_DESCONHECIDO);
  const resumo = lerResumoDaPasta(pastaDados);
  return ok(guiaDoTeste(teste, resumo.ok ? resumo.resumo.rodadas : []));
}
