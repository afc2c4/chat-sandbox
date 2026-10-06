import { jsPDF } from 'jspdf';
import { marked } from 'marked';
import { Message } from '../types';

export type PdfLayoutStyle = 'formal' | 'didactic';

export interface StructuredPdfOptions {
  messages: Message[];
  title: string;
  author: string;
  layoutStyle: PdfLayoutStyle;
  summaryText?: string;
  includeCover: boolean;
  includeSummary: boolean;
  includeSystemInstruction?: boolean;
  systemInstruction?: string;
  usedModel: string;
  onProgress?: (progress: number, status: string) => void;
}

export interface ContinuousPdfOptions {
  messages: Message[];
  title: string;
  usedModel: string;
  systemInstruction?: string;
  onProgress?: (progress: number, status: string) => void;
}

/**
 * Remove marcadores de sintaxe markdown inline para renderização precisa em fontes vetoriais
 */
function cleanInlineFormatting(text: string): string {
  if (!text) return '';
  return text
    .replace(/\*\*\*(.*?)\*\*\*/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/___(.*?)___/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1 ($2)');
}

interface LayoutContext {
  doc: jsPDF;
  currentY: number;
  startX: number;
  maxWidth: number;
  isFormal: boolean;
  topContentY: number;
  bottomLimitY: number;
}

/**
 * Garante que o conteúdo não ultrapasse a margem inferior da página.
 * Quando o limite é atingido, adiciona uma nova página e reseta currentY para a margem superior.
 */
function ensurePageSpace(ctx: LayoutContext, neededHeight: number): boolean {
  if (ctx.currentY + neededHeight > ctx.bottomLimitY) {
    ctx.doc.addPage();
    ctx.currentY = ctx.topContentY;
    return true;
  }
  return false;
}

/**
 * Renderiza uma linha de texto com alinhamento justificado refinado ou alinhado à esquerda.
 * - Evita espaçamento exagerado (Tw desproporcional) só justificando linhas completas (>= 72% de largura).
 * - A última linha de qualquer parágrafo ou item é sempre alinhada à esquerda.
 */
function renderTextLine(
  doc: jsPDF,
  line: string,
  x: number,
  y: number,
  targetWidth: number,
  isLastLine: boolean
): void {
  const trimmed = line.trim();
  if (!trimmed) return;

  const lineWidth = doc.getTextWidth(trimmed);
  const fillRatio = lineWidth / targetWidth;

  if (!isLastLine && fillRatio >= 0.72 && trimmed.includes(' ')) {
    doc.text(trimmed, x, y, { align: 'justify', maxWidth: targetWidth });
  } else {
    doc.text(trimmed, x, y, { align: 'left' });
  }
}

/**
 * Renderizador de Títulos (H1, H2, H3, H4) com proteção contra títulos órfãos no fim da página
 */
function renderHeading(ctx: LayoutContext, token: any): void {
  const { doc, startX, maxWidth, isFormal } = ctx;
  const depth = token.depth || 1;
  const headingText = cleanInlineFormatting(token.text);

  if (depth === 1) {
    // Garante espaço para o título + linha decorativa + início do parágrafo seguinte
    ensurePageSpace(ctx, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(isFormal ? 15 : 49, isFormal ? 23 : 46, isFormal ? 42 : 129);
    const lines = doc.splitTextToSize(headingText, maxWidth);
    for (const l of lines) {
      ensurePageSpace(ctx, 6);
      doc.text(l, startX, ctx.currentY);
      ctx.currentY += 6;
    }
    doc.setDrawColor(isFormal ? 30 : 99, isFormal ? 58 : 102, isFormal ? 138 : 241);
    doc.setLineWidth(0.6);
    doc.line(startX, ctx.currentY - 1, startX + Math.min(maxWidth, 55), ctx.currentY - 1);
    ctx.currentY += 4;
  } else if (depth === 2) {
    ensurePageSpace(ctx, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(isFormal ? 30 : 67, isFormal ? 41 : 56, isFormal ? 59 : 202);
    const lines = doc.splitTextToSize(headingText, maxWidth);
    for (const l of lines) {
      ensurePageSpace(ctx, 5.5);
      doc.text(l, startX, ctx.currentY);
      ctx.currentY += 5.5;
    }
    ctx.currentY += 2.5;
  } else {
    ensurePageSpace(ctx, 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(isFormal ? 51 : 79, isFormal ? 65 : 70, isFormal ? 85 : 229);
    const lines = doc.splitTextToSize(headingText, maxWidth);
    for (const l of lines) {
      ensurePageSpace(ctx, 5);
      doc.text(l, startX, ctx.currentY);
      ctx.currentY += 5;
    }
    ctx.currentY += 2;
  }
}

/**
 * Renderizador de Parágrafos com margens rigorosas, texto justificado e quebra de página precisa
 */
function renderParagraph(ctx: LayoutContext, token: any): void {
  const { doc, startX, maxWidth } = ctx;
  const paraText = cleanInlineFormatting(token.text);
  if (!paraText.trim()) return;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59); // slate-800

  const lines = doc.splitTextToSize(paraText, maxWidth);
  for (let i = 0; i < lines.length; i++) {
    ensurePageSpace(ctx, 5.2);
    const line = lines[i];
    const isLastLine = i === lines.length - 1;

    renderTextLine(doc, line, startX, ctx.currentY, maxWidth, isLastLine);
    ctx.currentY += 5.2;
  }
  ctx.currentY += 2.5; // Espaçamento entre parágrafos
}

/**
 * Renderizador de Listas (Ordenadas e Marcadores) com recuo alinhado e texto justificado
 */
function renderList(ctx: LayoutContext, token: any): void {
  const { doc, startX, maxWidth, isFormal } = ctx;
  const items = token.items || [];
  const isOrdered = !!token.ordered;
  const prefixW = isOrdered ? 7.5 : 5.5;
  const bodyW = maxWidth - prefixW;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const itemText = cleanInlineFormatting(item.text);
    const prefix = isOrdered ? `${i + 1}.` : '•';

    const lines = doc.splitTextToSize(itemText, bodyW);
    ensurePageSpace(ctx, 5.5);

    // Marcador ou número na margem esquerda
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isOrdered ? 8.5 : 11);
    doc.setTextColor(isFormal ? 30 : 79, isFormal ? 58 : 70, isFormal ? 138 : 229);
    doc.text(prefix, startX + 1.5, ctx.currentY);

    // Texto com recuo uniforme
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);

    for (let l = 0; l < lines.length; l++) {
      ensurePageSpace(ctx, 5.2);
      const line = lines[l];
      const isLastLine = l === lines.length - 1;

      renderTextLine(doc, line, startX + prefixW + 1, ctx.currentY, bodyW, isLastLine);
      ctx.currentY += 5.2;
    }
    ctx.currentY += 1.5;
  }
  ctx.currentY += 2;
}

