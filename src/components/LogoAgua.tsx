import { useLayoutEffect, useRef, useState } from 'react';
import { usePrefereMenosMovimento } from './movimento';

/*
 * Logo com água (v0.5.0): as lâminas do ícone e o nome num <canvas> só. "maxx" e as lâminas levam a
 * água (cáusticas de um shader WebGL próprio); "Bench" e "ing" ficam em --fg. Dois tamanhos: o grande,
 * do passo 1 da boas-vindas, e o da coluna das abas. A prévia que deu origem está na seção "Máscara de
 * água no maxx e no ícone" de docs/boas-vindas.html (lá ainda com a troca de cor, que o usuário tirou).
 *
 * Tempo: a água é sempre --brand (sem troca de cor, decisão do usuário); mexe por 3,2 s, depois
 * desacelera até parar em 1,5 s e o canvas não redesenha mais. Toca uma vez por montagem.
 * Movimento reduzido, sem WebGL acelerado ou já tocado: o quadro final, a água parada. Ele sai da mesma
 * conta do shader, feita no processador num canvas 2D, então nunca vira cor chapada e segue o tema.
 */

const ASSENTAR_MS = 3200;
const PARAR_MS = 1500;
const FIM_MS = ASSENTAR_MS + PARAR_MS;
/** Um quadro nunca avança mais que isto (máquina lenta não pula a animação). */
const PASSO_MAX_MS = 100;

/* Geometria das lâminas: a de docs/logo/benchmaxxing-icon-escuro.svg (viewBox 256, inclinação de 14°,
   translate(-4 -8)). Caixa das lâminas já inclinadas, com o contorno de 10 da lâmina baixa. */
const TAN = Math.tan((14 * Math.PI) / 180);
const ICONE_X0 = 53 - 4 - TAN * (215 - 128);
const ICONE_X1 = 196 - 4 + TAN * (128 - 40);
const ICONE_Y0 = 40 - 8;
const ICONE_Y1 = 215 - 8;

interface Tamanho {
  /** Altura das lâminas, em px CSS. */
  alturaLaminas: number;
  /** Nome em Barlow 600, em px CSS. */
  fontePx: number;
  espacoLetras: string;
  /** Espaço entre as lâminas e o nome. */
  vao: number;
  margemX: number;
  margemY: number;
  larguraMax: number;
  /** Quantas células de cáustica cabem na altura do canvas: menor = água maior. */
  escalaAgua: number;
  /** Brilho do vale da água, em fração de --brand: mais alto no logo pequeno, pra ler no fundo escuro. */
  piso: number;
  /** Classe do contêiner; o canvas leva `${classe}-canvas`. */
  classe: string;
}

const TAMANHOS = {
  // Passo 1 da boas-vindas: lâminas de 104 px e o nome em 80 px. O .bv-agua centraliza o canvas.
  grande: {
    alturaLaminas: 104,
    fontePx: 80,
    espacoLetras: '-0.8px',
    vao: 22,
    margemX: 8,
    margemY: 10,
    larguraMax: 820,
    escalaAgua: 5.5,
    piso: 0.55,
    classe: 'bv-agua',
  },
  // Topo da coluna das abas.
  barra: {
    alturaLaminas: 26,
    fontePx: 15,
    espacoLetras: '-0.08px',
    vao: 7,
    margemX: 1,
    margemY: 2,
    larguraMax: 400,
    escalaAgua: 1.6,
    piso: 0.85,
    classe: 'logo-agua',
  },
} satisfies Record<string, Tamanho>;

type NomeTamanho = keyof typeof TAMANHOS;

const escalaIcone = (t: Tamanho) => t.alturaLaminas / (ICONE_Y1 - ICONE_Y0);
const larguraIcone = (t: Tamanho) => (ICONE_X1 - ICONE_X0) * escalaIcone(t);
const altura = (t: Tamanho) => t.alturaLaminas + 2 * t.margemY;

const PARTES = [
  { texto: 'Bench', agua: false },
  { texto: 'maxx', agua: true },
  { texto: 'ing', agua: false },
] as const;

/* Cores da máscara (canais, não cores do app): R = água, G = branco, B = lâmina baixa (água mais escura). */
const MASCARA: Cores = {
  fundo: 'rgb(0 0 0)',
  agua: 'rgb(255 0 0)',
  baixa: 'rgb(255 0 255)',
  branco: 'rgb(0 255 0)',
};

