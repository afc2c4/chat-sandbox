import React, { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  Cpu, 
  Sliders, 
  Maximize2,
  Minimize2,
  Trash2,
  Copy,
  Info,
  ListPlus,
  Play,
  Square,
  Plus,
  Sparkles,
  Layers,
  Trash
} from 'lucide-react';
import { Message, EditBehavior } from './types';
import { Sidebar, systemPresets } from './components/Sidebar';
import { ConfirmModal } from './components/ConfirmModal';
import { MessageItem } from './components/MessageItem';

export default function App() {
  // Estado das mensagens do Chat
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "model",
      versions: [
        "Olá! Sou seu assistente de desenvolvimento avançado e interativo.\n\nSinto-se à vontade para enviar trechos de código ou dúvidas tecnológicas.\n\n💡 **Guia de Edição**: Você pode editar tanto as minhas respostas quanto os seus prompts anteriores a qualquer momento! Ao salvar como *Nova Versão*, você bifurca e ramifica a conversa mantendo o histórico intacto."
      ],
      activeVersionIndex: 0,
      isEditing: false,
      tempContent: ""
    }
  ]);

  const [input, setInput] = useState("");
  const [systemInstruction, setSystemInstruction] = useState(systemPresets[0].prompt);
  const [activePresetId, setActivePresetId] = useState("senior");
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [editBehavior, setEditBehavior] = useState<EditBehavior>('preserve');
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [usedModel, setUsedModel] = useState("gemini-2.5-flash");

  // Estados para Fila Sequencial de Perguntas
  const [questionQueue, setQuestionQueue] = useState<string[]>([]);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(-1);
  const stopQueueRef = useRef(false);
  const questionQueueRef = useRef<string[]>([]);
  const isQueueActiveRef = useRef<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Rolagem suave automática ao receber novas mensagens
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isGenerating]);

  // Redimensionamento inteligente da caixa de input
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [input]);

  // Função auxiliar central de requisição para o backend
  const requestAIService = async (currentMessages: Message[]) => {
    setIsGenerating(true);
    setErrorMessage("");

    try {
      // Extrai apenas as versões ativas do histórico de ramificação atual
      const formattedHistory = currentMessages.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        content: msg.versions[msg.activeVersionIndex]
      }));

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: formattedHistory,
          systemInstruction: systemInstruction
        })
      });

      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
         const badText = await response.text();
         console.error("HTML Recebido da API:", badText.substring(0, 500));
         throw new Error(`Erro de comunicação com servidor dev: recebido formato '${contentType}' ao invés de JSON (status ${response.status}). Reinicie a página.`);
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error?.message || `Erro HTTP! Status: ${response.status}`);
      }

      if (data?.text) {
        if (data.model) {
          setUsedModel(data.model);
        }
        setMessages(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "model",
            versions: [data.text],
            activeVersionIndex: 0,
            isEditing: false,
            tempContent: ""
          }
        ]);
      } else {
        throw new Error("Resposta inesperada obtida do servidor.");
      }
    } catch (err: any) {
      console.error("Erro ao solicitar reposta da IA:", err);
      setErrorMessage(err?.message || "Não foi possível carregar a resposta da IA. Verifique as configurações da chave Gemini no servidor.");
    } finally {
      setIsGenerating(false);
    }
  };

  // --- FUNÇÕES DA FILA SEQUENCIAL DE PERGUNTAS ---

  const updateQueue = (newQueue: string[]) => {
    questionQueueRef.current = newQueue;
    setQuestionQueue(newQueue);
  };

  const handleAddToQueue = () => {
    if (!input.trim()) return;
    const updated = [...questionQueueRef.current, input.trim()];
    updateQueue(updated);
    setInput("");

    // Se a fila não estiver sendo ativamente processada, inicia o processamento dela
    if (!isQueueActiveRef.current) {
      handleProcessQueue();
    }
  };

  const handleSplitAndAddToQueue = () => {
    if (!input.trim()) return;
    let parts: string[] = [];
    if (input.includes("---")) {
      parts = input.split("---").map(p => p.trim()).filter(Boolean);
    } else {
      parts = input.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    }
    if (parts.length > 0) {
      const updated = [...questionQueueRef.current, ...parts];
      updateQueue(updated);
      setInput("");

      if (!isQueueActiveRef.current) {
        handleProcessQueue();
      }
    }
  };

  const handleRemoveFromQueue = (index: number) => {
    const updated = questionQueueRef.current.filter((_, idx) => idx !== index);
    updateQueue(updated);
  };

  const handleClearQueue = () => {
    updateQueue([]);
  };

  const handleStopQueue = () => {
    stopQueueRef.current = true;
  };

  const handleProcessQueue = async () => {
    if (isQueueActiveRef.current) return;

    isQueueActiveRef.current = true;
    setIsProcessingQueue(true);
    setErrorMessage("");
    stopQueueRef.current = false;

    // Obtém o estado mais recente de mensagens do React para histórico
    let currentMessagesState = [...messages];

    while (questionQueueRef.current.length > 0) {
      if (stopQueueRef.current) {
        setErrorMessage("Fila de processamento pausada pelo usuário.");
        break;
      }

      // Sempre pega a próxima da fila (index 0)
      setCurrentQueueIndex(0);
      const question = questionQueueRef.current[0];

      // 1. Cria e adiciona a pergunta do usuário
      const userMessageId = crypto.randomUUID();
      const newUserMessage: Message = {
        id: userMessageId,
        role: "user",
        versions: [question],
        activeVersionIndex: 0,
        isEditing: false,
        tempContent: ""
      };

      currentMessagesState = [...currentMessagesState, newUserMessage];
      setMessages(currentMessagesState);

      // Pequeno delay visual para animar o envio das mensagens de forma amigável
      await new Promise(resolve => setTimeout(resolve, 800));

      try {
        setIsGenerating(true);

        const formattedHistory = currentMessagesState.map(msg => ({
          role: msg.role === 'user' ? 'user' : 'model',
          content: msg.versions[msg.activeVersionIndex]
        }));

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            messages: formattedHistory,
            systemInstruction: systemInstruction
          })
        });

        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
           const badText = await response.text();
           console.error("HTML Recebido da API:", badText.substring(0, 500));
           throw new Error("Erro na comunicação com a API: formato inválido.");
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data?.error?.message || `Erro HTTP! Status: ${response.status}`);
        }

        if (data?.text) {
          if (data.model) {
            setUsedModel(data.model);
          }

          // 2. Cria e adiciona a resposta do modelo
          const modelMessageId = crypto.randomUUID();
          const newModelMessage: Message = {
            id: modelMessageId,
            role: "model",
            versions: [data.text],
            activeVersionIndex: 0,
            isEditing: false,
            tempContent: ""
          };

          currentMessagesState = [...currentMessagesState, newModelMessage];
          setMessages(currentMessagesState);

          // Remove o item que acabou de processar do topo da fila
          const updated = questionQueueRef.current.slice(1);
          updateQueue(updated);
        } else {
          throw new Error("Resposta de IA vazia ou inválida.");
        }
      } catch (err: any) {
        console.error("Erro na fila sequencial:", err);
        setErrorMessage(`Processamento da fila interrompido: ${err?.message || err}`);
        break; // Interrompe para poder tratar o erro
      } finally {
        setIsGenerating(false);
      }
    }

    isQueueActiveRef.current = false;
    setIsProcessingQueue(false);
    setCurrentQueueIndex(-1);
  };

  // Envio clássico de novas mensagens - agora passa pela fila unificada!
  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim()) return;

    const questionText = input.trim();
    setInput("");

    // Adiciona na fila dinâmica
    const updated = [...questionQueueRef.current, questionText];
    updateQueue(updated);

    // Dispara o processamento se já não estiver em execução
    if (!isQueueActiveRef.current) {
      handleProcessQueue();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Funções de Gerenciamento das Edições
  const startEditing = (id: string) => {
    setMessages(prev =>
      prev.map(msg => {
        if (msg.id === id) {
          return { 
            ...msg, 
            isEditing: true, 
            tempContent: msg.versions[msg.activeVersionIndex] 
          };
        }
        return msg;
      })
    );
  };

  const cancelEditing = (id: string) => {
    setMessages(prev =>
      prev.map(msg =>
        msg.id === id ? { ...msg, isEditing: false, tempContent: "" } : msg
      )
    );
  };

  const handleTempContentChange = (id: string, text: string) => {
    setMessages(prev =>
      prev.map(msg =>
        msg.id === id ? { ...msg, tempContent: text } : msg
      )
    );
  };

  // Salva edições com suporte a ramificação v1, v2 ou truncamento unilateral
  const saveEditedMessage = async (id: string, asNewVersion: boolean) => {
    const messageIndex = messages.findIndex(msg => msg.id === id);
    if (messageIndex === -1) return;

    const editedMessage = messages[messageIndex];
    const newContent = editedMessage.tempContent.trim();

    if (!newContent) {
      setErrorMessage("O conteúdo do bloco não pode ficar em branco.");
      return;
    }

    let nextMessagesList = [...messages];
    let updatedVersions = [...editedMessage.versions];
    let newActiveIndex = editedMessage.activeVersionIndex;

    // Atualiza o bloco
    if (asNewVersion) {
      updatedVersions.push(newContent);
      newActiveIndex = updatedVersions.length - 1;
    } else {
      updatedVersions[newActiveIndex] = newContent;
    }

    const updatedMsgObject: Message = {
      ...editedMessage,
      versions: updatedVersions,
      activeVersionIndex: newActiveIndex,
      isEditing: false,
      tempContent: ""
    };

    // Lógica inteligente de controle de histórico / ramificação
    if (editBehavior === 'truncate') {
      // Corta todos os blocos subsequentes (viagem no tempo)
      nextMessagesList = nextMessagesList.slice(0, messageIndex + 1);
      nextMessagesList[messageIndex] = updatedMsgObject;
      setMessages(nextMessagesList);

      // Se editamos um bloco do usuário, disparamos re-prompting imediatamente!
      if (updatedMsgObject.role === 'user') {
        await requestAIService(nextMessagesList);
      }
    } else {
      // Se for preserve, as mensagens posteriores continuam, apenas trocamos o conteúdo inline de forma ramificada
      nextMessagesList[messageIndex] = updatedMsgObject;
      setMessages(nextMessagesList);
    }

    setErrorMessage("");
  };

  const handleSwitchVersion = (id: string, direction: number) => {
    setMessages(prev =>
      prev.map(msg => {
        if (msg.id === id) {
          const nextIndex = msg.activeVersionIndex + direction;
          if (nextIndex >= 0 && nextIndex < msg.versions.length) {
            return { ...msg, activeVersionIndex: nextIndex };
          }
        }
        return msg;
      })
    );
  };

  // Limpa o chat completo redefinindo mensagens
  const resetChat = () => {
    setMessages([
      {
        id: "welcome",
        role: "model",
        versions: ["Histórico limpo com êxito! Envie um novo prompt para iniciar a conversação do zero."],
        activeVersionIndex: 0,
        isEditing: false,
        tempContent: ""
      }
    ]);
    setErrorMessage("");
    setInput("");
    setIsConfirmModalOpen(false);
  };

  const handlePresetSelect = (preset: typeof systemPresets[0]) => {
    setActivePresetId(preset.id);
    setSystemInstruction(preset.prompt);
  };

  const totalTokensEstimate = Math.ceil(
    messages.reduce(
      (acc, msg) => acc + (msg.versions[msg.activeVersionIndex]?.length || 0),
      0
    ) / 4
  );

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans overflow-hidden relative">
      
      {/* Sidebar de Configurações */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        systemInstruction={systemInstruction}
        onSystemInstructionChange={(val) => {
          setSystemInstruction(val);
          setActivePresetId("custom");
        }}
        activePresetId={activePresetId}
        onPresetSelect={handlePresetSelect}
        editBehavior={editBehavior}
        onEditBehaviorChange={(beh) => setEditBehavior(beh)}
        onClearChatClick={() => setIsConfirmModalOpen(true)}
      />

      {/* Backolay para mobile */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] md:hidden z-10 transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* ÁREA PRINCIPAL DO CHAT */}
      <main className="flex-1 flex flex-col bg-slate-50 h-full relative overflow-hidden">
        
        {/* Header */}
        <header className="h-16 border-b border-slate-200 bg-white px-4 md:px-6 flex items-center justify-between z-10 shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-550 text-slate-500 hover:text-slate-800 transition-colors shrink-0 cursor-pointer"
              title={isSidebarOpen ? "Ocultar Menu" : "Mostrar Menu"}
            >
              {isSidebarOpen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>
            <div className="flex flex-col min-w-0">
              <h1 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 truncate">
                Sandbox de Chat com Ramificações de Histórico
                <span className="inline-block w-2 h-2 rounded-full bg-indigo-650 bg-indigo-600 animate-pulse shrink-0"></span>
              </h1>
              <span className="text-[11px] text-slate-500 truncate">Gerencie prompts anteriores de forma bifurcada e editável</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] text-indigo-600 bg-indigo-50 px-2.5 py-1.5 rounded-lg border border-indigo-100 flex items-center gap-1.5 select-none font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse"></span>
              {usedModel}
            </span>
          </div>
        </header>

        {/* Listagem de Mensagens */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          <div className="max-w-4xl mx-auto space-y-6 pb-4">
            
            {messages.map((msg, idx) => (
              <MessageItem
                key={msg.id}
                message={msg}
                idx={idx}
                editBehavior={editBehavior}
                onSwitchVersion={handleSwitchVersion}
                onStartEditing={startEditing}
                onCancelEditing={cancelEditing}
                onSaveEditing={saveEditedMessage}
                onTempContentChange={handleTempContentChange}
              />
            ))}

            {/* Indicador de escrita da inteligência artificial */}
            {isGenerating && (
              <div className="flex gap-4 justify-start animate-pulse">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
                  <Cpu className="w-5 h-5 text-indigo-650 text-indigo-600 animate-spin" />
                </div>
                <div className="max-w-[80%] rounded-2xl p-4 bg-white border border-slate-200 shadow-sm">
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                    <span className="font-semibold text-indigo-600 font-sans">IA Gemini</span>
                    <span>•</span>
                    <span>Processando e formatando resposta...</span>
                  </div>
                  <div className="flex space-x-2 py-2">
                    <div className="h-2 w-2 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="h-2 w-2 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="h-2 w-2 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                </div>
              </div>
            )}

            {/* Aviso de erro */}
            {errorMessage && (
              <div className="bg-rose-50 border border-rose-200 text-rose-750 text-rose-700 rounded-xl p-4 text-sm flex items-start gap-3">
                <Info className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <span className="font-bold">Ocorreu um problema de conexão</span>
                  <p className="text-rose-700/80 leading-relaxed text-xs">{errorMessage}</p>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input de Envio de Mensagem */}
        <footer className="p-4 md:p-6 border-t border-slate-200 bg-white/80 backdrop-blur-md shrink-0">
          <div className="max-w-4xl mx-auto">
            
            {/* Visualização de Itens na Fila de Perguntas */}
            {questionQueue.length > 0 && (
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                  <span className="font-bold text-xs text-slate-700 flex items-center gap-1.5 select-none">
                    <Sparkles className="w-4 h-4 text-indigo-500" />
                    Fila de Execução Sequencial
                  </span>
                  {isProcessingQueue && (
                    <span className="text-[11px] font-semibold text-indigo-600 flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-105 border-indigo-100 animate-pulse select-none">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-ping"></span>
                      Respondendo {currentQueueIndex + 1} de {questionQueue.length + currentQueueIndex}...
                    </span>
                  )}
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1 py-0.5 scrollbar-thin">
                  {questionQueue.map((item, idx) => {
                    const isCurrent = isProcessingQueue && idx === 0;
                    return (
                      <div 
                        key={idx} 
                        className={`flex items-center justify-between gap-3 p-2 text-xs rounded-lg border transition-all ${
                          isCurrent 
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-900 font-medium' 
                            : 'bg-white border-slate-150 text-slate-650'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                            isCurrent ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                          }`}>
                            #{idx + 1}
                          </span>
                          <p className="truncate flex-1">{item}</p>
                        </div>
                        
                        {!isProcessingQueue && (
                          <button
                            type="button"
                            onClick={() => handleRemoveFromQueue(idx)}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer shrink-0"
                            title="Remover pergunta"
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Barra de Ações Rápidas da Fila */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddToQueue}
                  disabled={!input.trim()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 transition-colors cursor-pointer font-medium select-none"
                  title="Adiciona o conteúdo atual à fila sequencial"
                >
                  <ListPlus className="w-3.5 h-3.5 text-slate-500" />
                  Adicionar à Fila
                </button>
                <button
                  type="button"
                  onClick={handleSplitAndAddToQueue}
                  disabled={!input.trim()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-100/55 disabled:opacity-40 transition-colors cursor-pointer font-medium select-none"
                  title="Divide o texto (por parágrafos ou '---') e adiciona cada bloco como uma pergunta na fila"
                >
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                  Dividir em Fila
                </button>
              </div>
              
              {questionQueue.length > 0 && (
                <div className="flex items-center gap-2 select-none">
                  <span className="text-slate-500 font-medium text-[11px]">
                    Fila: <strong className="text-slate-800 font-semibold">{questionQueue.length}</strong> {questionQueue.length === 1 ? 'pergunta' : 'perguntas'}
                  </span>
                  {isProcessingQueue ? (
                    <button
                      type="button"
                      onClick={handleStopQueue}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer font-bold animate-pulse"
                    >
                      <Square className="w-3.5 h-3.5 text-rose-600 fill-rose-600" />
                      Pausar Processamento
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleProcessQueue}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer font-bold shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Processar Fila
                      </button>
                      <button
                        type="button"
                        onClick={handleClearQueue}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Limpar toda a fila"
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={handleSendMessage} className="relative flex items-end bg-white border border-slate-250 rounded-2xl focus-within:ring-2 focus-within:ring-indigo-500/40 focus-within:border-indigo-500/50 shadow-sm transition-all p-1.5 gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={isProcessingQueue ? "Digite novas dúvidas (elas serão adicionadas no final da fila)..." : "Insira sua dúvida, cole um snippet de código ou envie várias seguidas..."}
                className="flex-1 bg-transparent py-3 px-4 text-sm text-slate-800 placeholder-slate-400 focus:outline-none disabled:opacity-50 resize-none max-h-[180px] leading-relaxed font-sans"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold p-3 rounded-xl transition-all shadow-md shadow-indigo-600/10 flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none shrink-0 cursor-pointer"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
            <div className="flex flex-col sm:flex-row items-center justify-between mt-2.5 px-2 gap-2 sm:gap-0">
              <p className="text-[10px] text-slate-400 select-none leading-normal">
                Sistema de sandbox executando sobre a plataforma <strong className="text-slate-500 font-semibold text-[10.5px]">Gemini</strong> do Google.
              </p>
              {messages.length > 0 && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 select-none bg-slate-100/50 px-2.5 py-1.5 rounded-md border border-slate-200">
                  <div className="flex items-center gap-1.5 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"></span>
                  </div>
                  <span>Estimativa de uso:</span>
                  <strong className="text-slate-500 font-semibold tracking-wide">
                    ~{totalTokensEstimate.toLocaleString('pt-BR')} tokens
                  </strong>
                  <div className="w-px h-3 bg-slate-300 mx-1"></div>
                  <span className="text-slate-500 group relative cursor-help">
                     Como funcionam as cotas?
                     <div className="absolute bottom-full right-0 mb-4 w-[340px] p-4 bg-white border border-slate-200 text-slate-700 text-[11px] rounded-xl shadow-2xl opacity-0 group-hover:opacity-100 pointer-events-none transition-all text-left z-20 translate-y-2 group-hover:translate-y-0">
                        <p className="mb-2 font-semibold text-slate-900 text-xs">Explicando as Cotas do Gemini (Free Tier)</p>
                        <p className="mb-2">A API do Google Gemini <strong>não possui um saldo mensal de tokens</strong> no plano gratuito. Em vez disso, ela opera com <strong>limites fixos diários e por minuto</strong>:</p>
                        <ul className="list-disc pl-4 mb-2 space-y-1">
                           <li><strong>Requisições diárias limitadas:</strong> O modelo mais avançado geralmente suporta cerca de <strong>20 a 50 requests por dia</strong> na faixa gratuita.</li>
                           <li><strong>Limites por minuto:</strong> Costuma existir uma trava de segurança (ex: 15 perguntas no mesmo minuto).</li>
                           <li><strong>Renovação:</strong> Os limites diários se renovam automaticamente à meia-noite (Horário do Pacífico - PT). O tempo de bloqueio para pequenos excessos gira em torno de minutos ou uma hora.</li>
                        </ul>
                        <p className="text-indigo-600 bg-indigo-50 p-2 rounded pt-2 pb-2">Se receber o aviso "Cota Esgotada", aguarde o tempo indicado ou o dia virar para fazer novas conexões gratuitamente.</p>
                        <div className="mt-3 after:content-[''] after:absolute after:top-full after:right-6 after:-mt-px after:border-[8px] after:border-transparent after:border-t-white relative drop-shadow-[0_1px_rgba(226,232,240,1)]"></div>
                     </div>
                  </span>
                </div>
              )}
            </div>
          </div>
        </footer>

      </main>

      {/* Modal Customizado de Confirmação */}
      <ConfirmModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={resetChat}
        title="Deseja limpar a conversa inteira?"
        message="Esta ação apagará permanentemente todo o histórico, ramificações de versões e interações atuais. O chat será reconfigurado para o estado inicial vazado."
      />

    </div>
  );
}
