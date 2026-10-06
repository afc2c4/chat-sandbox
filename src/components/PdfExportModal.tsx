import React, { useState, useEffect } from 'react';
import { 
  Check, 
  X, 
  Sparkles, 
  RefreshCw, 
  Printer, 
  Download, 
  BookOpen, 
  Briefcase, 
  CheckSquare, 
  Layers,
  Eye,
  FileCheck
} from 'lucide-react';
import { Message } from '../types';
import { generateStructuredPdf, generateContinuousPdf, generatePrintableHtml, PdfLayoutStyle } from '../utils/pdfGenerator';

export type { PdfLayoutStyle };

interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  messages: Message[];
  conversationTitle: string;
  usedModel: string;
  systemInstruction?: string;
  onExportLegacyContinuous: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  onClose,
  messages,
  conversationTitle,
  usedModel,
  systemInstruction,
  onExportLegacyContinuous,
}) => {
  // Modo de exportação: Customizada com IA & Layouts ou Contínua Original
  const [activeTab, setActiveTab] = useState<'custom' | 'legacy'>('custom');

  // Seleção de Mensagens
  const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(() => {
    return new Set(messages.map(m => m.id));
  });

  // Estilo do Layout
  const [layoutStyle, setLayoutStyle] = useState<PdfLayoutStyle>('formal');

  // Sumário Executivo IA
  const [includeSummary, setIncludeSummary] = useState(true);
  const [summaryText, setSummaryText] = useState('');
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  // Configurações de Capa e Metadados
  const [includeCover, setIncludeCover] = useState(true);
  const [docTitle, setDocTitle] = useState(conversationTitle || 'Histórico de Conversa com IA');
  const [docAuthor, setDocAuthor] = useState('Equipe Técnica / Usuário');
  const [includeSystemInstruction, setIncludeSystemInstruction] = useState(!!systemInstruction);

  // Status da Exportação
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatusText, setExportStatusText] = useState('');

  // Filtro de busca na lista de mensagens
  const [filterQuery, setFilterQuery] = useState('');

  // Sincroniza título e seleção quando o modal abre ou a lista muda
  useEffect(() => {
    if (isOpen) {
      setSelectedMessageIds(new Set(messages.map(m => m.id)));
      setDocTitle(conversationTitle || 'Histórico de Conversa com IA');
      // Se não houver sumário gerado e o toggle estiver ativo, agenda geração
      if (!summaryText && includeSummary && messages.length > 0) {
        handleGenerateSummary(layoutStyle);
      }
    }
  }, [isOpen, conversationTitle]);

  if (!isOpen) return null;

  // Funções de Seleção de Mensagens
  const toggleMessage = (id: string) => {
    const next = new Set(selectedMessageIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedMessageIds(next);
  };

  const selectAll = () => {
    setSelectedMessageIds(new Set(messages.map(m => m.id)));
  };

  const selectNone = () => {
    setSelectedMessageIds(new Set());
  };

  const selectOnlyModel = () => {
    const modelIds = messages.filter(m => m.role === 'model').map(m => m.id);
    setSelectedMessageIds(new Set(modelIds));
  };

  const selectOnlyUser = () => {
    const userIds = messages.filter(m => m.role === 'user').map(m => m.id);
    setSelectedMessageIds(new Set(userIds));
  };

  // Gerar Sumário Executivo via Endpoint IA
  const handleGenerateSummary = async (styleToUse: PdfLayoutStyle = layoutStyle) => {
    const selectedMsgs = messages.filter(m => selectedMessageIds.has(m.id));
    const targetMsgs = selectedMsgs.length > 0 ? selectedMsgs : messages;

    if (targetMsgs.length === 0) {
      setSummaryError('Selecione ao menos uma mensagem para gerar o sumário.');
      return;
    }

    setIsGeneratingSummary(true);
    setSummaryError('');

    try {
      const response = await fetch('/api/chat/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: targetMsgs.map(m => ({
            role: m.role,
            content: m.versions[m.activeVersionIndex] || ''
          })),
          style: styleToUse,
          conversationTitle: docTitle
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `Erro no servidor (${response.status})`);
      }

      const data = await response.json();
      if (data.summary) {
        setSummaryText(data.summary);
      } else {
        throw new Error('Nenhum texto de sumário retornado pela IA.');
      }
    } catch (err: any) {
      console.error('[PDF Modal] Erro ao gerar sumário executivo:', err);
      setSummaryError(err.message || 'Falha ao conectar com o serviço de IA para o sumário.');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  // Manipulador de troca de estilo com sugestão de regerar o sumário
  const handleLayoutChange = (newStyle: PdfLayoutStyle) => {
    setLayoutStyle(newStyle);
    if (includeSummary) {
      handleGenerateSummary(newStyle);
    }
  };

  // Mensagens filtradas na visualização da lista
  const filteredMessages = messages.filter(m => {
    if (!filterQuery.trim()) return true;
    const content = m.versions[m.activeVersionIndex]?.toLowerCase() || '';
    const q = filterQuery.toLowerCase();
    return content.includes(q) || (m.role === 'user' ? 'você' : 'ia').includes(q);
  });

  const selectedCount = selectedMessageIds.size;
  const totalCount = messages.length;

  // --- MOTOR DE GERAÇÃO DE PDF ESTRUTURADO VETORIAL (TEXTO 100% COPIÁVEL E SELECIONÁVEL) ---
  const handleGenerateStructuredPDF = async () => {
    const selectedMsgs = messages.filter(m => selectedMessageIds.has(m.id));
    if (selectedMsgs.length === 0) {
      alert('Por favor, selecione ao menos uma mensagem para incluir no PDF.');
      return;
    }

    setIsExporting(true);
    setExportProgress(5);
    setExportStatusText('Iniciando geração de documento vetorial...');

    try {
      await generateStructuredPdf({
        messages: selectedMsgs,
        title: docTitle,
        author: docAuthor,
        layoutStyle,
        summaryText: includeSummary ? summaryText : undefined,
        includeCover,
        includeSummary,
        includeSystemInstruction,
        systemInstruction,
        usedModel,
        onProgress: (pct, status) => {
          setExportProgress(pct);
          setExportStatusText(status);
        }
      });

      setExportProgress(100);
      setExportStatusText('Download do PDF concluído!');

      setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
        onClose();
      }, 900);
    } catch (err: any) {
      console.error('[PDF Export] Erro ao gerar PDF estruturado:', err);
      alert('Ocorreu um erro ao gerar o documento PDF. Tente novamente.');
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  // --- MOTOR DE GERAÇÃO DE PDF CONTÍNUO (RESOLVE O PROBLEMA DE PDF EM BRANCO) ---
  const handleGenerateContinuousPDF = async () => {
    if (messages.length === 0) {
      alert('O histórico de mensagens está vazio para exportar.');
      return;
    }

    setIsExporting(true);
    setExportProgress(5);
    setExportStatusText('Iniciando exportação contínua vetorial...');

    try {
      await generateContinuousPdf({
        messages,
        title: docTitle,
        usedModel,
        systemInstruction,
        onProgress: (pct, status) => {
          setExportProgress(pct);
          setExportStatusText(status);
        }
      });

      setExportProgress(100);
      setExportStatusText('Download do PDF contínuo concluído!');

      setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
        onClose();
      }, 900);
    } catch (err: any) {
      console.error('[PDF Export] Erro na exportação contínua:', err);
      // Fallback para rotina legada se houver qualquer erro
      onExportLegacyContinuous();
      setIsExporting(false);
      setExportProgress(0);
      onClose();
    }
  };

  // Impressão nativa do navegador (gera PDF 100% vetorial através do diálogo de impressão do Chrome/Edge/Firefox)
  const handleBrowserPrintPreview = () => {
    const selectedMsgs = messages.filter(m => selectedMessageIds.has(m.id));
    const targetMsgs = selectedMsgs.length > 0 ? selectedMsgs : messages;

    const printHtml = generatePrintableHtml({
      messages: targetMsgs,
      title: docTitle,
      author: docAuthor,
      layoutStyle,
      summaryText: includeSummary ? summaryText : undefined,
      includeCover,
      includeSummary,
      includeSystemInstruction,
      systemInstruction,
      usedModel
    });

    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(printHtml);
      printWin.document.close();
    } else {
      // Fallback
      alert('O popup foi bloqueado pelo navegador. Por favor, permita popups para abrir a pré-visualização de impressão.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header do Modal */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/20">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Exportação de Relatório em PDF
              </h2>
              <p className="text-xs text-slate-500">
                PDFs 100% vetoriais com texto copiável e selecionável via mouse
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isExporting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
            title="Fechar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas Superiores de Seleção de Fluxo */}
        <div className="flex border-b border-slate-200 bg-slate-100/70 p-1.5 gap-1.5 shrink-0">
          <button
            onClick={() => setActiveTab('custom')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'custom'
                ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <span>Exportação Avançada (Capa + Sumário IA + Layouts)</span>
            <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full font-semibold">Novo</span>
          </button>

          <button
            onClick={() => setActiveTab('legacy')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'legacy'
                ? 'bg-white text-slate-800 shadow-sm border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Layers className="w-4 h-4 text-slate-500" />
            <span>Exportação Contínua Original (Corrigida)</span>
            <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full font-semibold">Sem Tela Branca</span>
          </button>
        </div>

        {/* Conteúdo do Modal (Scrollável) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

          {activeTab === 'legacy' ? (
            /* --- ABA DE EXPORTAÇÃO CONTÍNUA ORIGINAL (CORRIGIDA E VETORIAL) --- */
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 mt-0.5">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Exportação Contínua Direta (Sem Página em Branco)</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    O motor de exportação contínua foi atualizado para geração vetorial nativa. O PDF agora contém <strong>todo o histórico contínuo da conversa</strong>, com cabeçalho completo, numeração de páginas e <strong>texto 100% copiável e selecionável com o mouse</strong> (sem páginas brancas ou borrões de imagem).
                  </p>
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Benefícios da Nova Exportação Contínua:</span>
                </div>
                <p>• <strong>Texto Copiável:</strong> Selecione com o mouse e dê Ctrl+C em qualquer mensagem do PDF.</p>
                <p>• <strong>Zero Páginas em Branco:</strong> Todas as mensagens são renderizadas diretamente em fluxo contínuo.</p>
                <p>• <strong>Download Instantâneo:</strong> Geração veloz em menos de 1 segundo.</p>
              </div>

              <div className="pt-2 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleBrowserPrintPreview}
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Abrir pré-visualização de impressão do navegador"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Visualizar Impressão</span>
                </button>

                <button
                  type="button"
                  onClick={handleGenerateContinuousPDF}
                  disabled={isExporting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar PDF Contínuo (.pdf)</span>
                </button>
              </div>
            </div>
          ) : (
            /* --- ABA DE EXPORTAÇÃO AVANÇADA (CUSTOMIZADA COM TEXTO VETORIAL SELECIONÁVEL) --- */
            <>
              {/* Aviso de Texto Copiável */}
              <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-100 flex items-center justify-between text-xs text-indigo-900">
                <span className="flex items-center gap-1.5 font-medium">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  Texto 100% vetorial e extraível: você poderá selecionar e copiar qualquer trecho do PDF gerado com o mouse.
                </span>
                <button
                  type="button"
                  onClick={handleBrowserPrintPreview}
                  className="text-[11px] font-bold text-indigo-700 underline hover:text-indigo-900 flex items-center gap-1 cursor-pointer ml-2 shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Pré-visualizar</span>
                </button>
              </div>

              {/* 1. Escolha do Layout Visual */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 mb-2.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  1. Escolha o Layout do Documento
                </label>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Card Layout Formal */}
                  <div
                    onClick={() => handleLayoutChange('formal')}
                    className={`p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      layoutStyle === 'formal'
                        ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
                          <Briefcase className="w-4 h-4 text-slate-700" />
                          Layout Formal / Corporativo
                        </span>
                        {layoutStyle === 'formal' && (
                          <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                            ✓
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Design executivo sóbrio. Tipografia clássica, cabeçalhos em azul-marinho e cinza escuro, tabela formal de metadados e blocos tipo memorando.
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex items-center gap-2 text-[11px] text-slate-600 font-medium">
                      <span className="w-2 h-2 rounded-full bg-slate-800"></span>
                      <span>Sóbrio • Elegante • Relatório Técnico</span>
                    </div>
                  </div>

                  {/* Card Layout Didático */}
                  <div
                    onClick={() => handleLayoutChange('didactic')}
                    className={`p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      layoutStyle === 'didactic'
                        ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4 text-indigo-600" />
                          Layout Didático / Educacional
                        </span>
                        {layoutStyle === 'didactic' && (
                          <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                            ✓
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Visual moderno para guias de estudo e apostilas. Cards arredondados com badges coloridos, ícones explicativos e destaque para pontos de aprendizado.
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex items-center gap-2 text-[11px] text-indigo-700 font-medium">
                      <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                      <span>Caderno de Estudos • Destaques • Perguntas & Respostas</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Sumário Executivo com IA */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSummary}
                      onChange={(e) => {
                        setIncludeSummary(e.target.checked);
                        if (e.target.checked && !summaryText) {
                          handleGenerateSummary();
                        }
                      }}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                    <span>2. Incluir Sumário Executivo com IA</span>
                  </label>

                  {includeSummary && (
                    <button
                      type="button"
                      onClick={() => handleGenerateSummary(layoutStyle)}
                      disabled={isGeneratingSummary}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 transition-colors cursor-pointer"
                      title="Regerar sumário usando as mensagens atualmente selecionadas"
                    >
                      <RefreshCw className={`w-3 h-3 ${isGeneratingSummary ? 'animate-spin' : ''}`} />
                      <span>{isGeneratingSummary ? 'Gerando...' : 'Regerar Sumário'}</span>
                    </button>
                  )}
                </div>

                {includeSummary && (
                  <div>
                    {isGeneratingSummary ? (
                      <div className="py-6 flex flex-col items-center justify-center text-center space-y-2">
                        <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-xs font-medium text-slate-600">A IA está analisando a conversa e redigindo o sumário...</span>
                      </div>
                    ) : summaryError ? (
                      <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
                        <span>{summaryError}</span>
                        <button
                          type="button"
                          onClick={() => handleGenerateSummary()}
                          className="font-bold underline cursor-pointer ml-2"
                        >
                          Tentar novamente
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <textarea
                          value={summaryText}
                          onChange={(e) => setSummaryText(e.target.value)}
                          placeholder="O sumário executivo gerado pela IA aparecerá aqui. Você pode editá-lo antes da exportação..."
                          rows={4}
                          className="w-full text-xs p-3 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white leading-relaxed resize-y font-sans"
                        />
                        <span className="text-[10px] text-slate-500 block text-right">
                          💡 Dica: você pode editar livremente o sumário acima antes de baixar o PDF.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Seleção de Mensagens */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                    3. Selecione as Mensagens do PDF ({selectedCount} de {totalCount} selecionadas)
                  </label>

                  {/* Botões Rápidos de Seleção */}
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={selectAll}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={selectNone}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Nenhuma
                    </button>
                    <button
                      type="button"
                      onClick={selectOnlyModel}
                      className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold cursor-pointer"
                    >
                      Apenas IA
                    </button>
                    <button
                      type="button"
                      onClick={selectOnlyUser}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Apenas Perguntas
                    </button>
                  </div>
                </div>

                {/* Caixa de Busca Rápida na Lista */}
                <div className="mb-2">
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Filtrar mensagens por palavra-chave..."
                    className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 bg-white"
                  />
                </div>

                {/* Lista de Mensagens com Checkbox */}
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto bg-slate-50/50">
                  {filteredMessages.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Nenhuma mensagem encontrada com o filtro informado.
                    </div>
                  ) : (
                    filteredMessages.map((msg, idx) => {
                      const isSelected = selectedMessageIds.has(msg.id);
                      const isUser = msg.role === 'user';
                      const previewText = msg.versions[msg.activeVersionIndex]?.trim() || '';

                      return (
                        <div
                          key={msg.id}
                          onClick={() => toggleMessage(msg.id)}
                          className={`p-2.5 flex items-start gap-3 transition-colors cursor-pointer select-none ${
                            isSelected ? 'bg-indigo-50/40 hover:bg-indigo-50/70' : 'hover:bg-slate-100/70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5">
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                isUser ? 'bg-slate-200 text-slate-700' : 'bg-indigo-100 text-indigo-800'
                              }`}>
                                {isUser ? '👤 Você' : '🤖 IA'}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                #{idx + 1}
                              </span>
                              {msg.versions.length > 1 && (
                                <span className="text-[10px] text-slate-400">
                                  (v{msg.activeVersionIndex + 1}/{msg.versions.length})
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-700 truncate font-mono">
                              {previewText.slice(0, 140) || '(Mensagem em branco ou apenas anexos)'}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 4. Opções de Capa e Metadados */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Título no Documento
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Título do Relatório..."
                    className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 bg-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Nome do Autor / Equipe
                  </label>
                  <input
                    type="text"
                    value={docAuthor}
                    onChange={(e) => setDocAuthor(e.target.value)}
                    placeholder="Autor do relatório..."
                    className="w-full text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCover}
                    onChange={(e) => setIncludeCover(e.target.checked)}
                    className="rounded text-indigo-600 w-3.5 h-3.5 cursor-pointer"
                  />
                  <span>Incluir Capa Inicial com Metadados</span>
                </label>

                {systemInstruction && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSystemInstruction}
                      onChange={(e) => setIncludeSystemInstruction(e.target.checked)}
                      className="rounded text-indigo-600 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>Incluir Instrução do Sistema</span>
                  </label>
                )}
              </div>
            </>
          )}

        </div>

        {/* Barra de Progresso e Footer do Modal */}
        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {isExporting ? (
            <div className="w-full space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-slate-700">
                <span>{exportStatusText}</span>
                <span>{exportProgress}%</span>
              </div>
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full transition-all duration-300 rounded-full"
                  style={{ width: `${exportProgress}%` }}
                ></div>
              </div>
            </div>
          ) : (
            <>
              <div className="text-xs text-slate-500">
                {activeTab === 'custom' ? (
                  <span>
                    <strong>{selectedCount}</strong> mensagens selecionadas • Layout <strong>{layoutStyle === 'formal' ? 'Formal' : 'Didático'}</strong>
                  </span>
                ) : (
                  <span>Modo Contínuo Vetorial selecionado (Texto 100% copiável)</span>
                )}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Cancelar
                </button>

                {activeTab === 'custom' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBrowserPrintPreview}
                      className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Abrir diálogo de impressão do navegador"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Visualizar Impressão</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateStructuredPDF}
                      disabled={selectedCount === 0 || isExporting}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-md hover:shadow-indigo-600/20 flex items-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Download className="w-4 h-4" />
                      <span>Gerar e Baixar PDF</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBrowserPrintPreview}
                      className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Abrir diálogo de impressão do navegador"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Visualizar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateContinuousPDF}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-2 transition-all cursor-pointer active:scale-95"
                    >
                      <Download className="w-4 h-4" />
                      <span>Baixar PDF Contínuo (.pdf)</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