interface Cores {
  fundo: string | null;
  agua: string;
  baixa: string;
  branco: string;
}

interface Medidas {
  fonte: string;
  /** Onde começa cada parte (largura de "", "Bench" e "Benchmaxx"). */
  inicio: number[];
  largura: number;
  /** Altura das maiúsculas: o nome fica centrado nas lâminas por ela. */
  maiuscula: number;
}

interface Layout {
  larguraCss: number;
  alturaCss: number;
  dpr: number;
  escala: number;
  x0: number;
}

type Rgb = [number, number, number];

function medir(fonte: string, t: Tamanho): Medidas {
  const ctx = document.createElement('canvas').getContext('2d');
  const base: Medidas = { fonte, inicio: [0, 0, 0], largura: 0, maiuscula: t.fontePx * 0.7 };
  if (!ctx) return base;
  ctx.font = `600 ${t.fontePx}px ${fonte}`;
  ctx.letterSpacing = t.espacoLetras;
  let acumulado = '';
  const inicio = PARTES.map((p) => {
    const x = ctx.measureText(acumulado).width;
    acumulado += p.texto;
    return x;
  });
  const largura = ctx.measureText(acumulado).width;
  const maiuscula = ctx.measureText('B').actualBoundingBoxAscent || base.maiuscula;
  return { fonte, inicio, largura, maiuscula };
}

/**
 * O canvas tem o tamanho do desenho (quem centraliza é o contêiner): assim a água fica presa às letras e o
 * layout só muda quando o contêiner fica menor que o desenho, aí o desenho encolhe junto.
 */
function calcularLayout(larguraConteiner: number, m: Medidas, t: Tamanho): Layout {
  const disponivel = Math.max(1, Math.floor(Math.min(larguraConteiner, t.larguraMax)));
  const conteudo = larguraIcone(t) + t.vao + m.largura;
  const total = conteudo + 2 * t.margemX;
  const escala = Math.min(1, disponivel / total);
  return {
    larguraCss: Math.min(disponivel, Math.ceil(total * escala)),
    alturaCss: Math.round(altura(t) * escala),
    dpr: Math.min(2, window.devicePixelRatio || 1),
    escala,
    x0: t.margemX * escala,
  };
}

/** Desenha lâminas e nome em `ctx` (já no tamanho do layout). É a máscara da água. */
function desenharLogo(ctx: CanvasRenderingContext2D, l: Layout, m: Medidas, c: Cores, t: Tamanho) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (c.fundo) {
    ctx.fillStyle = c.fundo;
    ctx.fillRect(0, 0, w, h);
  }
  const k = l.dpr * l.escala;
  ctx.setTransform(k, 0, 0, k, l.dpr * l.x0, 0);

  // Lâminas, em unidades do SVG do ícone.
  const ei = escalaIcone(t);
  ctx.save();
  ctx.translate(-ICONE_X0 * ei, t.margemY - ICONE_Y0 * ei);
  ctx.scale(ei, ei);
  ctx.translate(124, 120);
  ctx.transform(1, 0, -TAN, 1, 0, 0);
  ctx.translate(-128, -128);
  // Lâmina alta, cheia.
  ctx.fillStyle = c.agua;
  ctx.beginPath();
  ctx.moveTo(128, 92);
  ctx.lineTo(196, 40);
  ctx.lineTo(196, 210);
  ctx.lineTo(128, 210);
  ctx.closePath();
  ctx.fill();
  // Lâmina baixa: listras de 6 em passo de 14 (o pattern rotate(45) do SVG) e contorno de 10.
  ctx.fillStyle = c.baixa;
  ctx.save();
  ctx.beginPath();
  ctx.rect(58, 132, 54, 78);
  ctx.clip();
  ctx.rotate(Math.PI / 4);
  for (let i = 0; i < 24; i++) ctx.fillRect(i * 14, -200, 6, 500);
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = c.baixa;
  ctx.strokeRect(58, 132, 54, 78);
  ctx.restore();

  // Nome: maiúsculas centradas na altura das lâminas.
  ctx.font = `600 ${t.fontePx}px ${m.fonte}`;
  ctx.letterSpacing = t.espacoLetras;
  ctx.textBaseline = 'alphabetic';
  const linha = t.margemY + t.alturaLaminas / 2 + m.maiuscula / 2;
  PARTES.forEach((p, i) => {
    ctx.fillStyle = p.agua ? c.agua : c.branco;
    ctx.fillText(p.texto, larguraIcone(t) + t.vao + (m.inicio[i] ?? 0), linha);
  });
}