/**
 * Renderizador de Citações (Blockquotes) com borda lateral, fundo e controle de quebra de página
 */
function renderBlockquote(ctx: LayoutContext, token: any): void {
  const { doc, startX, maxWidth, isFormal } = ctx;
  const quoteText = cleanInlineFormatting(token.text);
  const quoteW = maxWidth - 12;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(quoteText, quoteW);
  if (lines.length === 0) return;

  const lineHeight = 5.2;
  // Garante espaço para ao menos as primeiras linhas da citação
  ensurePageSpace(ctx, Math.min(18, lines.length * lineHeight + 4));

  for (let l = 0; l < lines.length; l++) {
    ensurePageSpace(ctx, lineHeight);
    const line = lines[l];
    const isLastLine = l === lines.length - 1;

    // Fundo suave e barra lateral esquerda em cada linha
    doc.setFillColor(248, 250, 252);
    doc.rect(startX, ctx.currentY - 3.8, maxWidth, lineHeight, 'F');
    doc.setDrawColor(isFormal ? 30 : 99, isFormal ? 58 : 102, isFormal ? 138 : 241);
    doc.setLineWidth(1.2);
    doc.line(startX, ctx.currentY - 3.8, startX, ctx.currentY + 1.4);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);

    renderTextLine(doc, line, startX + 6, ctx.currentY, quoteW, isLastLine);
    ctx.currentY += lineHeight;
  }
  ctx.currentY += 3;
}

/**
 * Renderizador de Tabelas com suporte a células multilinha, cabeçalho repetido e quebra de página
 */
