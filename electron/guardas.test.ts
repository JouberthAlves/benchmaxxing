import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SITES_OFICIAIS } from '../src/domain/sitesOficiais';
import { CANAIS } from './canais';
import {
  abrirNoNavegador,
  acaoDeZoom,
  CANAIS_DO_RELATORIO,
  ehAPropriaPagina,
  origemDoPedido,
  pastaInicialDoDialogo,
  podeChamar,
  podeNavegar,
  PREFIXO_CANAL,
  proximoZoom,
  semBuscaNemAncora,
  veioDaJanela,
  ZOOM_MAX,
  ZOOM_MIN,
  type JanelaDoApp,
  type PedidoIpc,
  type TeclaZoom,
} from './guardas';

/** A página empacotada: um caminho com espaço e acento, como um de verdade. */
const INDEX = 'C:\\Users\\Usuário Bmx\\AppData\\Local\\benchmaxxing\\app-0.13.0\\resources\\app.asar\\.vite\\renderer\\main_window\\index.html';
const PAGINA = semBuscaNemAncora(pathToFileURL(INDEX).href);
const DEV = 'http://localhost:5173/';

describe('ehAPropriaPagina', () => {
  it('aceita a página, com ou sem busca e âncora (o modo relatório é ?relatorio=)', () => {
    expect(ehAPropriaPagina(PAGINA, PAGINA)).toBe(true);
    expect(ehAPropriaPagina(`${PAGINA}?relatorio=r1&exemplo=1`, PAGINA)).toBe(true);
    expect(ehAPropriaPagina(`${PAGINA}#/rodadas`, PAGINA)).toBe(true);
    expect(ehAPropriaPagina(`${DEV}?relatorio=r1`, DEV)).toBe(true);
  });

  it('file://: a codificação e a caixa da letra do disco podem variar', () => {
    const cru = 'file:///c:/Users/Usu%C3%A1rio%20Bmx/AppData/Local/benchmaxxing/app-0.13.0/resources/app.asar/.vite/renderer/main_window/index.html';
    expect(ehAPropriaPagina(cru, PAGINA)).toBe(true);
    expect(ehAPropriaPagina(cru.replace('Usu%C3%A1rio%20Bmx', 'USU%C3%81RIO%20BMX'), PAGINA)).toBe(true);
  });

  it('recusa outro arquivo, outra pasta, outro host e o que nem é endereço', () => {
    expect(ehAPropriaPagina(pathToFileURL(INDEX.replace('index.html', 'outro.html')).href, PAGINA)).toBe(false);
    expect(ehAPropriaPagina('file:///C:/Users/Public/index.html', PAGINA)).toBe(false);
    expect(ehAPropriaPagina('file:///C:/Windows/System32/drivers/etc/hosts', PAGINA)).toBe(false);
    expect(ehAPropriaPagina('https://exemplo.com/', PAGINA)).toBe(false);
    expect(ehAPropriaPagina('http://localhost:5174/', DEV)).toBe(false);
    expect(ehAPropriaPagina('http://127.0.0.1:5173/', DEV)).toBe(false);
    expect(ehAPropriaPagina('about:blank', PAGINA)).toBe(false);
    expect(ehAPropriaPagina('', PAGINA)).toBe(false);
    expect(ehAPropriaPagina('não é endereço', PAGINA)).toBe(false);
    expect(ehAPropriaPagina(PAGINA, '')).toBe(false);
  });

  it('o loadFile deixaria um % cru no caminho: aí o endereço não bate (por isso o main usa loadURL)', () => {
    const comPorcento = 'C:\\Apps\\100% bench\\index.html';
    const pagina = semBuscaNemAncora(pathToFileURL(comPorcento).href);
    expect(pagina).toContain('100%25');
    expect(ehAPropriaPagina(pagina, pagina)).toBe(true);
    expect(ehAPropriaPagina('file:///C:/Apps/100%%20bench/index.html', pagina)).toBe(false);
  });
});

/** Uma janela falsa: o webContents é só um objeto (o main compara por identidade). */
function janelaFalsa(destruida = false): JanelaDoApp & { webContents: object } {
  return { webContents: {}, isDestroyed: () => destruida };
}

function pedido(sender: unknown, url = PAGINA, parent: unknown = null): PedidoIpc {
  return { sender, senderFrame: { parent, url } };
}