/** Lê os tokens com getComputedStyle e converte cada cor CSS em RGB de 0 a 1, pelo próprio canvas. */
function lerCores(el: Element, tokens: readonly string[]): Rgb[] {
  const estilo = getComputedStyle(el);
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  return tokens.map((t): Rgb => {
    if (!ctx) return [1, 1, 1];
    // Token que falta ou que o canvas não lê: cai na cor do texto do contêiner, nunca em preto.
    for (const valor of [estilo.getPropertyValue(t).trim(), estilo.color]) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgb(0 0 0 / 0)';
      ctx.fillStyle = valor;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[3]) return [(d[0] ?? 0) / 255, (d[1] ?? 0) / 255, (d[2] ?? 0) / 255];
    }
    return [1, 1, 1];
  });
}

/** Tempo do shader, em s: corre normal até assentar; depois a velocidade cai de 1 a 0 com ease-out. */
function tempoShader(ms: number): number {
  if (ms <= ASSENTAR_MS) return ms / 1000;
  const s = Math.min(1, (ms - ASSENTAR_MS) / PARAR_MS);
  return ASSENTAR_MS / 1000 + ((PARAR_MS / 1000) * (1 - (1 - s) ** 3)) / 3;
}

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*0.5+0.5;gl_Position=vec4(p,0.,1.);}';