function renderTable(ctx: LayoutContext, token: any): void {
  const { doc, startX, maxWidth, topContentY, bottomLimitY, isFormal } = ctx;
  const headers = (token.header || []).map((h: any) => cleanInlineFormatting(typeof h === 'string' ? h : h.text));
  const rows = (token.rows || []).map((r: any) => r.map((c: any) => cleanInlineFormatting(typeof c === 'string' ? c : c.text)));
  const numCols = headers.length;
  if (numCols === 0) return;

  const colW = maxWidth / numCols;
  const cellPadding = 2.5;
  const cellTextW = colW - (cellPadding * 2);

  const drawTableHeader = () => {
    doc.setFillColor(isFormal ? 241 : 238, isFormal ? 245 : 242, isFormal ? 249 : 255);
    doc.rect(startX, ctx.currentY, maxWidth, 7.5, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.rect(startX, ctx.currentY, maxWidth, 7.5, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(isFormal ? 15 : 49, isFormal ? 23 : 46, isFormal ? 42 : 129);

    for (let c = 0; c < numCols; c++) {
      const colX = startX + c * colW;
      if (c > 0) doc.line(colX, ctx.currentY, colX, ctx.currentY + 7.5);
      const cellLines = doc.splitTextToSize(headers[c] || '', cellTextW);
      doc.text(cellLines[0] || '', colX + cellPadding, ctx.currentY + 5);
    }
    ctx.currentY += 7.5;
  };

  // Garante espaço para cabeçalho + ao menos a primeira linha da tabela
  ensurePageSpace(ctx, 16);
  drawTableHeader();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);

  for (let r = 0; r < rows.length; r++) {
    const rowData = rows[r];
    const cellsSplit = rowData.map((val: string) => doc.splitTextToSize(val || '', cellTextW));
    const maxLines = Math.max(1, ...cellsSplit.map((lines: string[]) => lines.length));
    const rowH = Math.max(7, maxLines * 4.2 + 2.8);

    // Se ultrapassar o limite inferior, quebra a página e repete o cabeçalho
    if (ctx.currentY + rowH > bottomLimitY) {
      ctx.doc.addPage();
      ctx.currentY = topContentY;
      drawTableHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
    }

    if (r % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(startX, ctx.currentY, maxWidth, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.rect(startX, ctx.currentY, maxWidth, rowH, 'S');

    for (let c = 0; c < numCols; c++) {
      const colX = startX + c * colW;
      if (c > 0) doc.line(colX, ctx.currentY, colX, ctx.currentY + rowH);
      const lines = cellsSplit[c] || [];
      let cellY = ctx.currentY + 4.5;
      for (const line of lines) {
        doc.text(line, colX + cellPadding, cellY);
        cellY += 4.2;
      }
    }
    ctx.currentY += rowH;
  }
  ctx.currentY += 4;
}

/**
 * Renderizador de Blocos de Código (Code) com paginação por partes, fundo escuro e sem estouro de página
 */
function renderCodeBlock(ctx: LayoutContext, token: any): void {
  const { doc, startX, maxWidth, topContentY, bottomLimitY } = ctx;
  const lang = (token.lang || '').toUpperCase();
  const codeText = token.text || '';
  const rawLines = codeText.split('\n');
  const wrappedLines: string[] = [];

  const codeMaxWidth = maxWidth - 10;
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);

  for (const rawL of rawLines) {
    if (doc.getTextWidth(rawL) > codeMaxWidth) {
      const chunks = doc.splitTextToSize(rawL, codeMaxWidth);
      wrappedLines.push(...chunks);
    } else {
      wrappedLines.push(rawL);
    }
  }

  const lineHeight = 4.3;
  const headerHeight = lang ? 8.5 : 4;
  const paddingBottom = 4;

  // Se faltar espaço para ao menos 4 linhas na página atual, salta para a próxima
  ensurePageSpace(ctx, Math.min(24, headerHeight + wrappedLines.length * lineHeight + paddingBottom));

  let lineIdx = 0;
  let isFirstPage = true;

  while (lineIdx < wrappedLines.length) {
    const currentHeaderH = (isFirstPage && lang) ? headerHeight : (isFirstPage ? 4 : 6);
    const availableSpace = bottomLimitY - ctx.currentY - currentHeaderH - paddingBottom;
    const linesThatFit = Math.max(1, Math.floor(availableSpace / lineHeight));
    const linesToRender = wrappedLines.slice(lineIdx, lineIdx + linesThatFit);

    const chunkBoxHeight = currentHeaderH + linesToRender.length * lineHeight + paddingBottom;

    // Desenha o fundo escuro delimitado à página atual
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(startX, ctx.currentY, maxWidth, chunkBoxHeight, 'F');

    let textY = ctx.currentY + 4;

    if (isFirstPage && lang) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text(`[ ${lang} ]`, startX + 5, textY + 1);
      doc.setDrawColor(51, 65, 85);
      doc.setLineWidth(0.3);
      doc.line(startX + 5, textY + 3.5, startX + maxWidth - 5, textY + 3.5);
      textY += 6.5;
    } else if (!isFirstPage) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`[ ${lang || 'CÓDIGO'} • CONTINUAÇÃO ]`, startX + 5, textY);
      textY += 4.5;
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(241, 245, 249); // slate-100

    for (const codeLine of linesToRender) {
      doc.text(codeLine, startX + 5, textY);
      textY += lineHeight;
    }

    ctx.currentY += chunkBoxHeight;
    lineIdx += linesToRender.length;
    isFirstPage = false;

    // Se ainda houver linhas restantes, cria nova página e reseta para a margem superior
    if (lineIdx < wrappedLines.length) {
      ctx.doc.addPage();
      ctx.currentY = topContentY;
    }
  }

  ctx.currentY += 4; // Margem após o bloco de código
}

/**
 * Renderizador mestre de tokens Markdown para PDF com alinhamento justificado e gestão de quebras de página
 */
function renderMarkdownTokens(ctx: LayoutContext, markdown: string): void {
  if (!markdown || !markdown.trim()) return;

  const { doc, startX, maxWidth } = ctx;
  const tokens = marked.lexer(markdown);

  for (const token of tokens) {
    if (token.type === 'space') {
      ctx.currentY += 2;
      continue;
    }

    if (token.type === 'hr') {
      ensurePageSpace(ctx, 6);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.line(startX, ctx.currentY, startX + maxWidth, ctx.currentY);
      ctx.currentY += 5;
      continue;
    }

    if (token.type === 'heading') {
      renderHeading(ctx, token);
      continue;
    }

    if (token.type === 'paragraph') {
      renderParagraph(ctx, token);
      continue;
    }

    if (token.type === 'list') {
      renderList(ctx, token);
      continue;
    }

    if (token.type === 'blockquote') {
      renderBlockquote(ctx, token);
      continue;
    }

    if (token.type === 'table') {
      renderTable(ctx, token);
      continue;
    }

    if (token.type === 'code') {
      renderCodeBlock(ctx, token);
      continue;
    }
  }
}