describe('veioDaJanela e origemDoPedido', () => {
  const principal = janelaFalsa();
  const relatorio = janelaFalsa();

  it('a janela principal, do quadro de cima, na página do app', () => {
    expect(veioDaJanela(pedido(principal.webContents), principal, PAGINA)).toBe(true);
    expect(origemDoPedido(pedido(principal.webContents), principal, relatorio, PAGINA)).toBe('principal');
  });

  it('a janela do relatório, na página com ?relatorio=', () => {
    const p = pedido(relatorio.webContents, `${PAGINA}?relatorio=r1`);
    expect(origemDoPedido(p, principal, relatorio, PAGINA)).toBe('relatorio');
  });

  it('recusa outro webContents, um iframe, outra página, quadro sumido e janela fechada ou ausente', () => {
    expect(origemDoPedido(pedido({}), principal, relatorio, PAGINA)).toBeNull();
    expect(origemDoPedido(pedido(principal.webContents, PAGINA, { url: PAGINA }), principal, relatorio, PAGINA)).toBeNull();
    expect(origemDoPedido(pedido(principal.webContents, 'https://exemplo.com/'), principal, relatorio, PAGINA)).toBeNull();
    expect(origemDoPedido({ sender: principal.webContents, senderFrame: null }, principal, relatorio, PAGINA)).toBeNull();
    const fechada = janelaFalsa(true);
    expect(origemDoPedido(pedido(fechada.webContents), fechada, null, PAGINA)).toBeNull();
    expect(origemDoPedido(pedido(principal.webContents), null, null, PAGINA)).toBeNull();
    // O pedido da janela do relatório nunca passa por principal (e vice-versa).
    expect(veioDaJanela(pedido(relatorio.webContents), principal, PAGINA)).toBe(false);
  });
});

describe('podeChamar', () => {
  const pedidos = Object.values(CANAIS).filter((c) => c !== CANAIS.blenderProgresso);

  it('todo canal tem o prefixo (o main recebe o nome curto e põe o prefixo)', () => {
    for (const c of Object.values(CANAIS)) expect(c.startsWith(PREFIXO_CANAL)).toBe(true);
  });

  it('a janela principal chama todos menos o "pronto" do relatório', () => {
    for (const c of pedidos) expect(podeChamar('principal', c)).toBe(c !== CANAIS.relatorioPronto);
  });

  it('a janela do relatório chama só rodadas:listar, perfil:ler e exportar:pronto', () => {
    expect([...CANAIS_DO_RELATORIO].sort()).toEqual([CANAIS.lerPerfil, CANAIS.listarRodadas, CANAIS.relatorioPronto].sort());
    const aceitos = pedidos.filter((c) => podeChamar('relatorio', c));
    expect(aceitos.sort()).toEqual([CANAIS.lerPerfil, CANAIS.listarRodadas, CANAIS.relatorioPronto].sort());
    // Nenhum canal de escrita, de disco ou de processo.
    for (const c of [CANAIS.salvarPerfil, CANAIS.salvarRodada, CANAIS.excluirRodada, CANAIS.exportarPdf, CANAIS.blenderRodar]) {
      expect(podeChamar('relatorio', c)).toBe(false);
    }
  });

  it('quem não é janela do app não chama nada; canal desconhecido só a principal', () => {
    for (const c of pedidos) expect(podeChamar(null, c)).toBe(false);
    expect(podeChamar('relatorio', 'benchmaxxing:inventado')).toBe(false);
  });
});

describe('janelas novas e navegação', () => {
  it('abre no navegador do sistema só os endereços das listas fixas', () => {
    for (const url of Object.values(SITES_OFICIAIS)) expect(abrirNoNavegador(url)).toBe(true);
    expect(abrirNoNavegador('https://www.techpowerup.com/review/')).toBe(true);
  });

  it('não abre um https qualquer, http, file, javascript nem com credencial ou porta', () => {
    for (const url of [
      'https://exemplo.com/',
      'https://www.hwinfo.com.exemplo.com/',
      'http://www.hwinfo.com/download/',
      'https://usuario:senha@www.hwinfo.com/',
      'https://www.hwinfo.com:8443/',
      'file:///C:/Windows/System32/calc.exe',
      'javascript:alert(1)',
      '',
    ]) {
      expect(abrirNoNavegador(url)).toBe(false);
    }
  });

  it('a janela só navega dentro da própria página', () => {
    expect(podeNavegar(`${PAGINA}#/x`, PAGINA)).toBe(true);
    expect(podeNavegar('https://www.hwinfo.com/download/', PAGINA)).toBe(false);
    expect(podeNavegar('file:///C:/Users/Public/x.html', PAGINA)).toBe(false);
  });
});