/* Cáusticas por soma de senos com deformação; smoothstep pros filetes claros. Saída pré-multiplicada.
   A mesma conta está em `caustica` e `pintarAguaParada`, mais abaixo: mudou uma, muda a outra. */
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform sampler2D m;
uniform float t;
uniform vec3 cor;
uniform vec3 branco;
uniform vec2 r;
uniform float escala;
uniform float piso;
float caustica(vec2 q){
  vec2 p=q; float c=0.;
  for(int i=0;i<4;i++){
    float fi=float(i);
    p+=vec2(sin(p.y*1.7+t*0.9+fi*1.3),cos(p.x*1.5-t*0.7+fi*2.1))*0.55;
    c+=0.09/abs(sin(p.x*1.1+fi)*sin(p.y*0.9-fi)+0.03);
  }
  return c/4.;
}
void main(){
  vec4 k=texture2D(m,vec2(v.x,1.-v.y));
  vec2 q=vec2(v.x*r.x/r.y,v.y)*escala;
  float c=clamp(caustica(q),0.,1.6);
  vec3 agua=mix(cor*piso,cor,smoothstep(0.15,0.7,c));
  agua=mix(agua,mix(cor,branco,0.8),smoothstep(0.95,1.5,c)*0.75);
  float baixa=min(k.b,k.r);
  vec3 col=agua*(k.r-baixa)+agua*0.72*baixa+branco*k.g;
  float a=clamp(k.r+k.g,0.,1.);
  gl_FragColor=vec4(min(col,vec3(a)),a);
}`;

/** A função `caustica` do shader, em JS (p muda os dois eixos a partir do valor antigo, como no GLSL). */
function caustica(qx: number, qy: number, t: number): number {
  let px = qx;
  let py = qy;
  let c = 0;
  for (let i = 0; i < 4; i++) {
    const nx = px + Math.sin(py * 1.7 + t * 0.9 + i * 1.3) * 0.55;
    const ny = py + Math.cos(px * 1.5 - t * 0.7 + i * 2.1) * 0.55;
    px = nx;
    py = ny;
    c += 0.09 / Math.abs(Math.sin(px * 1.1 + i) * Math.sin(py * 0.9 - i) + 0.03);
  }
  return c / 4;
}

function suave(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/**
 * O quadro final do shader (água parada), calculado no processador a partir da máscara já desenhada em
 * `mascara` (mesmo tamanho de `ctx`). Só faz a conta da água nos pixels de água.
 */
function pintarAguaParada(ctx: CanvasRenderingContext2D, mascara: CanvasRenderingContext2D, t: Tamanho, cor: Rgb, branco: Rgb) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const m = mascara.getImageData(0, 0, w, h).data;
  const saida = ctx.createImageData(w, h);
  const o = saida.data;
  const tempo = tempoShader(FIM_MS);
  const claro = cor.map((v, j) => v + ((branco[j] ?? 1) - v) * 0.8);
  const agua = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const qy = ((h - y - 0.5) / h) * t.escalaAgua;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = (m[i] ?? 0) / 255;
      const g = (m[i + 1] ?? 0) / 255;
      const a = Math.min(1, r + g);
      if (a <= 0) continue;
      if (r > 0) {
        const c = Math.min(1.6, Math.max(0, caustica(((x + 0.5) / h) * t.escalaAgua, qy, tempo)));
        const k1 = suave(0.15, 0.7, c);
        const k2 = suave(0.95, 1.5, c) * 0.75;
        for (let j = 0; j < 3; j++) {
          const base = (cor[j] ?? 1) * t.piso;
          const v = base + ((cor[j] ?? 1) - base) * k1;
          agua[j] = v + ((claro[j] ?? 1) - v) * k2;
        }
      }
      const baixa = Math.min((m[i + 2] ?? 0) / 255, r);
      const fator = r - baixa + 0.72 * baixa;
      for (let j = 0; j < 3; j++) {
        // Pré-multiplicado como no shader; o ImageData quer a cor sem o alfa.
        const col = Math.min(a, (r > 0 ? (agua[j] ?? 0) * fator : 0) + (branco[j] ?? 1) * g);
        o[i + j] = Math.round((col / a) * 255);
      }
      o[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(saida, 0, 0);
}

/** Espera a Barlow 600 (senão mede com a fonte reserva e as letras ficam espaçadas). */
function carregarFonte(fonte: string, t: Tamanho): Promise<unknown> {
  return document.fonts.load(`600 ${t.fontePx}px ${fonte}`, 'Benchmaxxing').catch(() => undefined);
}

/**
 * Canvas novo a cada início: um canvas que já teve contexto WebGL (mesmo perdido) não aceita o 2D,
 * e o StrictMode monta duas vezes. A altura já fica reservada antes da fonte carregar, com a escala
 * estimada pela largura do contêiner ("Benchmaxxing" em Barlow 600 mede ~6,4 × o tamanho da fonte).
 */
function novoCanvas(caixa: HTMLElement, t: Tamanho): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.className = `${t.classe}-canvas`;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Benchmaxxing');
  const estimada = larguraIcone(t) + t.vao + t.fontePx * 6.4 + 2 * t.margemX;
  const escala = Math.min(1, Math.min(caixa.clientWidth || estimada, t.larguraMax) / estimada);
  cv.style.height = `${Math.round(altura(t) * escala)}px`;
  caixa.appendChild(cv);
  return cv;
}

function aplicarLayout(cv: HTMLCanvasElement, l: Layout, comCss: boolean) {
  const w = Math.max(1, Math.round(l.larguraCss * l.dpr));
  const h = Math.max(1, Math.round(l.alturaCss * l.dpr));
  if (comCss) {
    // O CSS sai dos pixels do aparelho: com DPR fracionário (1,25 no Windows) o canvas não estica e não borra.
    cv.style.width = `${w / l.dpr}px`;
    cv.style.height = `${h / l.dpr}px`;
  }
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
}

function mesmoLayout(a: Layout | null, b: Layout): boolean {
  return !!a && a.larguraCss === b.larguraCss && a.alturaCss === b.alturaCss && a.dpr === b.dpr;
}

/**
 * Chama `refazer` quando a largura do contêiner muda (no quadro seguinte: mudar a altura do canvas dentro
 * do próprio callback do ResizeObserver dá o aviso de laço) e quando o DPR muda sem mudar a largura (zoom do
 * navegador, troca de monitor). Devolve a função que para de ouvir.
 */
function ouvirTamanho(caixa: HTMLElement, refazer: () => void): () => void {
  let raf = 0;
  const pedir = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      refazer();
    });
  };
  const ro = new ResizeObserver(pedir);
  ro.observe(caixa);
  let mq: MediaQueryList | null = null;
  // A consulta vale só para o DPR atual: a cada troca, assina de novo com o valor novo.
  const ouvirDpr = () => {
    mq?.removeEventListener('change', aoMudarDpr);
    mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener('change', aoMudarDpr);
  };
  function aoMudarDpr() {
    ouvirDpr();
    pedir();
  }
  ouvirDpr();
  return () => {
    if (raf) cancelAnimationFrame(raf);
    ro.disconnect();
    mq?.removeEventListener('change', aoMudarDpr);
  };
}

/** A água parada (quadro final), em 2D, sem GPU: a conta do shader feita no processador. */
function iniciarParado(caixa: HTMLElement, fonte: string, t: Tamanho): () => void {
  const cv = novoCanvas(caixa, t);
  const ctx = cv.getContext('2d');
  const mascara = document.createElement('canvas');
  const mctx = mascara.getContext('2d', { willReadFrequently: true });
  const [cor = [1, 1, 1], branco = [1, 1, 1]] = lerCores(caixa, ['--brand', '--fg']);
  let vivo = true;
  let medidas: Medidas | null = null;
  let layout: Layout | null = null;

  const desenhar = () => {
    if (!ctx || !mctx || !medidas) return;
    const novo = calcularLayout(caixa.clientWidth, medidas, t);
    if (mesmoLayout(layout, novo)) return;
    layout = novo;
    aplicarLayout(cv, novo, true);
    aplicarLayout(mascara, novo, false);
    desenharLogo(mctx, novo, medidas, MASCARA, t);
    pintarAguaParada(ctx, mctx, t, cor, branco);
  };
  let pararDeOuvir = () => {};

  void carregarFonte(fonte, t).then(() => {
    if (!vivo) return;
    medidas = medir(fonte, t);
    desenhar();
    pararDeOuvir = ouvirTamanho(caixa, desenhar);
  });

  return () => {
    vivo = false;
    pararDeOuvir();
    cv.remove();
    mascara.width = 0;
    mascara.height = 0;
  };
}

/**
 * A água em WebGL, do começo até parar. Devolve null se não houver WebGL acelerado ou o shader não
 * compilar (aí quem chama desenha a água parada). `aoPerder`: o contexto caiu no meio (GPU reiniciada).
 */
function iniciarAgua(
  caixa: HTMLElement,
  fonte: string,
  t: Tamanho,
  aoPerder: () => void,
  aoTerminar: () => void,
): (() => void) | null {
  const cv = novoCanvas(caixa, t);
  // Sem aceleração de verdade (PC sem placa ou só renderização por software), dá null.
  const gl = cv.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) {
    cv.remove();
    return null;
  }

  const compilar = (tipo: number, src: string): WebGLShader | null => {
    const s = gl.createShader(tipo);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (import.meta.env.DEV && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('LogoAgua: o shader não compilou; fica a água parada.', gl.getShaderInfoLog(s));
    }
    return s;
  };
  const vs = compilar(gl.VERTEX_SHADER, VS);
  const fs = compilar(gl.FRAGMENT_SHADER, FS);
  const programa = gl.createProgram();
  const buffer = gl.createBuffer();
  const textura = gl.createTexture();
  if (vs && fs && programa) {
    gl.attachShader(programa, vs);
    gl.attachShader(programa, fs);
    gl.linkProgram(programa);
  }
  const mascara = document.createElement('canvas');
  const mctx = mascara.getContext('2d');

  // Limpeza completa: buffer, textura, programa e shaders apagados e o contexto liberado.
  const liberar = () => {
    gl.deleteBuffer(buffer);
    gl.deleteTexture(textura);
    gl.deleteProgram(programa);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cv.remove();
    mascara.width = 0;
    mascara.height = 0;
  };

  if (!mctx || !vs || !fs || !programa || !buffer || !textura || !gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    liberar();
    return null;
  }

  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(programa, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.disable(gl.BLEND);
  const uT = gl.getUniformLocation(programa, 't');
  const uR = gl.getUniformLocation(programa, 'r');

  // Cores dos tokens, lidas na hora (nenhuma cor escrita no TS), e o que não muda com o tempo.
  const [cor, branco] = lerCores(caixa, ['--brand', '--fg']);
  gl.uniform3fv(gl.getUniformLocation(programa, 'cor'), cor ?? [1, 1, 1]);
  gl.uniform3fv(gl.getUniformLocation(programa, 'branco'), branco ?? [1, 1, 1]);
  gl.uniform1f(gl.getUniformLocation(programa, 'escala'), t.escalaAgua);
  gl.uniform1f(gl.getUniformLocation(programa, 'piso'), t.piso);

  let vivo = true;
  let medidas: Medidas | null = null;
  let layout: Layout | null = null;
  let decorrido = 0;
  let ultimo: number | null = null;
  let raf = 0;
  let visivel = true;
  let pronta = false;

  const desenhar = () => {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(uR, cv.width, cv.height);
    gl.uniform1f(uT, tempoShader(decorrido));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const pausar = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ultimo = null;
  };

  // Parada (decorrido = FIM_MS), a água não pede mais quadro nenhum.
  const agendar = () => {
    if (raf || !vivo || !pronta || !visivel || document.hidden || decorrido >= FIM_MS) return;
    raf = requestAnimationFrame(quadro);
  };

  const quadro = (agora: number) => {
    raf = 0;
    if (ultimo !== null) decorrido = Math.min(FIM_MS, decorrido + Math.min(agora - ultimo, PASSO_MAX_MS));
    ultimo = agora;
    desenhar();
    if (decorrido >= FIM_MS) aoTerminar();
    agendar();
  };

  // A textura só é recriada quando a máscara muda (largura do contêiner, DPR ou fonte).
  const refazerMascara = () => {
    if (!medidas || gl.isContextLost()) return;
    const novo = calcularLayout(caixa.clientWidth, medidas, t);
    if (mesmoLayout(layout, novo)) return;
    layout = novo;
    aplicarLayout(cv, novo, true);
    aplicarLayout(mascara, novo, false);
    desenharLogo(mctx, novo, medidas, MASCARA, t);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mascara);
    pronta = true;
    desenhar(); // trocar o tamanho do canvas apaga o quadro: redesenha já, mesmo com a água parada
  };

  // Pausa fora da tela e com a aba oculta; o relógio da animação para junto.
  const io = new IntersectionObserver((entradas) => {
    visivel = entradas.some((e) => e.isIntersecting);
    if (visivel) agendar();
    else pausar();
  });
  let pararDeOuvir = () => {};
  const aoMudarAba = () => {
    if (document.hidden) pausar();
    else agendar();
  };
  const aoPerderContexto = () => {
    pausar();
    aoPerder();
  };
  cv.addEventListener('webglcontextlost', aoPerderContexto);
  document.addEventListener('visibilitychange', aoMudarAba);

  void carregarFonte(fonte, t).then(() => {
    if (!vivo) return;
    medidas = medir(fonte, t);
    refazerMascara();
    io.observe(cv);
    pararDeOuvir = ouvirTamanho(caixa, refazerMascara);
    agendar();
  });

  return () => {
    vivo = false;
    pausar();
    cv.removeEventListener('webglcontextlost', aoPerderContexto);
    document.removeEventListener('visibilitychange', aoMudarAba);
    io.disconnect();
    pararDeOuvir();
    liberar();
  };
}

interface Props {
  /** false: já tocou (ex.: voltou ao passo 1 da boas-vindas); mostra a água parada. */
  animar?: boolean;
  /** "grande": passo 1 da boas-vindas; "barra": topo da coluna das abas. */
  tamanho?: NomeTamanho;
}

export function LogoAgua({ animar = true, tamanho = 'grande' }: Props) {
  const reduzido = usePrefereMenosMovimento();
  // O contexto WebGL caiu no meio: daí em diante, a água parada em 2D.
  const [glPerdido, setGlPerdido] = useState(false);
  // A água já parou uma vez: ligar e desligar o movimento reduzido depois disso não toca de novo.
  const tocouRef = useRef(false);
  const caixaRef = useRef<HTMLDivElement>(null);
  const t = TAMANHOS[tamanho];

  // Layout effect: o canvas (que reserva a altura) entra antes da 1ª pintura, sem o conteúdo pular.
  useLayoutEffect(() => {
    const caixa = caixaRef.current;
    if (!caixa) return;
    const fonte = getComputedStyle(caixa).getPropertyValue('--fonte').trim() || 'Barlow, sans-serif';
    const mexer = animar && !reduzido && !glPerdido && !tocouRef.current;
    const terminou = () => {
      tocouRef.current = true;
    };
    const agua = mexer ? iniciarAgua(caixa, fonte, t, () => setGlPerdido(true), terminou) : null;
    return agua ?? iniciarParado(caixa, fonte, t);
  }, [reduzido, glPerdido, animar, t]);

  // O <canvas> (role="img", aria-label="Benchmaxxing") é criado pelo efeito: um novo a cada início.
  return <div ref={caixaRef} className={t.classe} />;
}