/**
 * GERAÇÃO DE PDF ESTRUTURADO DE ALTA FIDELIDADE
 * Margens limpas (18mm), texto 100% justificado e alinhado, e quebra de página automática rigorosa.
 */
export async function generateStructuredPdf(options: StructuredPdfOptions): Promise<void> {
  const {
    messages,
    title,
    author,
    layoutStyle,
    summaryText,
    includeCover,
    includeSummary,
    includeSystemInstruction,
    systemInstruction,
    usedModel,
    onProgress
  } = options;

  onProgress?.(10, 'Iniciando documento PDF vetorial...');
  await new Promise(r => setTimeout(r, 20));

  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 18; // Margem lateral de 18mm
  const usableWidth = pageWidth - 2 * marginX; // 174mm de área útil de conteúdo

  // Limites rigorosos para cabeçalho, conteúdo e rodapé
  const topContentY = 22;   // Início do conteúdo após o cabeçalho running (margem superior de 22mm)
  const bottomLimitY = 268; // Fim do conteúdo antes do rodapé running (margem inferior com 12mm de respiro)

  const isFormal = layoutStyle === 'formal';
  const formattedDate = new Date().toLocaleDateString('pt-BR');
  const formattedTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const ctx: LayoutContext = {
    doc,
    currentY: topContentY,
    startX: marginX,
    maxWidth: usableWidth,
    isFormal,
    topContentY,
    bottomLimitY
  };

  // --- 1. CAPA DO DOCUMENTO ---
  if (includeCover) {
    onProgress?.(20, 'Gerando capa do relatório...');

    if (isFormal) {
      // CAPA FORMAL / CORPORATIVA
      doc.setDrawColor(15, 23, 42); // slate-900
      doc.setLineWidth(1.2);
      doc.line(marginX, 20, pageWidth - marginX, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text('RELATÓRIO TÉCNICO & EXECUTIVO • DOCUMENTO OFICIAL', marginX, 26);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`EMISSÃO: ${formattedDate} ${formattedTime}`, pageWidth - marginX, 26, { align: 'right' });

      // Bloco do Título Central dinâmico
      let coverY = 75;
      doc.setFillColor(30, 58, 138); // blue-900
      doc.rect(marginX, coverY - 6, 6, 22, 'F');

      doc.setFont('times', 'bold');
      doc.setFontSize(24);
      doc.setTextColor(15, 23, 42);
      const titleLines = doc.splitTextToSize(title, usableWidth - 12);
      doc.text(titleLines, marginX + 10, coverY);
      coverY += Math.max(24, titleLines.length * 8.5 + 8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(71, 85, 105);
      const subtitle = 'Consolidação executiva de interações, decisões e orientações técnicas desenvolvidas via Inteligência Artificial.';
      const subLines = doc.splitTextToSize(subtitle, usableWidth);
      doc.text(subLines, marginX, coverY);
      coverY += subLines.length * 5.5 + 14;

      // Tabela de Metadados Executiva posicionada sem sobreposição
      const metaBoxY = Math.max(coverY, 155);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.4);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(marginX, metaBoxY, usableWidth, 64, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text('METADADOS DO DOCUMENTO', marginX + 6, metaBoxY + 8);
      doc.line(marginX + 6, metaBoxY + 11, pageWidth - marginX - 6, metaBoxY + 11);

      const metadataRows = [
        ['Responsável / Emissor:', author || 'Equipe / Usuário'],
        ['Data & Horário:', `${formattedDate} às ${formattedTime}`],
        ['Modelo de IA:', usedModel],
        ['Escopo Selecionado:', `${messages.length} bloco(s) de mensagem`],
        ['Formato & Layout:', 'Formal / Relatório Corporativo']
      ];

      let rowY = metaBoxY + 18;
      metadataRows.forEach(([label, value]) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text(label, marginX + 8, rowY);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(value, marginX + 55, rowY);
        rowY += 8.5;
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.line(marginX, pageHeight - 20, pageWidth - marginX, pageHeight - 20);
      doc.text('DOCUMENTO EXECUTIVO GERADO VIA AI STUDIO • USO INTERNO E CONFIDENCIAL', marginX, pageHeight - 15);

    } else {
      // CAPA DIDÁTICA / EDUCACIONAL
      doc.setFillColor(79, 70, 229); // indigo-600
      doc.roundedRect(marginX, 20, usableWidth, 22, 3, 3, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text('GUIA DE ESTUDOS & CADERNO DIDÁTICO', marginX + 8, 30);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(224, 231, 255);
      doc.text('Material de Aprendizagem e Consulta', marginX + 8, 36);

      let coverY = 70;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(23);
      doc.setTextColor(30, 27, 75);
      const titleLines = doc.splitTextToSize(title, usableWidth);
      doc.text(titleLines, marginX, coverY);
      coverY += titleLines.length * 8.5 + 8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(67, 56, 202);
      const subText = 'Caderno estruturado com perguntas do estudante, respostas aprofundadas do tutor de IA e tópicos essenciais para estudo.';
      const subLines = doc.splitTextToSize(subText, usableWidth);
      doc.text(subLines, marginX, coverY);
      coverY += subLines.length * 5.5 + 14;

      const cardBoxY = Math.max(coverY, 145);
      const cardW = (usableWidth - 8) / 2;
      const cardH = 34;

      const didacticCards = [
        { label: 'Estudante / Pesquisador', val: author || 'Estudante', x: marginX, y: cardBoxY, bg: [245, 243, 255] },
        { label: 'Tutor Virtual (IA)', val: usedModel, x: marginX + cardW + 8, y: cardBoxY, bg: [238, 242, 255] },
        { label: 'Data da Sessão', val: `${formattedDate} (${formattedTime})`, x: marginX, y: cardBoxY + cardH + 6, bg: [238, 242, 255] },
        { label: 'Conteúdo Mapeado', val: `${messages.length} bloco(s) de estudo`, x: marginX + cardW + 8, y: cardBoxY + cardH + 6, bg: [245, 243, 255] }
      ];

      didacticCards.forEach(c => {
        doc.setFillColor(c.bg[0], c.bg[1], c.bg[2]);
        doc.setDrawColor(199, 210, 254);
        doc.setLineWidth(0.4);
        doc.roundedRect(c.x, c.y, cardW, cardH, 3, 3, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(79, 70, 229);
        doc.text(c.label, c.x + 5, c.y + 10);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 27, 75);
        const linesVal = doc.splitTextToSize(c.val, cardW - 10);
        doc.text(linesVal, c.x + 5, c.y + 20);
      });

      const tipY = cardBoxY + cardH * 2 + 16;
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(245, 158, 11);
      doc.roundedRect(marginX, tipY, usableWidth, 18, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(180, 83, 9);
      doc.text('DICA DE ESTUDO & REVISÃO:', marginX + 6, tipY + 7);

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(146, 64, 14);
      doc.text('Utilize este material para revisar os conceitos, exercitar o código e aprofundar seu aprendizado.', marginX + 6, tipY + 13);
    }

    // Pula para a próxima página após a capa
    doc.addPage();
    ctx.currentY = topContentY;
  }

  // --- 2. SUMÁRIO EXECUTIVO / DIDÁTICO (JUSTIFICADO E ALINHADO) ---
  if (includeSummary && summaryText?.trim()) {
    onProgress?.(35, 'Renderizando sumário sintetizado pela IA...');
    await new Promise(r => setTimeout(r, 15));

    if (isFormal) {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.6);
      doc.line(marginX, ctx.currentY, marginX + 40, ctx.currentY);
      ctx.currentY += 5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text('SEÇÃO I • SÍNTESE EXECUTIVA', marginX, ctx.currentY);
      ctx.currentY += 8;

      doc.setFont('times', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(15, 23, 42);
      doc.text('Sumário Executivo da Conversa', marginX, ctx.currentY);
      ctx.currentY += 10;
    } else {
      doc.setFillColor(79, 70, 229);
      doc.roundedRect(marginX, ctx.currentY, usableWidth, 13, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text('O QUE APRENDEMOS NESTA SESSÃO (RESUMO DIDÁTICO)', marginX + 6, ctx.currentY + 8.5);
      ctx.currentY += 18;
    }

    renderMarkdownTokens(ctx, summaryText);
    ctx.currentY += 8;
  }

  // --- 3. INSTRUÇÃO DO SISTEMA ---
  if (includeSystemInstruction && systemInstruction?.trim()) {
    const sysLines = doc.splitTextToSize(systemInstruction, usableWidth - 10);
    const boxHeight = Math.min(30, sysLines.length * 4.4 + 10);
    ensurePageSpace(ctx, boxHeight + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, ctx.currentY, usableWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(67, 56, 202);
    doc.text('DIRETRIZES DO SISTEMA (SYSTEM INSTRUCTION):', marginX + 5, ctx.currentY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    let lineY = ctx.currentY + 10.5;
    const maxVisibleLines = Math.floor((boxHeight - 11) / 4.4);
    for (let i = 0; i < Math.min(sysLines.length, maxVisibleLines); i++) {
      doc.text(sysLines[i], marginX + 5, lineY);
      lineY += 4.4;
    }
    ctx.currentY += boxHeight + 6;
  }

  // --- 4. LISTA DAS MENSAGENS SELECIONADAS ---
  const totalMsgs = messages.length;
  for (let mIdx = 0; mIdx < totalMsgs; mIdx++) {
    const msg = messages[mIdx];
    const isUser = msg.role === 'user';
    const content = msg.versions[msg.activeVersionIndex] || '';

    const percent = 40 + Math.round((mIdx / totalMsgs) * 55);
    onProgress?.(percent, `Formatando bloco ${mIdx + 1} de ${totalMsgs} com texto alinhado e justificado...`);
    await new Promise(r => setTimeout(r, 6));

    // Garante espaço para o cabeçalho do bloco (12mm) + ao menos 3 linhas de texto (16mm)
    // Se faltar espaço no fim da página, pula para a próxima página para não deixar cabeçalho órfão
    ensurePageSpace(ctx, 28);

    // Barra de Cabeçalho do Bloco
    if (isFormal) {
      doc.setFillColor(isUser ? 241 : 248, isUser ? 245 : 250, isUser ? 249 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.4);
      doc.roundedRect(marginX, ctx.currentY, usableWidth, 9.5, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(isUser ? 15 : 30, isUser ? 23 : 58, isUser ? 42 : 138);
      doc.text(isUser ? 'REQUISITO / CONSULTA DO USUÁRIO' : 'PARECER TÉCNICO / RESPOSTA DA IA', marginX + 5, ctx.currentY + 6.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      const blockLabel = `Bloco #${mIdx + 1}${msg.versions.length > 1 ? ` (v${msg.activeVersionIndex + 1}/${msg.versions.length})` : ''}`;
      doc.text(blockLabel, pageWidth - marginX - 4, ctx.currentY + 6.2, { align: 'right' });
      ctx.currentY += 13.5;
    } else {
      // Header Didático
      doc.setFillColor(isUser ? 245 : 238, isUser ? 243 : 242, isUser ? 255 : 255);
      doc.setDrawColor(isUser ? 196 : 199, isUser ? 181 : 210, isUser ? 253 : 254);
      doc.setLineWidth(0.5);
      doc.roundedRect(marginX, ctx.currentY, usableWidth, 10, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(isUser ? 88 : 49, isUser ? 28 : 46, isUser ? 135 : 129);
      doc.text(isUser ? 'DÚVIDA DO ESTUDANTE / QUESTÃO' : 'EXPLICAÇÃO DO TUTOR IA & RESOLUÇÃO', marginX + 5, ctx.currentY + 6.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(124, 58, 237);
      const blockLabel = `Bloco de Estudo #${mIdx + 1}`;
      doc.text(blockLabel, pageWidth - marginX - 4, ctx.currentY + 6.5, { align: 'right' });
      ctx.currentY += 14;
    }

    // Renderiza o markdown justificado e alinhado da mensagem
    renderMarkdownTokens(ctx, content);

    // Divisor sutil entre mensagens
    ctx.currentY += 3;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, ctx.currentY, pageWidth - marginX, ctx.currentY);
    ctx.currentY += 7;
  }

  // --- 5. CABEÇALHOS E RODAPÉS DE PÁGINA COM MARGENS RIGOROSAS ---
  onProgress?.(96, 'Numerando páginas e finalizando documento...');
  const totalPages = doc.getNumberOfPages();
  const startPageNum = includeCover ? 2 : 1;

  for (let p = startPageNum; p <= totalPages; p++) {
    doc.setPage(p);

    // Running Header a 11mm do topo (linha em 14mm, conteúdo começa em 22mm)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    const headerTitle = title.length > 42 ? title.slice(0, 42) + '...' : title;
    doc.text(headerTitle, marginX, 11);
    doc.text(
      isFormal ? 'RELATÓRIO EXECUTIVO' : 'CADERNO DIDÁTICO',
      pageWidth - marginX,
      11,
      { align: 'right' }
    );
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, 14, pageWidth - marginX, 14);

    // Running Footer a 285mm (linha em 280mm, limite de conteúdo termina em 268mm)
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, 280, pageWidth - marginX, 280);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Gerado via AI Studio • ${formattedDate}`, marginX, 285);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, 285, { align: 'right' });
  }

  const safeName = title.toLowerCase().replace(/[^a-z0-9]/gi, '-').slice(0, 30) || 'conversa';
  const fileName = `${safeName}-${layoutStyle}-${new Date().toISOString().slice(0, 10)}.pdf`;

  onProgress?.(100, 'Download pronto!');
  doc.save(fileName);
}

/**
 * GERAÇÃO DE PDF CONTÍNUO (ALINHADO, JUSTIFICADO E COM QUEBRA LIMPA DE PÁGINA)
 */
export async function generateContinuousPdf(options: ContinuousPdfOptions): Promise<void> {
  const { messages, title, usedModel, systemInstruction, onProgress } = options;

  onProgress?.(10, 'Iniciando exportação contínua...');
  await new Promise(r => setTimeout(r, 20));

  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 18;
  const usableWidth = pageWidth - 2 * marginX;

  const topContentY = 22;
  const bottomLimitY = 268;

  const formattedDate = new Date().toLocaleDateString('pt-BR');
  const formattedTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const ctx: LayoutContext = {
    doc,
    currentY: topContentY,
    startX: marginX,
    maxWidth: usableWidth,
    isFormal: true,
    topContentY,
    bottomLimitY
  };

  // Cabeçalho Contínuo Superior
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(title || 'Histórico de Conversa', marginX, ctx.currentY);
  ctx.currentY += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Gerado em ${formattedDate} às ${formattedTime} • Modelo: ${usedModel} • ${messages.length} mensagens`, marginX, ctx.currentY);
  ctx.currentY += 5;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.line(marginX, ctx.currentY, pageWidth - marginX, ctx.currentY);
  ctx.currentY += 8;

  // Instrução do Sistema
  if (systemInstruction?.trim()) {
    const sysLines = doc.splitTextToSize(systemInstruction, usableWidth - 8);
    const boxHeight = Math.min(26, sysLines.length * 4.4 + 9);
    ensurePageSpace(ctx, boxHeight + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, ctx.currentY, usableWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(79, 70, 229);
    doc.text('Instrução do Sistema:', marginX + 4, ctx.currentY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    let lineY = ctx.currentY + 9.5;
    const maxLines = Math.floor((boxHeight - 10) / 4.4);
    for (let i = 0; i < Math.min(sysLines.length, maxLines); i++) {
      doc.text(sysLines[i], marginX + 4, lineY);
      lineY += 4.4;
    }
    ctx.currentY += boxHeight + 6;
  }

  // Lista contínua de mensagens com renderização justificada
  const total = messages.length;
  for (let i = 0; i < total; i++) {
    const msg = messages[i];
    const isUser = msg.role === 'user';
    const text = msg.versions[msg.activeVersionIndex] || '';

    const percent = 20 + Math.round((i / total) * 75);
    onProgress?.(percent, `Renderizando mensagem ${i + 1} de ${total} com texto justificado...`);
    await new Promise(r => setTimeout(r, 5));

    // Garante espaço para o cabeçalho e ao menos as 3 primeiras linhas
    ensurePageSpace(ctx, 24);

    // Faixa da mensagem
    doc.setFillColor(isUser ? 241 : 255, isUser ? 245 : 255, isUser ? 249 : 255);
    doc.setDrawColor(isUser ? 79 : 2, isUser ? 70 : 132, isUser ? 229 : 199);
    doc.setLineWidth(isUser ? 0.8 : 0.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(isUser ? 79 : 2, isUser ? 70 : 132, isUser ? 229 : 199);
    doc.text(isUser ? '👤 Você' : '🤖 IA Gemini', marginX + 2, ctx.currentY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const label = `#${i + 1}${msg.versions.length > 1 ? ` (v${msg.activeVersionIndex + 1}/${msg.versions.length})` : ''}`;
    doc.text(label, pageWidth - marginX, ctx.currentY, { align: 'right' });
    ctx.currentY += 6;

    // Renderiza o markdown real justificado
    renderMarkdownTokens(ctx, text);

    ctx.currentY += 3;
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.3);
    doc.line(marginX, ctx.currentY, pageWidth - marginX, ctx.currentY);
    ctx.currentY += 6;
  }

  // Rodapé com número de páginas e margens consistentes
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, 280, pageWidth - marginX, 280);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Histórico Contínuo • ${formattedDate}`, marginX, 285);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, 285, { align: 'right' });
  }

  onProgress?.(100, 'Concluído!');
  const finalDate = new Date().toISOString().slice(0, 10);
  doc.save(`historico-chat-continuo-${finalDate}.pdf`);
}

/**
 * GERAÇÃO DE DOCUMENTO HTML IMPRESSO PARA O NAVEGADOR (COM JUSTIFICAÇÃO E MARGENS REAIS)
 */
export function generatePrintableHtml(options: {
  messages: Message[];
  title: string;
  author: string;
  layoutStyle: PdfLayoutStyle;
  summaryText?: string;
  includeCover: boolean;
  includeSummary: boolean;
  includeSystemInstruction?: boolean;
  systemInstruction?: string;
  usedModel: string;
}): string {
  const {
    messages,
    title,
    author,
    layoutStyle,
    summaryText,
    includeCover,
    includeSummary,
    includeSystemInstruction,
    systemInstruction,
    usedModel
  } = options;

  const isFormal = layoutStyle === 'formal';
  const formattedDate = new Date().toLocaleDateString('pt-BR');
  const formattedTime = new Date().toLocaleTimeString('pt-BR');

  const renderMd = (md: string) => {
    try {
      return marked.parse(md || '');
    } catch {
      return md || '';
    }
  };

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${title} - ${isFormal ? 'Relatório Formal' : 'Caderno Didático'}</title>
  <style>
    @page {
      margin: 18mm 18mm 20mm 18mm;
      size: A4 portrait;
    }
    * { box-sizing: border-box; }
    body {
      font-family: ${isFormal ? 'Georgia, "Times New Roman", serif' : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'};
      color: #0f172a;
      background: #ffffff;
      line-height: 1.65;
      margin: 0;
      padding: 0;
    }
    p {
      text-align: justify;
      text-justify: inter-word;
      hyphens: auto;
      margin-top: 0;
      margin-bottom: 12px;
    }
    li {
      text-align: justify;
      text-justify: inter-word;
      margin-bottom: 5px;
    }
    .cover-page {
      min-height: 90vh;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: ${isFormal ? '2px solid #0f172a' : '3px solid #6366f1'};
      border-radius: ${isFormal ? '0' : '16px'};
      background: ${isFormal ? '#ffffff' : 'linear-gradient(145deg, #ffffff 0%, #eef2ff 100%)'};
      padding: 40px;
      page-break-after: always;
      break-after: page;
      margin-bottom: 28px;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: bold;
      letter-spacing: 1px;
      background: ${isFormal ? '#e2e8f0' : '#4f46e5'};
      color: ${isFormal ? '#0f172a' : '#ffffff'};
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 24px;
      font-size: 13px;
    }
    .meta-table td {
      padding: 10px 12px;
      border-bottom: 1px solid #e2e8f0;
    }
    .meta-table td:first-child {
      font-weight: bold;
      color: #64748b;
      width: 35%;
    }
    .summary-box {
      background: ${isFormal ? '#f8fafc' : '#f5f3ff'};
      border: 1px solid ${isFormal ? '#cbd5e1' : '#ddd6fe'};
      border-left: 5px solid ${isFormal ? '#1e3a8a' : '#6366f1'};
      border-radius: 8px;
      padding: 20px 24px;
      margin: 24px 0;
      font-size: 14px;
    }
    .message-card {
      border: 1px solid ${isFormal ? '#e2e8f0' : '#c7d2fe'};
      border-radius: ${isFormal ? '6px' : '12px'};
      margin-bottom: 22px;
      page-break-inside: auto;
      break-inside: auto;
      overflow: hidden;
      background: #ffffff;
    }
    .message-card.user {
      background: ${isFormal ? '#ffffff' : '#faf5ff'};
    }
    .message-header {
      padding: 9px 18px;
      background: ${isFormal ? '#f1f5f9' : '#eef2ff'};
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
      font-weight: bold;
      display: flex;
      justify-content: space-between;
      color: ${isFormal ? '#0f172a' : '#312e81'};
      page-break-after: avoid;
      break-after: avoid;
    }
    .message-body {
      padding: 18px 22px;
      font-size: 13.5px;
      line-height: 1.65;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 14px 0;
      font-size: 12.5px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 8px 12px;
      text-align: left;
    }
    th {
      background: #f1f5f9;
      font-weight: bold;
      color: #0f172a;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    pre {
      background: #0f172a;
      color: #f8fafc;
      padding: 14px 18px;
      border-radius: 8px;
      font-family: ui-monospace, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.5;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    code {
      font-family: ui-monospace, Menlo, Monaco, Consolas, monospace;
      background: #f1f5f9;
      color: #0f172a;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 12px;
    }
    pre code {
      background: transparent;
      color: inherit;
      padding: 0;
    }
    blockquote {
      background: #f8fafc;
      border-left: 4px solid #6366f1;
      padding: 10px 16px;
      margin: 12px 0;
      font-style: italic;
      color: #475569;
    }
    ul, ol {
      margin: 10px 0;
      padding-left: 24px;
    }
    h1, h2, h3, h4 {
      margin-top: 18px;
      margin-bottom: 8px;
      color: #0f172a;
      page-break-after: avoid;
      break-after: avoid;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  ${includeCover ? `
  <div class="cover-page">
    <div>
      <span class="badge">${isFormal ? 'RELATÓRIO TÉCNICO & EXECUTIVO' : 'GUIA DE ESTUDOS & CADERNO DIDÁTICO'}</span>
      <h1 style="font-size: 30px; margin: 26px 0 10px 0;">${title}</h1>
      <p style="color: #64748b; font-size: 14px;">Consolidação completa de histórico de conversa com Inteligência Artificial.</p>
    </div>

    <div>
      <table class="meta-table">
        <tr><td>Responsável / Autor:</td><td>${author || 'Equipe / Usuário'}</td></tr>
        <tr><td>Data de Emissão:</td><td>${formattedDate} às ${formattedTime}</td></tr>
        <tr><td>Modelo de IA Utilizado:</td><td>${usedModel}</td></tr>
        <tr><td>Escopo de Mensagens:</td><td>${messages.length} bloco(s) documentados</td></tr>
      </table>
      <div style="margin-top: 24px; font-size: 11px; color: #94a3b8; text-align: center;">
        DOCUMENTO FORMATADO E VETORIZADO VIA AI STUDIO PLATFORM
      </div>
    </div>
  </div>` : ''}

  ${includeSummary && summaryText ? `
  <div class="summary-box">
    <h2 style="font-size: 17px; margin: 0 0 10px 0; color: ${isFormal ? '#1e3a8a' : '#4338ca'};">
      ${isFormal ? '📌 Sumário Executivo da Conversa' : '💡 O Que Aprendemos Nesta Sessão'}
    </h2>
    <div>${renderMd(summaryText)}</div>
  </div>` : ''}

  ${includeSystemInstruction && systemInstruction ? `
  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #6366f1; padding: 12px 18px; margin-bottom: 20px; font-size: 12px; border-radius: 6px;">
    <strong>Instrução do Sistema (System Instruction):</strong>
    <p style="margin: 4px 0 0 0; color: #475569;">${systemInstruction}</p>
  </div>` : ''}

  <div>
    ${messages.map((m, idx) => `
      <div class="message-card ${m.role}">
        <div class="message-header">
          <span>${m.role === 'user' ? '👤 Pergunta do Usuário' : '🤖 Parecer do Assistente IA'}</span>
          <span>Bloco #${idx + 1}</span>
        </div>
        <div class="message-body">
          ${renderMd(m.versions[m.activeVersionIndex] || '')}
        </div>
      </div>
    `).join('')}
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 150);
    };
  </script>
</body>
</html>`;
}
