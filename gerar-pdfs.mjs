import puppeteer from 'puppeteer';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// A4 em pixels a 96 DPI
// Retrato:  794 × 1123 px
// Paisagem: 1123 × 794 px
const A4 = {
  retrato:   { w: 794,  h: 1123 },
  paisagem:  { w: 1123, h: 794  },
};

// ─── CSS injetado para impressão ──────────────────────────────────────────────
function cssPrint(largura, altura) {
  return `
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0 !important; padding: 0 !important;
      background: white !important;
      overflow: hidden !important;
    }
    /* Remove estilos de tela */
    .page        { box-shadow: none !important; border-radius: 0 !important; width: ${largura}px !important; }
    .scale-wrapper { transform: none !important; margin: 0 !important; padding: 0 !important; width: ${largura}px !important; }
    h2.section-label { display: none !important; }
    /* Folder: força largura e altura exatas */
    .folder, .folder-verso {
      width: ${largura}px !important;
      min-height: ${altura}px !important;
      height: ${altura}px !important;
      margin: 0 !important;
      box-shadow: none !important;
      border-radius: 0 !important;
    }
    /* Colunas preenchem altura total */
    .folder > *, .folder-verso > * {
      min-height: ${altura}px !important;
    }
    /* Limita imagem do autoexame para caber na página */
    .autoexame-bloco-img {
      max-height: 110px !important;
      width: 100% !important;
      object-fit: contain !important;
    }
    /* Capa preenche altura */
    .capa { min-height: ${altura}px !important; }
    .verso-cta { min-height: ${altura}px !important; }
  `;
}

// ─── Gera um PDF ───────────────────────────────────────────────────────────────
async function gerarPDF({ arquivo, saida, paisagem = false, ocultarSeletores = [] }) {
  const formato = paisagem ? A4.paisagem : A4.retrato;

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: formato.w * 2, height: formato.h * 2, deviceScaleFactor: 2 });

    // Tenta localhost, cai para file://
    let url;
    try {
      const res = await fetch(`http://localhost:3000/${arquivo}`);
      url = res.ok
        ? `http://localhost:3000/${arquivo}`
        : `file:///C:/Users/User/Desktop/cloud/public/${arquivo}`;
    } catch {
      url = `file:///C:/Users/User/Desktop/cloud/public/${arquivo}`;
    }

    console.log(`   → ${url}`);
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });

    // Aguarda QR codes, fontes e imagens
    await new Promise(r => setTimeout(r, 3500));

    // Injeta CSS de impressão com dimensões exatas do A4
    await page.addStyleTag({ content: cssPrint(formato.w, formato.h) });

    // Oculta seções não desejadas
    if (ocultarSeletores.length > 0) {
      await page.evaluate((sels) => {
        sels.forEach(s => {
          const el = document.querySelector(s);
          if (el) el.style.display = 'none';
        });
      }, ocultarSeletores);
    }

    await new Promise(r => setTimeout(r, 400));

    const outputPath = join(__dirname, 'public', saida);

    await page.pdf({
      path: outputPath,
      format: 'A4',
      landscape: paisagem,
      printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    });

    const stats = await import('fs').then(m => m.promises.stat(outputPath));
    const kb = (stats.size / 1024).toFixed(0);
    console.log(`   ✅ ${saida}  (${kb} KB)`);
  } finally {
    await browser.close();
  }
}

// ─── Principal ─────────────────────────────────────────────────────────────────
(async () => {
  console.log('\n🖨️  Gerando PDFs para impressão...\n');
  try {

    console.log('📌 [1/3] Pôster / Mural — A4 retrato');
    await gerarPDF({
      arquivo: 'campanha-saude-mural.html',
      saida:   'campanha-saude-mural.pdf',
      paisagem: false,
    });

    console.log('📌 [2/3] Folder — Frente — A4 paisagem');
    await gerarPDF({
      arquivo:         'campanha-saude-folder.html',
      saida:           'campanha-saude-folder-frente.pdf',
      paisagem:        true,
      ocultarSeletores: ['.folder-verso'],
    });

    console.log('📌 [3/3] Folder — Verso — A4 paisagem');
    await gerarPDF({
      arquivo:         'campanha-saude-folder.html',
      saida:           'campanha-saude-folder-verso.pdf',
      paisagem:        true,
      ocultarSeletores: ['.folder'],
    });

    console.log('\n🎉 Concluído! Arquivos em public/:\n');
    console.log('   📄 campanha-saude-mural.pdf          — A4 retrato');
    console.log('   📄 campanha-saude-folder-frente.pdf  — A4 paisagem');
    console.log('   📄 campanha-saude-folder-verso.pdf   — A4 paisagem\n');

  } catch (err) {
    console.error('\n❌ Erro:', err.message);
    process.exit(1);
  }
})();
