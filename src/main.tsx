import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/300.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
// v0.10.0: fontes dos títulos dos temas com arte (OFL, offline). Só os pesos usados e só o latim; o
// japonês (o carimbo 桜 da Cerejeira, os rótulos e a onomatopeia do Mangá) vem de styles/fontes.css.
import '@fontsource/shippori-mincho-b1/latin-600.css';
import '@fontsource/shippori-mincho-b1/latin-800.css';
import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/saira-semi-condensed/latin-700.css';
import '@fontsource/saira-semi-condensed/latin-800.css';
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fraunces/latin-800.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import './styles/fontes.css';
import './index.css';
import './styles/tokens.css';
import './styles/temas.css';
// v0.12.0: uma arte por aba na Garagem, na Cerejeira e na Natureza, e a da tela cheia do Blender.
import './styles/decoracoes.css';
// v0.11.0: a transição entre temas (os ::view-transition-* da raiz).
import './styles/transicao.css';
import { Raiz } from './Raiz';
import { aplicarTema, temaGuardado } from './tema';

const raiz = document.getElementById('root');
if (!raiz) throw new Error('Elemento #root não encontrado');

// v0.10.0: o primeiro quadro ("Carregando…") já no tema da última abertura, não no Padrão. O modo
// relatório (o PDF) é sempre claro e põe o tema dele.
const temaAnterior = temaGuardado();
if (temaAnterior && !new URLSearchParams(window.location.search).has('relatorio')) aplicarTema(temaAnterior);

createRoot(raiz).render(
  <StrictMode>
    <Raiz />
  </StrictMode>,
);