describe('zoom (WCAG 1.4.4)', () => {
  const tecla = (t: Partial<TeclaZoom>): TeclaZoom => ({ key: '', code: '', control: true, alt: false, shift: false, meta: false, ...t });

  it('Ctrl + =/+, - e 0, também os do teclado numérico', () => {
    expect(acaoDeZoom(tecla({ key: '=', code: 'Equal' }))).toBe('mais');
    expect(acaoDeZoom(tecla({ key: '+', code: 'Equal', shift: true }))).toBe('mais');
    expect(acaoDeZoom(tecla({ key: '+', code: 'NumpadAdd' }))).toBe('mais');
    expect(acaoDeZoom(tecla({ key: '-', code: 'Minus' }))).toBe('menos');
    expect(acaoDeZoom(tecla({ key: '-', code: 'NumpadSubtract' }))).toBe('menos');
    expect(acaoDeZoom(tecla({ key: '0', code: 'Digit0' }))).toBe('zerar');
    expect(acaoDeZoom(tecla({ key: 'Insert', code: 'Numpad0' }))).toBe('zerar');
  });

  it('sem Ctrl, com Alt (AltGr) ou Win, ou outra tecla: não é zoom', () => {
    expect(acaoDeZoom(tecla({ key: '=', control: false }))).toBeNull();
    expect(acaoDeZoom(tecla({ key: '=', alt: true }))).toBeNull();
    expect(acaoDeZoom(tecla({ key: '-', meta: true }))).toBeNull();
    expect(acaoDeZoom(tecla({ key: ')', code: 'Digit0', shift: true }))).toBeNull();
    expect(acaoDeZoom(tecla({ key: 'r' }))).toBeNull();
    expect(acaoDeZoom(tecla({ key: 'I', shift: true }))).toBeNull();
  });

  it('passos de 10%, de 50% a 300%, e o zerar volta a 100%', () => {
    expect(proximoZoom(1, 'mais')).toBe(1.1);
    expect(proximoZoom(1.1, 'mais')).toBe(1.2);
    expect(proximoZoom(1, 'menos')).toBe(0.9);
    expect(proximoZoom(2.7, 'zerar')).toBe(1);
    expect(proximoZoom(ZOOM_MAX, 'mais')).toBe(ZOOM_MAX);
    expect(proximoZoom(ZOOM_MIN, 'menos')).toBe(ZOOM_MIN);
    expect(proximoZoom(Number.NaN, 'mais')).toBe(1.1);
    // 200% (o que o 1.4.4 pede) se alcança em 10 passos, sem erro de arredondamento.
    let z = 1;
    for (let i = 0; i < 10; i++) z = proximoZoom(z, 'mais');
    expect(z).toBe(2);
  });
});

describe('pastaInicialDoDialogo', () => {
  const formaOk = (c: unknown): c is string => typeof c === 'string' && /^[A-Z]:\\/.test(c);
  const base = (conhecidas: string[], existem: string[], consultadas: string[] = []) => ({
    formaOk,
    conhecida: (c: string) => conhecidas.includes(c),
    existe: (c: string) => {
      consultadas.push(c);
      return existem.includes(c);
    },
    padrao: 'C:\\Docs\\logs',
    documentos: 'C:\\Docs',
  });

  it('a pasta conhecida (escolhida ou salva) que ainda existe', () => {
    expect(pastaInicialDoDialogo('D:\\Logs', base(['D:\\Logs'], ['D:\\Logs', 'C:\\Docs\\logs']))).toBe('D:\\Logs');
  });

  it('um caminho do renderer que não é conhecido nem chega ao disco: vale a padrão', () => {
    const consultadas: string[] = [];
    expect(pastaInicialDoDialogo('C:\\Users\\x\\Privado', base([], ['C:\\Users\\x\\Privado', 'C:\\Docs\\logs'], consultadas))).toBe(
      'C:\\Docs\\logs',
    );
    expect(consultadas).toEqual(['C:\\Docs\\logs']);
  });

  it('conhecida que sumiu, forma errada ou nada: a padrão, ou Documentos sem ela', () => {
    expect(pastaInicialDoDialogo('D:\\Logs', base(['D:\\Logs'], ['C:\\Docs\\logs']))).toBe('C:\\Docs\\logs');
    expect(pastaInicialDoDialogo('\\\\servidor\\logs', base(['\\\\servidor\\logs'], ['\\\\servidor\\logs']))).toBe('C:\\Docs');
    expect(pastaInicialDoDialogo(undefined, base([], []))).toBe('C:\\Docs');
    expect(pastaInicialDoDialogo(42, base([], ['C:\\Docs\\logs']))).toBe('C:\\Docs\\logs');
  });
});
