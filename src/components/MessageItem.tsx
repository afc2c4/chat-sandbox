import React, { useState } from 'react';
import { 
  User, 
  Cpu, 
  Copy, 
  Edit2, 
  X, 
  Info, 
  AlertCircle,
  ChevronLeft, 
  ChevronRight,
  Check
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Message, EditBehavior } from '../types';
import { CodeBlock } from './CodeBlock';
import { AttachmentPreview } from './AttachmentPreview';
import { ImageModal } from './ImageModal';

interface MessageItemProps {
  message: Message;
  idx: number;
  editBehavior: EditBehavior;
  onSwitchVersion: (id: string, dir: number) => void;
  onStartEditing: (id: string) => void;
  onCancelEditing: (id: string) => void;
  onSaveEditing: (id: string, asNewVersion: boolean) => void;
  onTempContentChange: (id: string, val: string) => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  idx,
  editBehavior,
  onSwitchVersion,
  onStartEditing,
  onCancelEditing,
  onSaveEditing,
  onTempContentChange,
}) => {
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [previewImageModal, setPreviewImageModal] = useState<{ url: string; name?: string } | null>(null);

  const activeText = message.versions[message.activeVersionIndex] || '';
  const isUser = message.role === 'user';
  const hasMultipleVersions = message.versions.length > 1;

  // Removido o limite de 200 caracteres para evitar que a mensagem fique cortada no PDF
  const isLongMessage = false;
  let displayText = activeText;

  const handleCopyText = () => {
    navigator.clipboard.writeText(activeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderFormattedContent = (text: string) => {
    if (!text && !message.isStreaming) {
      return (
        <div className="py-2.5 text-xs text-rose-700 flex items-start gap-2.5 bg-rose-50/90 border border-rose-200/80 rounded-xl p-3.5 select-none">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
          <div className="space-y-1 flex-1">
            <span className="font-semibold text-rose-800">Resposta não concluída</span>
            <p className="text-rose-600 leading-relaxed text-[11px]">
              Ocorreu uma instabilidade na conexão ou nos servidores no momento da geração. Use o botão <strong>Editar</strong> ou reenvie sua dúvida para gerar novamente.
            </p>
          </div>
        </div>
      );
    }

    if (!text && message.isStreaming) {
      return (
        <div className="flex flex-col gap-2 py-2">
          <div className="flex items-center gap-2 text-indigo-600 text-sm font-medium">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.3s]"></span>
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.15s]"></span>
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-bounce"></span>
            </span>
            <span className="text-xs text-slate-600 font-sans ml-1 font-semibold">
              {message.streamingStatus || "Conectando ao modelo de IA e processando resposta..."}
            </span>
          </div>
          {message.streamingStatus && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50/90 border border-amber-200/80 px-2.5 py-1 rounded-md w-fit animate-fade-in">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
              <span>Buscando a rota mais rápida com tolerância a falhas...</span>
            </div>
          )}
        </div>
      );
    }

    return (
      <>
        <ReactMarkdown 
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={{
          code({node, className, children, ...props}: React.PropsWithChildren<any>) {
            // Check if it's inline or block
            const match = /language-([\w-]+)/.exec(className || '')
            const isBlock = Boolean(match || String(children).includes('\n'));
            const language = match ? match[1] : undefined;
            if (isBlock) {
              return (
                <CodeBlock code={String(children).replace(/\n$/, '')} language={language} />
              )
            }
            return (
              <code className={`px-1.5 py-0.5 rounded font-mono text-[13px] border font-semibold mx-0.5 select-all ${isUser ? 'bg-indigo-700 text-indigo-200 border-indigo-500/40' : 'bg-slate-100 text-indigo-600 border-slate-200/80'}`} {...props}>
                {children}
              </code>
            )
          },
          p({children}) {
             return <p className="leading-relaxed text-sm md:text-[14.5px] whitespace-pre-wrap select-text mb-3 last:mb-0">{children}</p>
          },
          h1({children}) {
             return <h1 className={`text-xl font-black mt-7 mb-3.5 select-text font-sans ${isUser ? 'text-white' : 'text-slate-900'}`}>{children}</h1>
          },
          h2({children}) {
             return <h2 className={`text-lg font-extrabold mt-6 mb-2 border-b pb-1.5 select-text font-sans ${isUser ? 'text-indigo-100 border-indigo-500/30' : 'text-indigo-900 border-slate-200'}`}>{children}</h2>
          },
          h3({children}) {
             return <h3 className={`text-base font-bold mt-5 mb-2 select-text font-sans ${isUser ? 'text-white' : 'text-slate-800'}`}>{children}</h3>
          },
          h4({children}) {
             return <h4 className={`text-sm font-bold mt-4 mb-1.5 select-text font-sans ${isUser ? 'text-white' : 'text-indigo-700'}`}>{children}</h4>
          },
          h5({children}) {
             return <h5 className={`text-sm font-bold mt-3 mb-1 select-text font-sans ${isUser ? 'text-white' : 'text-indigo-700'}`}>{children}</h5>
          },
          h6({children}) {
             return <h6 className={`text-xs font-bold mt-3 mb-1 select-text font-sans ${isUser ? 'text-white' : 'text-indigo-700'}`}>{children}</h6>
          },
          blockquote({children}) {
             return <blockquote className={`border-l-4 px-4 py-3 rounded-r-xl italic my-3 text-sm select-text border-slate-300 bg-slate-50 text-slate-600 ${isUser ? 'border-white bg-indigo-700/50 text-indigo-100' : 'border-indigo-505 border-indigo-600 bg-indigo-50/60 text-slate-700'}`}>{children}</blockquote>
          },
          ul({children}) {
             return <ul className={`list-disc ml-5 my-2 space-y-1 ${isUser ? 'text-indigo-105 text-indigo-50' : 'text-slate-650'}`}>{children}</ul>
          },
          ol({children}) {
             return <ol className={`list-decimal ml-5 my-2 space-y-1 ${isUser ? 'text-indigo-105 text-indigo-50' : 'text-slate-650'}`}>{children}</ol>
          },
          li({children}) {
             return <li className={`leading-relaxed text-sm md:text-[14.5px] select-text`}>{children}</li>
          },
          strong({children}) {
             return <strong className={isUser ? "text-white font-bold" : "text-indigo-700 font-bold"}>{children}</strong>
          },
          a({children, href}) {
             return <a href={href} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 decoration-indigo-400 font-medium ${isUser ? 'text-indigo-200 hover:text-white' : 'text-indigo-600 hover:text-indigo-800'}`}>{children}</a>
          },
          table({children}) {
             return <div className="overflow-x-auto my-4"><table className={`w-full text-sm text-left border-collapse ${isUser ? 'text-indigo-100' : 'text-slate-700'}`}>{children}</table></div>
          },
          thead({children}) {
             return <thead className={`text-xs uppercase ${isUser ? 'bg-indigo-700/50 text-indigo-100' : 'bg-slate-100 text-slate-700'} border-b-2 ${isUser ? 'border-indigo-500' : 'border-slate-300'}`}>{children}</thead>
          },
          tbody({children}) {
             return <tbody className={`divide-y divide-opacity-20 ${isUser ? 'divide-indigo-400' : 'divide-slate-200'}`}>{children}</tbody>
          },
          tr({children}) {
             return <tr className={`transition-colors hover:bg-opacity-5 ${isUser ? 'hover:bg-white' : 'hover:bg-slate-100'}`}>{children}</tr>
          },
          th({children}) {
             return <th className="px-4 py-3 font-bold border-r last:border-0 border-opacity-20 border-slate-300">{children}</th>
          },
          td({children}) {
             return <td className="px-4 py-2 border-r last:border-0 border-opacity-20 border-slate-300">{children}</td>
          },
          img({src, alt}) {
             return (
               <span className="block my-3">
                 <img
                   src={src}
                   alt={alt || "Imagem"}
                   className="max-h-80 max-w-full rounded-xl border border-slate-200 shadow-sm cursor-zoom-in hover:opacity-95 transition-opacity"
                   onClick={() => {
                     if (src) setPreviewImageModal({ url: src, name: alt });
                   }}
                   referrerPolicy="no-referrer"
                 />
               </span>
             );
          }
        }}
      >
        {text}
      </ReactMarkdown>
      {message.isStreaming && text && (
        <span 
          data-html2canvas-ignore="true"
          className="inline-block w-2 h-4 ml-1 align-baseline bg-indigo-600 animate-pulse rounded-sm shadow-sm"
          title="Digitando..."
        />
      )}
    </>
    );
  };

  return (
    <div className={`flex gap-3 md:gap-4 group transition-all animate-fade-in print-message-item ${
      isUser ? 'justify-end' : 'justify-start'
    }`}>
      
      {/* Avatar do Gemini */}
      {!isUser && (
        <div data-html2canvas-ignore="true" className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 shadow-sm select-none print:hidden">
          <Cpu className="w-5 h-5 text-indigo-600" />
        </div>
      )}

      {/* Caixa do Balão */}
      <div className={`w-full max-w-[85%] rounded-2xl p-4 md:p-5 transition-all message-card print-message-card ${
        isUser 
          ? 'bg-indigo-600 border border-indigo-700 text-white shadow-md print-message-user' 
          : 'bg-white border border-slate-200 text-slate-800 shadow-sm print-message-model'
      } ${message.isEditing ? 'ring-2 ring-indigo-500/50 bg-slate-50' : ''}`}>
        
        {/* Barra superior de informações e ações de flutuação */}
        <div className="flex items-center justify-between mb-3 text-xs gap-4 select-none">
          <div className="flex items-center gap-2">
            {isUser ? (
              <span className="font-semibold text-indigo-100 print:text-slate-900 flex items-center gap-1">
                Você <User className="w-3 h-3 text-indigo-200 print:text-slate-600" />
              </span>
            ) : (
              <span className="font-semibold text-indigo-600 print:text-sky-800 flex items-center gap-1 font-sans">
                IA Gemini <Cpu className="w-3 h-3 text-indigo-600 print:text-sky-800 animate-pulse print:animate-none" />
              </span>
            )}
            <span>•</span>
            <span className={`text-[10px] font-medium ${isUser ? 'text-indigo-200/85 print:text-slate-500' : 'text-slate-400 print:text-slate-500'}`}>Bloco #{idx + 1}</span>
            {hasMultipleVersions && (
              <span className={`px-1.5 py-0.5 rounded-full font-bold uppercase shrink-0 text-[9px] ${isUser ? 'bg-indigo-700 border border-indigo-500 text-indigo-200 print:bg-slate-200 print:text-slate-700 print:border-slate-300' : 'bg-indigo-50 border border-indigo-100 text-indigo-600 print:bg-slate-200 print:text-slate-700 print:border-slate-300'}`}>
                v{message.versions.length}
              </span>
            )}
          </div>

          {/* Botões de Ação Dinâmicos ao Hover */}
          <div data-html2canvas-ignore="true" className="flex items-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              onClick={handleCopyText}
              className={`p-1 rounded-lg transition-all cursor-pointer ${isUser ? 'hover:bg-indigo-700 text-indigo-200 hover:text-white' : 'hover:bg-slate-100 text-slate-400 hover:text-slate-600'}`}
              title="Copiar texto da mensagem"
            >
              {copied ? (
                <Check className={`w-3.5 h-3.5 ${isUser ? 'text-emerald-300' : 'text-emerald-600'}`} />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            
            {!message.isEditing && (
              <button
                type="button"
                onClick={() => onStartEditing(message.id)}
                className={`p-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${isUser ? 'hover:bg-indigo-700 text-indigo-200 hover:text-white' : 'hover:bg-slate-100 text-slate-400 hover:text-indigo-600'}`}
                title="Editar este bloco"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span className="text-[10px] hidden sm:inline font-sans">Editar</span>
              </button>
            )}
          </div>
        </div>

        {/* Renderiza o conteúdo da mensagem sempre (a edição agora é modal livre) */}
        <div>
          {/* Anexos (Imagens, PDFs, Planilhas, Códigos) */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-3">
              <AttachmentPreview attachments={message.attachments} readOnly={true} />
            </div>
          )}

          <div className={`prose prose-invert max-w-none break-words ${isLongMessage && !isExpanded ? 'relative' : ''}`}>
            {renderFormattedContent(displayText)}
            
            {isLongMessage && !isExpanded && (
              <div className={`absolute bottom-0 left-0 w-full h-12 bg-gradient-to-t ${isUser ? 'from-indigo-600' : 'from-white'} to-transparent pointer-events-none`} />
            )}
          </div>

          {/* Accordion Toggle e/ou Contador de Tokens */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            {isLongMessage && (
              <button
                data-html2canvas-ignore="true"
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className={`text-xs font-bold px-3 py-1.5 mt-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer select-none ${isUser ? 'bg-indigo-700 hover:bg-indigo-800 text-indigo-100' : 'bg-slate-50 hover:bg-slate-100 text-indigo-600 border border-slate-200'}`}
              >
                {isExpanded ? 'Mostrar menos' : (isUser ? 'Ler resto da pergunta' : 'Ler resto da resposta')}
                <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? '-rotate-90' : 'rotate-90'}`} />
              </button>
            )}
            
            <div 
              data-html2canvas-ignore="true"
              className={`text-[10px] md:text-[11px] font-medium px-2 py-1 mt-1 rounded-md border select-none transition-colors ${
                isUser 
                  ? 'bg-indigo-700/50 border-indigo-500/40 text-indigo-100' 
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
              title="Estimativa de tokens baseada em 4 caracteres por token"
            >
              ~{Math.ceil(activeText.length / 4).toLocaleString('pt-BR')} tokens {isUser ? 'na pergunta' : 'na resposta'}
            </div>
          </div>

          {/* Paginação / Bifurcação das Versões */}
          {hasMultipleVersions && (
            <div data-html2canvas-ignore="true" className={`mt-4 pt-3.5 border-t flex flex-wrap items-center justify-between gap-3 ${isUser ? 'border-indigo-500/40' : 'border-slate-100'}`}>
              <div className={`flex items-center gap-1 rounded-lg px-2 py-0.5 border select-none ${isUser ? 'bg-indigo-700 border-indigo-500' : 'bg-slate-50 border-slate-200'}`}>
                <button
                  type="button"
                  onClick={() => onSwitchVersion(message.id, -1)}
                  disabled={message.activeVersionIndex === 0}
                  className={`p-1 transition-colors cursor-pointer ${isUser ? 'hover:text-white text-indigo-300 disabled:text-indigo-500' : 'hover:text-indigo-600 text-slate-400 disabled:text-slate-350'}`}
                  title="Versão anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                
                <span className={`text-[10px] px-2 font-mono font-semibold ${isUser ? 'text-indigo-200' : 'text-slate-500'}`}>
                  v{message.activeVersionIndex + 1} de {message.versions.length}
                </span>

                <button
                  type="button"
                  onClick={() => onSwitchVersion(message.id, 1)}
                  disabled={message.activeVersionIndex === message.versions.length - 1}
                  className={`p-1 transition-colors cursor-pointer ${isUser ? 'hover:text-white text-indigo-300 disabled:text-indigo-500' : 'hover:text-indigo-600 text-slate-400 disabled:text-slate-350'}`}
                  title="Próxima versão"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              
              <span className={`text-[10px] italic hidden sm:inline select-none ${isUser ? 'text-indigo-250 text-indigo-200/70' : 'text-slate-400'}`}>
                A IA lembrará desta versão selecionada nas próximas rodadas.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Avatar do Usuário */}
      {isUser && (
        <div data-html2canvas-ignore="true" className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-150 flex items-center justify-center shrink-0 shadow-sm select-none print:hidden">
          <User className="w-5 h-5 text-indigo-600" />
        </div>
      )}

      {/* Modal de Edição (Somente visível quando isEditing é verdadeiro) */}
      {message.isEditing && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in text-slate-800">
          <div className="bg-white w-full max-w-6xl h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-slide-up relative">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-indigo-600" />
                Editando Mensagem
              </h3>
              <button onClick={() => onCancelEditing(message.id)} className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex flex-1 overflow-hidden flex-col md:flex-row">
              {/* Esquerda: Editor */}
              <div className="flex-1 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col">
                <div className="px-4 py-2 bg-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center">
                  <div className="flex-1">Código (Markdown)</div>
                </div>
                <textarea
                  className="flex-1 w-full p-6 text-sm font-mono focus:outline-none resize-none bg-slate-50 text-slate-800"
                  value={message.tempContent}
                  onChange={(e) => onTempContentChange(message.id, e.target.value)}
                  placeholder="Digite aqui..."
                />
              </div>
              
              {/* Direita: Preview */}
              <div className="flex-1 flex flex-col bg-white overflow-hidden border-l border-slate-200">
                 <div className="px-4 py-2 bg-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center border-b border-slate-200">
                  <div className="flex-1">Visualização Final</div>
                </div>
                <div className={`flex-1 p-6 overflow-y-auto ${isUser ? 'bg-indigo-600 text-white prose-invert' : 'bg-white text-slate-800 prose-slate'} prose max-w-none pb-20 break-words`}>
                  {renderFormattedContent(message.tempContent)}
                </div>
              </div>
            </div>
            
            {/* Rodapé: Ações */}
            <div className="border-t border-slate-200 px-6 py-4 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
              <span className="text-[11px] flex items-center gap-1.5 text-slate-500">
                <Info className="w-4 h-4 shrink-0 text-indigo-400" />
                {editBehavior === 'truncate' 
                  ? "Aviso: Salvar no modo histórico apagará mensagens posteriores a esta." 
                  : "Modo ramificação: Será criada uma nova versão sem apagar o histórico atual."
                }
              </span>
              
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onCancelEditing(message.id)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold transition-colors bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
                >
                  Cancelar
                </button>
                
                <div className="flex rounded-lg overflow-hidden border border-indigo-600 shadow-sm">
                  <button
                    type="button"
                    onClick={() => onSaveEditing(message.id, false)}
                    className="px-4 py-2 text-sm font-semibold border-r transition-all bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200"
                    title="Substitui o conteúdo da versão atual"
                  >
                    Sobrescrever Atual
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveEditing(message.id, true)}
                    className="px-4 py-2 font-bold text-sm transition-all bg-indigo-600 hover:bg-indigo-700 text-white"
                    title="Salva na paginação como nova versão"
                  >
                    Salvar como Nova Versão
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Imagens em Mensagens Markdown */}
      <ImageModal
        isOpen={Boolean(previewImageModal)}
        onClose={() => setPreviewImageModal(null)}
        imageUrl={previewImageModal?.url}
        imageName={previewImageModal?.name}
      />

    </div>
  );
};
