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
  AlertCircle,
  ListPlus,
  Play,
  Square,
  Plus,
  Sparkles,
  Layers,
  Trash,
  Download,
  Printer,
  Paperclip,
  UploadCloud,
  Folder as FolderIcon,
  FolderPlus,
  Edit3,
  Check,
  X,
  BookOpen
} from 'lucide-react';
import { Message, EditBehavior, Attachment, Folder as FolderType, Conversation } from './types';
import { Sidebar, systemPresets } from './components/Sidebar';
import { ConfirmModal } from './components/ConfirmModal';
import { MessageItem } from './components/MessageItem';
import { AttachmentPreview } from './components/AttachmentPreview';
import { MoveToFolderModal } from './components/MoveToFolderModal';
import { detectFileCategory, readFileAsBase64, uploadFileToGemini } from './utils/fileHelpers';
import { 
  loadConversationsFromStorage, 
  saveConversationsToStorage, 
  loadFoldersFromStorage, 
  saveFoldersToStorage, 
  loadActiveConversationIdFromStorage, 
  saveActiveConversationIdToStorage, 
  createDefaultConversation, 
  generateSmartTitle, 
  getFolderColorConfig 
} from './utils/storageHelpers';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export default function App() {
  // Estados de Histórico de Conversas e Pastas
  const [folders, setFolders] = useState<FolderType[]>(() => loadFoldersFromStorage());
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const loaded = loadConversationsFromStorage();
    return loaded.length > 0 ? loaded : [createDefaultConversation()];
  });
  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    const storedId = loadActiveConversationIdFromStorage();
    const loaded = loadConversationsFromStorage();
    if (storedId && loaded.some(c => c.id === storedId)) {
      return storedId;
    }
    return loaded[0]?.id || '';
  });

  const activeConversation = conversations.find(c => c.id === activeConversationId) || conversations[0];
  const activeFolder = activeConversation?.folderId 
    ? folders.find(f => f.id === activeConversation.folderId) 
    : null;
  const activeFolderColor = activeFolder ? getFolderColorConfig(activeFolder.color) : null;

  // Estado das mensagens do Chat
  const [messages, setMessages] = useState<Message[]>(() => {
    const loaded = loadConversationsFromStorage();
    const storedId = loadActiveConversationIdFromStorage();
    const initialConv = (storedId && loaded.find(c => c.id === storedId)) || loaded[0];
    return initialConv?.messages || createDefaultConversation().messages;
  });

  const [input, setInput] = useState("");
  const [systemInstruction, setSystemInstruction] = useState<string>(() => {
    const loaded = loadConversationsFromStorage();
    const storedId = loadActiveConversationIdFromStorage();
    const initialConv = (storedId && loaded.find(c => c.id === storedId)) || loaded[0];
    return initialConv?.systemInstruction || systemPresets[0].prompt;
  });
  const [activePresetId, setActivePresetId] = useState<string>(() => {
    const loaded = loadConversationsFromStorage();
    const storedId = loadActiveConversationIdFromStorage();
    const initialConv = (storedId && loaded.find(c => c.id === storedId)) || loaded[0];
    return initialConv?.activePresetId || "senior";
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isReaderMode, setIsReaderMode] = useState(false);
  const [readerFontSize, setReaderFontSize] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [readerTheme, setReaderTheme] = useState<'light' | 'dark' | 'sepia'>('light');
  const [editBehavior, setEditBehavior] = useState<EditBehavior>(() => {
    const loaded = loadConversationsFromStorage();
    const storedId = loadActiveConversationIdFromStorage();
    const initialConv = (storedId && loaded.find(c => c.id === storedId)) || loaded[0];
    return initialConv?.editBehavior || 'preserve';
  });
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [usedModel, setUsedModel] = useState<string>(() => {
    const loaded = loadConversationsFromStorage();
    const storedId = loadActiveConversationIdFromStorage();
    const initialConv = (storedId && loaded.find(c => c.id === storedId)) || loaded[0];
    return initialConv?.usedModel || "gemini-2.5-flash";
  });
  const [typingSpeed, setTypingSpeed] = useState<number>(15);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState("");

  // Modais de exclusão e edição de conversas/pastas
  const [conversationToDeleteId, setConversationToDeleteId] = useState<string | null>(null);
  const [isDeleteConvModalOpen, setIsDeleteConvModalOpen] = useState(false);
  const [folderToDeleteId, setFolderToDeleteId] = useState<string | null>(null);
  const [isDeleteFolderModalOpen, setIsDeleteFolderModalOpen] = useState(false);

  // Estados de edição do título da conversa no header
  const [isEditingHeaderTitle, setIsEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState("");
  const [isHeaderMoveModalOpen, setIsHeaderMoveModalOpen] = useState(false);

  // Estados para Fila Sequencial de Perguntas
  const [questionQueue, setQuestionQueue] = useState<string[]>([]);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(-1);
  const stopQueueRef = useRef(false);
  const questionQueueRef = useRef<string[]>([]);
  const isQueueActiveRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Estados para Anexos Multimodais (Imagens, PDFs, Planilhas, Textos)
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queueAttachmentsRef = useRef<Record<number, Attachment[]>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isSmartLocked, setIsSmartLocked] = useState(false);
  const isUserScrolledUpRef = useRef(false);
  const isSmoothScrollingRef = useRef(false);
  const prevMessagesLengthRef = useRef(messages.length);

  // Rolagem suave ou direta para o final do chat
  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = chatContainerRef.current;
    if (!el) return;

    isUserScrolledUpRef.current = false;
    setIsSmartLocked(false);

    if (behavior === 'smooth') {
      isSmoothScrollingRef.current = true;
      el.scrollTo({
        top: el.scrollHeight,
        behavior: 'smooth'
      });
      setTimeout(() => {
        isSmoothScrollingRef.current = false;
      }, 500);
    } else {
      isSmoothScrollingRef.current = false;
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleChatScroll = () => {
    // Se estiver no meio de uma animação intencional de rolagem programada, aguarda término
    if (isSmoothScrollingRef.current) return;

    const el = chatContainerRef.current;
    if (!el) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    // Margem de 60px para considerar que está no final
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    const isAtBottom = distanceFromBottom <= 60;

    if (isAtBottom) {
      if (isUserScrolledUpRef.current) {
        isUserScrolledUpRef.current = false;
        setIsSmartLocked(false);
      }
    } else {
      if (!isUserScrolledUpRef.current) {
        isUserScrolledUpRef.current = true;
        setIsSmartLocked(true);
      }
    }
  };

  // Detecção precoce de intenção de rolagem pelo mouse (scrollwheel)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY < 0) {
      // Usuário girou a roda do mouse para cima: interrompe imediatamente qualquer auto-scroll
      isSmoothScrollingRef.current = false;
      isUserScrolledUpRef.current = true;
      setIsSmartLocked(true);
    } else if (e.deltaY > 0) {
      // Usuário girou a roda do mouse para baixo: se atingir o final, reativa
      const el = chatContainerRef.current;
      if (el) {
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        if (distanceFromBottom <= 60) {
          isUserScrolledUpRef.current = false;
          setIsSmartLocked(false);
        }
      }
    }
  };

  // Interrompe animação programada ao toque na tela em dispositivos touch
  const handleTouchStart = () => {
    isSmoothScrollingRef.current = false;
  };

  // Gerenciamento inteligente de scroll de mensagens
  useEffect(() => {
    const el = chatContainerRef.current;
    if (!el) return;

    const isNewMessageAdded = messages.length > prevMessagesLengthRef.current;
    prevMessagesLengthRef.current = messages.length;

    // Se uma nova mensagem foi adicionada (ex: prompt enviado ou nova resposta iniciando):
    if (isNewMessageAdded) {
      isUserScrolledUpRef.current = false;
      setIsSmartLocked(false);
      scrollToBottom('smooth');
      return;
    }

    // Se estiver gerando resposta (streaming em tempo real) e o usuário NÃO tiver rolado para cima:
    if (isGenerating && !isUserScrolledUpRef.current) {
      // Auto-scroll instantâneo (sem animação suave para não concorrer com o gesto de rolagem do usuário)
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isGenerating]);

  // Ao trocar de conversa ativa, desce até o final
  useEffect(() => {
    isUserScrolledUpRef.current = false;
    setIsSmartLocked(false);
    const timer = setTimeout(() => {
      if (chatContainerRef.current) {
        chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [activeConversationId]);

  // Listener para quando o usuário troca de aba (visibilitychange)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && isGenerating && !isUserScrolledUpRef.current) {
        if (chatContainerRef.current) {
          chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isGenerating]);

  // Atalho de teclado (Esc) para sair do Modo Leitor
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isReaderMode) {
        setIsReaderMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReaderMode]);

  // Redimensionamento inteligente da caixa de input
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [input]);

  // Função para interromper a resposta da IA em andamento
  const handleStopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    stopQueueRef.current = true;
    setIsGenerating(false);
    setMessages(prev => prev.map(m => m.isStreaming ? { ...m, isStreaming: false } : m));
  };

  // Animação suave de digitação em tempo real
  const animateTypingText = async (
    targetModelMessageId: string,
    fullText: string,
    speedMs = 15
  ): Promise<void> => {
    // Divide o texto em fragmentos (palavras e pontuações) para digitação suave
    const chunks = fullText.split(/(\s+|\n+)/);
    let displayed = "";

    for (let i = 0; i < chunks.length; i++) {
      if (stopQueueRef.current || abortControllerRef.current?.signal.aborted) break;
      displayed += chunks[i];

      setMessages(prev =>
        prev.map(msg => {
          if (msg.id === targetModelMessageId) {
            const updatedVersions = [...msg.versions];
            updatedVersions[msg.activeVersionIndex] = displayed;
            return {
              ...msg,
              versions: updatedVersions,
              streamingStatus: undefined,
              isStreaming: true,
              isError: false
            };
          }
          return msg;
        })
      );

      // Intervalo suave a cada bloco de texto
      if (i % 2 === 0 && speedMs > 0) {
        await new Promise(r => setTimeout(r, speedMs));
      }
    }
  };

  // Motor central de streaming SSE com fallback resiliente
  const streamAIResponse = async (
    historyForAI: Message[],
    targetModelMessageId: string
  ): Promise<string> => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const validHistory = historyForAI.filter(
        msg => msg.id !== targetModelMessageId && (msg.versions[msg.activeVersionIndex]?.trim().length > 0 || (msg.attachments && msg.attachments.length > 0))
      );

      const formattedHistory = validHistory.map((msg, idx) => {
        // Mantém dados em base64 completos nas mensagens mais recentes (últimas 3) para evitar payloads gigantescos
        const isRecent = idx >= validHistory.length - 3;
        return {
          role: msg.role === 'user' ? 'user' : 'model',
          content: msg.versions[msg.activeVersionIndex] || '',
          attachments: isRecent
            ? (msg.attachments || [])
            : (msg.attachments || []).map(a => ({
                ...a,
                base64Data: undefined
              }))
        };
      });

      let accumulatedText = "";

      // 1. Tenta obter a resposta via Server-Sent Events (SSE)
      try {
        const response = await fetch("/api/chat/stream", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            messages: formattedHistory,
            systemInstruction: systemInstruction,
            requestedModel: usedModel
          }),
          signal: controller.signal
        });

        if (response.ok && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith("data:")) continue;

              const jsonPayload = trimmed.replace(/^data:\s*/, "");
              try {
                const data = JSON.parse(jsonPayload);

                if (data.error) {
                  throw new Error(data.error.message || "Erro retornado pelo serviço de IA.");
                }

                if (data.status) {
                  setMessages(prev =>
                    prev.map(msg => {
                      if (msg.id === targetModelMessageId) {
                        return {
                          ...msg,
                          streamingStatus: data.status,
                          isStreaming: true
                        };
                      }
                      return msg;
                    })
                  );
                }

                if (data.model) {
                  setUsedModel(data.model);
                }

                if (data.text) {
                  accumulatedText += data.text;

                  setMessages(prev =>
                    prev.map(msg => {
                      if (msg.id === targetModelMessageId) {
                        const updatedVersions = [...msg.versions];
                        updatedVersions[msg.activeVersionIndex] = accumulatedText;
                        return {
                          ...msg,
                          versions: updatedVersions,
                          streamingStatus: undefined,
                          isStreaming: true,
                          isError: false
                        };
                      }
                      return msg;
                    })
                  );
                }

                if (data.done) {
                  break;
                }
              } catch (jsonErr: any) {
                if (jsonErr.message && !jsonErr.message.includes("JSON")) {
                  throw jsonErr;
                }
              }
            }
          }
        }
      } catch (streamErr: any) {
        if (streamErr.name === 'AbortError') {
          throw streamErr;
        }
        console.warn("[Stream] Conexão SSE instável ou interrompida, acionando fallback HTTP seguro:", streamErr);
      }

      // 2. Fallback de Segurança Garantido: se o stream não retornou texto, busca via endpoint padrão com retentativa
      if (!accumulatedText.trim() && !controller.signal.aborted) {
        setMessages(prev =>
          prev.map(msg =>
            msg.id === targetModelMessageId
              ? { ...msg, streamingStatus: "Processando resposta com IA..." }
              : msg
          )
        );

        let fallbackData: any = null;
        let lastFallbackError: any = null;

        for (let attempt = 1; attempt <= 2; attempt++) {
          if (controller.signal.aborted) break;
          try {
            const fallbackResp = await fetch("/api/chat", {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                messages: formattedHistory,
                systemInstruction: systemInstruction,
                requestedModel: usedModel
              }),
              signal: controller.signal
            });

            if (!fallbackResp.ok) {
              const errJson = await fallbackResp.json().catch(() => ({}));
              throw new Error(errJson?.error?.message || `Erro do servidor (HTTP ${fallbackResp.status})`);
            }

            fallbackData = await fallbackResp.json();
            if (fallbackData?.text) break;
          } catch (fbErr: any) {
            lastFallbackError = fbErr;
            if (fbErr.name === 'AbortError') throw fbErr;
            if (attempt < 2) {
              await new Promise(r => setTimeout(r, 1000));
            }
          }
        }

        if (!fallbackData?.text) {
          const rawErr = lastFallbackError?.message || "";
          const friendlyMessage = rawErr.includes("Load failed") || rawErr.includes("Failed to fetch")
            ? "Instabilidade temporária de conexão com o servidor de IA. Por favor, reenvie sua mensagem."
            : (rawErr || "Não foi possível obter resposta da IA.");
          throw new Error(friendlyMessage);
        }

        if (fallbackData.model) {
          setUsedModel(fallbackData.model);
        }

        accumulatedText = fallbackData.text;
        // Executa digitação fluida do texto recebido
        await animateTypingText(targetModelMessageId, accumulatedText, typingSpeed);
      }

      // Finaliza o status de streaming da mensagem
      setMessages(prev =>
        prev.map(msg => {
          if (msg.id === targetModelMessageId) {
            const updatedVersions = [...msg.versions];
            if (!updatedVersions[msg.activeVersionIndex]) {
              updatedVersions[msg.activeVersionIndex] = accumulatedText;
            }
            return {
              ...msg,
              versions: updatedVersions,
              isStreaming: false,
              streamingStatus: undefined
            };
          }
          return msg;
        })
      );

      return accumulatedText;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log("Geração abortada pelo usuário.");
        setMessages(prev =>
          prev.map(msg =>
            msg.id === targetModelMessageId
              ? { ...msg, isStreaming: false, streamingStatus: undefined }
              : msg
          )
        );
        return "";
      }

      // Remove a mensagem vazia para não deixar cartão em branco
      setMessages(prev => prev.filter(m => m.id !== targetModelMessageId || m.versions[0].trim().length > 0));
      
      const errMsg = err?.message || "";
      if (errMsg.includes("Load failed") || errMsg.includes("Failed to fetch")) {
        throw new Error("Instabilidade temporária de rede ao processar mensagem. Por favor, tente novamente.");
      }
      throw err;
    } finally {
      abortControllerRef.current = null;
    }
  };

  // Função auxiliar de requisição para o backend (usada em re-prompting e edições)
  const requestAIService = async (currentMessages: Message[]) => {
    setIsGenerating(true);
    setErrorMessage("");

    const modelMessageId = crypto.randomUUID();
    const newModelMessage: Message = {
      id: modelMessageId,
      role: "model",
      versions: [""],
      activeVersionIndex: 0,
      isEditing: false,
      tempContent: "",
      isStreaming: true
    };

    setMessages([...currentMessages, newModelMessage]);

    try {
      await streamAIResponse(currentMessages, modelMessageId);
    } catch (err: any) {
      console.error("Erro ao solicitar resposta via streaming:", err);
      setErrorMessage(err?.message || "Não foi possível carregar a resposta da IA. Verifique sua chave Gemini.");
      // Em caso de falha sem texto, remove o balão vazio
      setMessages(prev => prev.filter(m => m.id !== modelMessageId || m.versions[0].trim().length > 0));
    } finally {
      setIsGenerating(false);
    }
  };

  // --- CONVERSORES AUXILIARES DE CORES OKLCH & OKLAB PARA RGB/RGBA (COMPATIBILIDADE COM HTML2CANVAS) ---

  const cleanNumStr = (str: string): string => {
    return str.replace(/[^\d.%\-]/g, '');
  };

  const oklabToRgb = (lStr: string, aStr: string, bStr: string, alphaStr?: string): string => {
    let L = parseFloat(cleanNumStr(lStr));
    if (lStr.includes('%')) L = L / 100;
    
    let labA = parseFloat(cleanNumStr(aStr));
    if (isNaN(labA)) labA = 0;
    
    let labB = parseFloat(cleanNumStr(bStr));
    if (isNaN(labB)) labB = 0;
    
    const l_lms = L + 0.3963377774 * labA + 0.2158037573 * labB;
    const m_lms = L - 0.1055613458 * labA - 0.0638541728 * labB;
    const s_lms = L - 0.0894841775 * labA - 1.2914855480 * labB;
    
    const l_linear = l_lms * l_lms * l_lms;
    const m_linear = m_lms * m_lms * m_lms;
    const s_linear = s_lms * s_lms * s_lms;
    
    const r_linear = 4.0767416621 * l_linear - 3.3077115913 * m_linear + 0.2309699292 * s_linear;
    const g_linear = -1.2684380046 * l_linear + 2.6097574011 * m_linear - 0.3413193965 * s_linear;
    const b_linear = -0.0041960863 * l_linear - 0.7034186147 * m_linear + 1.7076147010 * s_linear;
    
    const gammaCompress = (x: number): number => {
      if (x <= 0.0031308) return 12.92 * x;
      return 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
    };
    
    const r = Math.max(0, Math.min(255, Math.round(gammaCompress(r_linear) * 255)));
    const g = Math.max(0, Math.min(255, Math.round(gammaCompress(g_linear) * 255)));
    const b = Math.max(0, Math.min(255, Math.round(gammaCompress(b_linear) * 255)));
    
    if (alphaStr !== undefined) {
      let alpha = parseFloat(cleanNumStr(alphaStr));
      if (alphaStr.includes('%')) alpha = alpha / 100;
      if (isNaN(alpha)) alpha = 1;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return `rgb(${r}, ${g}, ${b})`;
  };

  const oklchToRgb = (lStr: string, cStr: string, hStr: string, aStr?: string): string => {
    let L = parseFloat(cleanNumStr(lStr));
    if (lStr.includes('%')) L = L / 100;
    
    let C = parseFloat(cleanNumStr(cStr));
    if (isNaN(C)) C = 0;
    
    let H = parseFloat(cleanNumStr(hStr));
    if (isNaN(H)) H = 0;
    
    const hRad = (H * Math.PI) / 180;
    
    const labA = C * Math.cos(hRad);
    const labB = C * Math.sin(hRad);
    
    const l_lms = L + 0.3963377774 * labA + 0.2158037573 * labB;
    const m_lms = L - 0.1055613458 * labA - 0.0638541728 * labB;
    const s_lms = L - 0.0894841775 * labA - 1.2914855480 * labB;
    
    const l_linear = l_lms * l_lms * l_lms;
    const m_linear = m_lms * m_lms * m_lms;
    const s_linear = s_lms * s_lms * s_lms;
    
    const r_linear = 4.0767416621 * l_linear - 3.3077115913 * m_linear + 0.2309699292 * s_linear;
    const g_linear = -1.2684380046 * l_linear + 2.6097574011 * m_linear - 0.3413193965 * s_linear;
    const b_linear = -0.0041960863 * l_linear - 0.7034186147 * m_linear + 1.7076147010 * s_linear;
    
    const gammaCompress = (x: number): number => {
      if (x <= 0.0031308) return 12.92 * x;
      return 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
    };
    
    const r = Math.max(0, Math.min(255, Math.round(gammaCompress(r_linear) * 255)));
    const g = Math.max(0, Math.min(255, Math.round(gammaCompress(g_linear) * 255)));
    const b = Math.max(0, Math.min(255, Math.round(gammaCompress(b_linear) * 255)));
    
    if (aStr !== undefined) {
      let alpha = parseFloat(cleanNumStr(aStr));
      if (aStr.includes('%')) alpha = alpha / 100;
      if (isNaN(alpha)) alpha = 1;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return `rgb(${r}, ${g}, ${b})`;
  };

  const sanitizeColorsInString = (cssText: string): string => {
    // Substituir oklch
    let sanitized = cssText.replace(/oklch\s*\(([^)]+)\)/gi, (match, inner) => {
      try {
        const parts = inner.trim().split(/\s*[\s/]\s*/);
        if (parts.length >= 3) {
          const res = oklchToRgb(parts[0], parts[1], parts[2], parts[3]);
          return res;
        }
        return "rgb(240, 240, 240)";
      } catch (e) {
        console.warn("[PDF Export] Falha ao converter oklch( " + inner + " )", e);
        return "rgb(240, 240, 240)";
      }
    });

    // Substituir oklab
    sanitized = sanitized.replace(/oklab\s*\(([^)]+)\)/gi, (match, inner) => {
      try {
        const parts = inner.trim().split(/\s*[\s/]\s*/);
        if (parts.length >= 3) {
          const res = oklabToRgb(parts[0], parts[1], parts[2], parts[3]);
          return res;
        }
        return "rgb(240, 240, 240)";
      } catch (e) {
        console.warn("[PDF Export] Falha ao converter oklab( " + inner + " )", e);
        return "rgb(240, 240, 240)";
      }
    });

    // Remover color-mix, color(), lch(), lab(), hwb() que o html2canvas não suporta
    sanitized = sanitized.replace(/color-mix\s*\([^)]+\)/gi, "rgb(240, 240, 240)");
    sanitized = sanitized.replace(/color\s*\([^)]+\)/gi, "rgb(240, 240, 240)");
    sanitized = sanitized.replace(/lch\s*\([^)]+\)/gi, "rgb(240, 240, 240)");
    sanitized = sanitized.replace(/lab\s*\([^)]+\)/gi, "rgb(240, 240, 240)");
    sanitized = sanitized.replace(/hwb\s*\([^)]+\)/gi, "rgb(240, 240, 240)");

    return sanitized;
  };

  const hasUnsupportedColor = (text: string): boolean => {
    return /oklch|oklab|color-mix|color\(|lch\(|lab\(|hwb\(/.test(text.toLowerCase());
  };

  const sanitizeInlineStyles = (element: HTMLElement) => {
    console.log("[PDF Export] Higienizando estilos inline nos elementos...");
    const elements = [element, ...Array.from(element.querySelectorAll('*'))] as HTMLElement[];
    let count = 0;
    for (const el of elements) {
      const styleAttr = el.getAttribute('style');
      if (styleAttr && hasUnsupportedColor(styleAttr)) {
        el.setAttribute('style', sanitizeColorsInString(styleAttr));
        count++;
      }
    }
    console.log(`[PDF Export] Total de ${count} elementos com estilos inline convertidos.`);
  };

  const prepareStylesheetsForPDF = async (): Promise<() => void> => {
    console.log("[PDF Export] Analisando e preparando folhas de estilo...");
    const stylesToRestore: { element: HTMLElement; originalDisabled: boolean }[] = [];
    const tempStyles: HTMLStyleElement[] = [];

    // 1. Processar todas as tags <style>
    try {
      const styleElements = Array.from(document.querySelectorAll('style'));
      console.log(`[PDF Export] Encontrados ${styleElements.length} elementos <style> para verificar.`);
      for (const styleEl of styleElements) {
        try {
          const text = styleEl.textContent || "";
          if (hasUnsupportedColor(text)) {
            const sanitizedText = sanitizeColorsInString(text);
            const tempStyle = document.createElement('style');
            tempStyle.textContent = sanitizedText;
            tempStyle.setAttribute('data-temp-pdf-style', 'true');
            document.head.appendChild(tempStyle);
            tempStyles.push(tempStyle);

            stylesToRestore.push({ element: styleEl, originalDisabled: styleEl.disabled });
            styleEl.disabled = true;
          }
        } catch (err) {
          console.warn("[PDF Export] Erro ao processar elemento <style>:", err);
        }
      }
    } catch (outerStyleError) {
      console.warn("[PDF Export] Erro ao listar ou selecionar elementos style:", outerStyleError);
    }

    // 2. Processar todas as tags <link rel="stylesheet">
    try {
      const linkElements = Array.from(document.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
      console.log(`[PDF Export] Encontrados ${linkElements.length} elementos <link rel="stylesheet"> para analisar.`);
      for (const linkEl of linkElements) {
        try {
          const sheet = linkEl.sheet;
          if (sheet) {
            let cssRulesText = "";
            try {
              const rules = Array.from(sheet.cssRules);
              cssRulesText = rules.map(rule => rule.cssText).join("\n");
            } catch (cssError) {
              try {
                if (linkEl.href) {
                  const response = await fetch(linkEl.href);
                  if (response.ok) {
                    cssRulesText = await response.text();
                  }
                }
              } catch (fetchError) {
                console.warn("[PDF Export] Erro ao buscar folha de estilo externa:", linkEl.href, fetchError);
              }
            }

            if (cssRulesText && hasUnsupportedColor(cssRulesText)) {
              const sanitizedText = sanitizeColorsInString(cssRulesText);
              const tempStyle = document.createElement('style');
              tempStyle.textContent = sanitizedText;
              tempStyle.setAttribute('data-temp-pdf-style', 'true');
              document.head.appendChild(tempStyle);
              tempStyles.push(tempStyle);

              stylesToRestore.push({ element: linkEl, originalDisabled: linkEl.disabled });
              linkEl.disabled = true;
              console.log(`[PDF Export] Folha de estilo link ${linkEl.href} desativada e substituída por versão higienizada.`);
            }
          }
        } catch (err) {
          console.warn("[PDF Export] Não foi possível processar folha de estilo link:", linkEl.href, err);
        }
      }
    } catch (outerLinkError) {
      console.warn("[PDF Export] Erro ao listar elementos link:", outerLinkError);
    }

    return () => {
      console.log("[PDF Export] Restaurando folhas de estilo originais...");
      for (const tempStyle of tempStyles) {
        if (tempStyle.parentNode) {
          tempStyle.parentNode.removeChild(tempStyle);
        }
      }
      for (const item of stylesToRestore) {
        if ('disabled' in item.element) {
          (item.element as any).disabled = item.originalDisabled;
        }
      }
      console.log("[PDF Export] Folhas de estilo originais restauradas.");
    };
  };

  // --- FUNÇÕES DE EXPORTAÇÃO ---

  const handleExportJSON = () => {
    try {
      const dataToExport = {
        exportedAt: new Date().toISOString(),
        editBehavior: editBehavior,
        systemInstruction: systemInstruction,
        messages: messages.map(msg => ({
          id: msg.id,
          role: msg.role,
          activeVersionIndex: msg.activeVersionIndex,
          versions: msg.versions
        }))
      };

      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
        JSON.stringify(dataToExport, null, 2)
      )}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", jsonString);
      downloadAnchor.setAttribute("download", `historico-chat-${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err) {
      console.error("Erro ao exportar JSON:", err);
      setErrorMessage("Não foi possível exportar a sessão como JSON.");
    }
  };

  const handleExportMarkdown = () => {
    try {
      let mdContent = `# Histórico de Chat - ${new Date().toLocaleDateString('pt-BR')}\n\n`;
      
      if (systemInstruction) {
        mdContent += `**Instrução do Sistema:**\n> ${systemInstruction.replace(/\n/g, '\n> ')}\n\n---\n\n`;
      }
      
      messages.forEach(msg => {
        mdContent += `### ${msg.role === 'user' ? 'Você' : 'Assistente'} (Versão ${msg.activeVersionIndex + 1}/${msg.versions.length})\n\n`;
        mdContent += `${msg.versions[msg.activeVersionIndex]}\n\n---\n\n`;
      });
      
      const mdString = `data:text/markdown;charset=utf-8,${encodeURIComponent(mdContent)}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", mdString);
      downloadAnchor.setAttribute("download", `historico-chat-${new Date().toISOString().slice(0, 10)}.md`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err) {
      console.error("Erro ao exportar Markdown:", err);
      setErrorMessage("Não foi possível exportar a sessão como Markdown.");
    }
  };

  const handlePrint = () => {
    if (messages.length === 0) {
      setErrorMessage("O histórico de mensagens do chat está vazio para imprimir.");
      return;
    }
    setErrorMessage("");

    try {
      const escapeHtml = (str: string) => {
        return (str || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");
      };

      const printHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Histórico de Chat - ${new Date().toLocaleDateString('pt-BR')}</title>
  <style>
    @page { margin: 15mm; size: A4; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.6;
      margin: 0;
      padding: 24px;
    }
    .header {
      border-bottom: 2px solid #cbd5e1;
      padding-bottom: 14px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .header h1 { margin: 0 0 4px 0; font-size: 22px; color: #1e293b; }
    .header p { margin: 0; font-size: 12px; color: #64748b; }
    .header .meta { font-size: 11px; color: #94a3b8; text-align: right; }
    .system-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #6366f1;
      padding: 12px 16px;
      margin-bottom: 24px;
      border-radius: 6px;
      font-size: 13px;
    }
    .system-box strong { color: #4338ca; display: block; margin-bottom: 4px; }
    .message-container { display: flex; flex-direction: column; gap: 16px; }
    .message {
      padding: 16px 20px;
      border-radius: 8px;
      page-break-inside: avoid;
      break-inside: avoid;
      border: 1px solid #e2e8f0;
    }
    .message-user {
      background-color: #f8fafc;
      border-left: 4px solid #4f46e5;
    }
    .message-model {
      background-color: #ffffff;
      border-left: 4px solid #0284c7;
    }
    .msg-header {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid #f1f5f9;
    }
    .msg-header .author { color: #334155; display: flex; align-items: center; gap: 6px; }
    .msg-header .info { color: #94a3b8; font-weight: normal; font-size: 11px; }
    .msg-body {
      font-size: 14px;
      white-space: pre-wrap;
      word-break: break-word;
      color: #1e293b;
    }
    pre, code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12.5px;
    }
    code {
      background: #f1f5f9;
      padding: 2px 5px;
      border-radius: 4px;
    }
    pre {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Histórico de Conversa</h1>
      <p>Gerado em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')} • Modelo: ${escapeHtml(usedModel)}</p>
    </div>
    <div class="meta">
      ${messages.length} mensagens • ~${totalTokensEstimate.toLocaleString('pt-BR')} tokens
    </div>
  </div>

  ${systemInstruction ? `
  <div class="system-box">
    <strong>Instrução do Sistema</strong>
    <div>${escapeHtml(systemInstruction)}</div>
  </div>` : ''}

  <div class="message-container">
    ${messages.map((msg, i) => `
      <div class="message ${msg.role === 'user' ? 'message-user' : 'message-model'}">
        <div class="msg-header">
          <span class="author">${msg.role === 'user' ? '👤 Você' : '🤖 IA Gemini'}</span>
          <span class="info">Bloco #${i + 1} ${msg.versions.length > 1 ? `(v${msg.activeVersionIndex + 1}/${msg.versions.length})` : ''}</span>
        </div>
        <div class="msg-body">${escapeHtml(msg.versions[msg.activeVersionIndex] || '')}</div>
      </div>
    `).join('')}
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 100);
    };
  </script>
</body>
</html>`;

      // 1. Tenta imprimir usando um iframe isolado
      const printIframe = document.createElement('iframe');
      printIframe.style.position = 'fixed';
      printIframe.style.right = '0';
      printIframe.style.bottom = '0';
      printIframe.style.width = '0';
      printIframe.style.height = '0';
      printIframe.style.border = '0';
      document.body.appendChild(printIframe);

      const iframeDoc = printIframe.contentWindow?.document;
      if (iframeDoc) {
        iframeDoc.open();
        iframeDoc.write(printHtml);
        iframeDoc.close();

        let printed = false;
        try {
          printIframe.contentWindow?.focus();
          printIframe.contentWindow?.print();
          printed = true;
        } catch (iframeErr) {
          console.warn("[Print] Impressão via iframe restrita pelo navegador:", iframeErr);
        }

        // Se o print do iframe foi bloqueado por restrição de sandbox/iframe:
        if (!printed) {
          const blob = new Blob([printHtml], { type: 'text/html;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const newWin = window.open(url, '_blank');
          if (!newWin) {
            // Se nova janela também for bloqueada, executa a exportação PDF garantida
            console.log("[Print] Popup bloqueado, acionando gerador de PDF estilizado...");
            handleExportPDF();
          }
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        }

        setTimeout(() => {
          if (document.body.contains(printIframe)) {
            document.body.removeChild(printIframe);
          }
        }, 15000);
      } else {
        // Fallback direto
        window.print();
      }
    } catch (err) {
      console.error("[Print] Erro na rotina de impressão:", err);
      handleExportPDF();
    }
  };

  const handleExportPDF = async () => {
    console.log("[PDF Export] Iniciando processo handleExportPDF...");
    const container = document.getElementById('chat-messages-container');
    if (!container) {
      console.error("[PDF Export] Erro: Elemento 'chat-messages-container' não foi encontrado.");
      setErrorMessage("Não foi possível localizar o contêiner de mensagens do chat.");
      return;
    }

    if (messages.length === 0) {
      console.warn("[PDF Export] Tentativa de exportar chat vazio. Abortando.");
      setErrorMessage("O histórico de mensagens do chat está vazio.");
      return;
    }

    const originalGetComputedStyle = window.getComputedStyle;
    let didOverrideStyle = false;
    let restoreStylesheets: (() => void) | null = null;

    try {
      setIsExportingPDF(true);
      setErrorMessage("");

      // Sobrescrever getComputedStyle para lidar com cores oklch e oklab retornadas pelo navegador
      try {
        console.log("[PDF Export] Substituindo window.getComputedStyle por proxy de compatibilidade...");
        (window as any).getComputedStyle = function (el: Element, pseudo?: string | null) {
          const style = originalGetComputedStyle.call(window, el, pseudo);
          return new Proxy(style, {
            get(target, prop) {
              const val = Reflect.get(target, prop);
              if (typeof val === 'string' && hasUnsupportedColor(val)) {
                return sanitizeColorsInString(val);
              }
              if (typeof val === 'function') {
                if (prop === 'getPropertyValue') {
                  return function(propertyName: string) {
                    const originalVal = target.getPropertyValue(propertyName);
                    if (typeof originalVal === 'string' && hasUnsupportedColor(originalVal)) {
                      return sanitizeColorsInString(originalVal);
                    }
                    return originalVal;
                  };
                }
                return val.bind(target);
              }
              return val;
            }
          }) as any;
        };
        didOverrideStyle = true;
        console.log("[PDF Export] Proxy de window.getComputedStyle ativado com sucesso.");
      } catch (errStyle) {
        console.warn("[PDF Export] Não foi possível interceptar getComputedStyle:", errStyle);
      }

      // 1. Preparar e higienizar todas as folhas de estilo que utilizam 'oklch' ou 'oklab'
      restoreStylesheets = await prepareStylesheetsForPDF();

      // 2. Criar um clone temporário para calcular a altura total real sem restrições de scroll
      console.log("[PDF Export] Criando clone temporário para renderização do PDF...");
      const clone = container.cloneNode(true) as HTMLElement;
      
      // Sanitizar quaisquer estilos inline no clone contendo oklch ou oklab
      sanitizeInlineStyles(clone);

      // Estilizar o clone para que fique escondido (off-screen) mas preserve a largura visual e mostre toda a altura
      clone.id = "chat-messages-container-clone";
      clone.style.position = 'absolute';
      clone.style.top = '-99999px';
      clone.style.left = '0';
      clone.style.width = `${container.clientWidth}px`;
      clone.style.height = 'auto';
      clone.style.maxHeight = 'none';
      clone.style.overflow = 'visible';
      clone.style.padding = '48px';
      clone.style.backgroundColor = '#f8fafc'; // Fundo claro elegante
      
      // Regra de estilo específica para elementos 'pre' e 'code' no PDF
      const codeElements = clone.querySelectorAll('pre, code');
      codeElements.forEach(el => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.wordBreak = 'break-word';
        htmlEl.style.whiteSpace = 'pre-wrap';
      });
      
      // Remover as classes CSS que restringem altura e ativam scroll interno
      clone.classList.remove('flex-1', 'overflow-y-auto');
      
      document.body.appendChild(clone);
      console.log("[PDF Export] Clone temporário inserido no DOM off-screen.");

      // Aguarda o navegador calcular os estilos do clone
      await new Promise(resolve => setTimeout(resolve, 350));

      const pdfWidth = 210; // A4 width em mm
      const pdfHeight = 297; // A4 height em mm
      const marginX = 10;
      const marginY = 15;
      const usableWidth = pdfWidth - (2 * marginX);
      const usableHeight = pdfHeight - (2 * marginY);
      
      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
      let currentYMm = marginY;
      let pageCount = 1;
      
      const children = Array.from(clone.children) as HTMLElement[];
      setExportStatus("Renderizando elementos...");
      
      for (let i = 0; i < children.length; i++) {
        setExportProgress(10 + Math.round((i / children.length) * 80));
        
        const child = children[i];
        if (child.offsetHeight === 0) continue;
        
        try {
          const canvas = await html2canvas(child, {
            scale: 1.5,
            useCORS: true,
            backgroundColor: '#f8fafc',
            logging: false,
            windowWidth: container.clientWidth
          });

          const imgData = canvas.toDataURL('image/jpeg', 0.85);
          const imgHeightMm = (canvas.height * usableWidth) / canvas.width;

          // Se a imagem for maior que a página inteira, precisamos dividir o bloco em partes
          if (imgHeightMm > usableHeight) {
            // If not at top, go to new page
            if (currentYMm > marginY) {
              pdf.addPage();
              currentYMm = marginY;
              pageCount++;
            }
            
            let remainingHeightMm = imgHeightMm;
            let sourceYMm = 0;
            
            while (remainingHeightMm > 0) {
              if (sourceYMm > 0) {
                  pdf.addPage();
                  pageCount++;
              }
              let heightToDraw = Math.min(remainingHeightMm, usableHeight);
              
              pdf.addImage(imgData, 'JPEG', marginX, marginY - sourceYMm, usableWidth, imgHeightMm, undefined, 'FAST');
              
              // Mask top margin
              pdf.setFillColor(255, 255, 255);
              pdf.rect(0, 0, pdfWidth, marginY, 'F');
              
              // Mask bottom margin
              pdf.rect(0, marginY + heightToDraw, pdfWidth, pdfHeight - (marginY + heightToDraw), 'F');
              
              remainingHeightMm -= heightToDraw;
              sourceYMm += heightToDraw;
            }
            currentYMm = marginY; // Finish long block on new page
          } else {
            // Normal case: fits in a page
            if (currentYMm + imgHeightMm > pdfHeight - marginY) {
              pdf.addPage();
              currentYMm = marginY;
              pageCount++;
            }
            
            pdf.addImage(imgData, 'JPEG', marginX, currentYMm, usableWidth, imgHeightMm, undefined, 'FAST');
            currentYMm += imgHeightMm;
          }
        } catch (blockErr) {
          console.error(`[PDF Export] Erro ao renderizar bloco/mensagem ${i}:`, blockErr);
          // Ignora bloco com erro para não travar a exportação completa
        }
      }

      setExportStatus("Gerando arquivo PDF...");
      setExportProgress(95);

      // Remove o clone do DOM
      document.body.removeChild(clone);
      console.log(`[PDF Export] Clone temporário removido do DOM. Documento PDF gerado com ${pageCount} página(s).`);

      const formattedDate = new Date().toISOString().slice(0, 10);
      console.log(`[PDF Export] Salvando arquivo PDF com o nome: historico-chat-${formattedDate}.pdf`);
      pdf.save(`historico-chat-${formattedDate}.pdf`);

      setExportProgress(100);
      setExportStatus("Concluído!");
      console.log("[PDF Export] Salvamento do arquivo acionado com sucesso!");
    } catch (err: any) {
      console.error("[PDF Export] Erro crítico no fluxo de geração do PDF:", err);
      setErrorMessage("Erro técnico ao exportar para PDF. Tente salvar em JSON.");
    } finally {
      console.log("[PDF Export] Restaurando manipuladores e estilos globais...");
      if (didOverrideStyle) {
        try {
          (window as any).getComputedStyle = originalGetComputedStyle;
          console.log("[PDF Export] Original window.getComputedStyle restaurado.");
        } catch (restoreErr) {
          console.error("[PDF Export] Erro ao restaurar getComputedStyle original:", restoreErr);
        }
      }
      if (restoreStylesheets) {
        try {
          restoreStylesheets();
          console.log("[PDF Export] Versão temporária de folhas de estilo removida e originais restauradas.");
        } catch (restoreErr) {
          console.error("[PDF Export] Erro ao restaurar folhas de estilo originais:", restoreErr);
        }
      }
      console.log("[PDF Export] Fluxo de exportação finalizado.");
      
      setTimeout(() => {
        setIsExportingPDF(false);
        setExportProgress(0);
      }, 1000);
    }
  };

  // --- FUNÇÕES DE ANEXOS E MULTIMODAL (IMAGENS, PDFS, PLANILHAS, TEXTO) ---

  const handleFileUpload = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    for (const file of fileArray) {
      // Limite de segurança de 25MB por arquivo
      if (file.size > 25 * 1024 * 1024) {
        setErrorMessage(`O arquivo '${file.name}' excede o limite máximo permitido de 25MB.`);
        continue;
      }

      const id = crypto.randomUUID();
      const category = detectFileCategory(file);

      // Cria o anexo com status de carregando
      const newAttachment: Attachment = {
        id,
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        category,
        uploading: true,
        uploadProgress: 10
      };

      setAttachments(prev => [...prev, newAttachment]);

      try {
        const { base64Data, dataUrl } = await readFileAsBase64(file);

        // Se for imagem ou documento leve (< 3MB), mantemos inline Base64
        // Se for PDF, planilha ou arquivo pesado (> 3MB), enviamos via Files API do Gemini
        const isHeavyOrPdf = category === 'pdf' || category === 'csv' || file.size > 3 * 1024 * 1024;

        if (isHeavyOrPdf) {
          // Upload temporário para a Files API do Gemini
          const { fileUri } = await uploadFileToGemini(file.name, file.type || 'application/pdf', base64Data);
          
          setAttachments(prev =>
            prev.map(att =>
              att.id === id
                ? {
                    ...att,
                    uploading: false,
                    fileUri,
                    base64Data, // guardamos para exibição/fallback se aplicável
                    dataUrl: category === 'image' ? dataUrl : undefined
                  }
                : att
            )
          );
        } else {
          // Envio direto Base64 (Inline Data)
          setAttachments(prev =>
            prev.map(att =>
              att.id === id
                ? {
                    ...att,
                    uploading: false,
                    base64Data,
                    dataUrl
                  }
                : att
            )
          );
        }
      } catch (err: any) {
        console.error(`Erro ao processar arquivo '${file.name}':`, err);
        setAttachments(prev =>
          prev.map(att =>
            att.id === id
              ? {
                  ...att,
                  uploading: false,
                  error: err?.message || 'Falha ao processar arquivo'
                }
              : att
          )
        );
        setErrorMessage(`Não foi possível carregar o anexo '${file.name}': ${err?.message || 'Erro desconhecido'}`);
      }
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments(prev => prev.filter(att => att.id !== id));
  };

  // Drag and Drop Handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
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

      // 1. Cria e adiciona a pergunta do usuário (com os anexos anexados se houver)
      const userMessageId = crypto.randomUUID();
      const currentAttachedFiles = queueAttachmentsRef.current[0] || (currentMessagesState.length === messages.length ? [...attachments] : []);
      
      // Limpa os anexos que acabaram de ser anexados
      if (currentMessagesState.length === messages.length && attachments.length > 0) {
        setAttachments([]);
      }
      
      const newUserMessage: Message = {
        id: userMessageId,
        role: "user",
        versions: [question],
        activeVersionIndex: 0,
        isEditing: false,
        tempContent: "",
        attachments: currentAttachedFiles.length > 0 ? currentAttachedFiles : undefined
      };

      currentMessagesState = [...currentMessagesState, newUserMessage];

      // 2. Cria o balão de resposta da IA com indicador de streaming ativo
      const modelMessageId = crypto.randomUUID();
      const newModelMessage: Message = {
        id: modelMessageId,
        role: "model",
        versions: [""],
        activeVersionIndex: 0,
        isEditing: false,
        tempContent: "",
        isStreaming: true
      };

      currentMessagesState = [...currentMessagesState, newModelMessage];
      setMessages(currentMessagesState);

      // Pequeno delay visual para animar o envio das mensagens de forma amigável
      await new Promise(resolve => setTimeout(resolve, 400));

      try {
        setIsGenerating(true);

        const textOutput = await streamAIResponse(
          currentMessagesState.filter(m => m.id !== modelMessageId),
          modelMessageId
        );

        if (stopQueueRef.current) {
          break;
        }

        // Atualiza a referência de estado local com a mensagem concluída
        currentMessagesState = currentMessagesState.map(m =>
          m.id === modelMessageId
            ? { ...m, versions: [textOutput || m.versions[0]], isStreaming: false }
            : m
        );

        // Remove o item que acabou de processar do topo da fila
        const updated = questionQueueRef.current.slice(1);
        updateQueue(updated);
      } catch (err: any) {
        console.error("Erro no processamento via streaming:", err);
        setErrorMessage(`Processamento interrompido: ${err?.message || err}`);
        // Remove a mensagem vazia em caso de falha
        setMessages(prev => prev.filter(m => m.id !== modelMessageId || m.versions[0].trim().length > 0));
        break; // Interrompe para poder tratar o erro
      } finally {
        setIsGenerating(false);
      }
    }

    isQueueActiveRef.current = false;
    setIsProcessingQueue(false);
    setCurrentQueueIndex(-1);
  };

  // Envio clássico de novas mensagens - agora passa pela fila unificada com suporte a anexos!
  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() && attachments.length === 0) return;

    // Se o usuário apenas enviou arquivos sem texto, monta um prompt descritivo padrão
    let questionText = input.trim();
    if (!questionText && attachments.length > 0) {
      const fileNames = attachments.map(a => a.name).join(', ');
      questionText = `Por favor, analise e descreva detalhadamente os seguintes arquivos anexados: ${fileNames}`;
    }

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

  // Limpa as mensagens da conversa ativa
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

  // Gerenciamento de Conversas
  const handleSelectConversation = (id: string) => {
    if (id === activeConversationId) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);

    const targetConv = conversations.find(c => c.id === id);
    if (!targetConv) return;

    setActiveConversationId(id);
    saveActiveConversationIdToStorage(id);

    setMessages(targetConv.messages || createDefaultConversation().messages);
    setSystemInstruction(targetConv.systemInstruction || systemPresets[0].prompt);
    setActivePresetId(targetConv.activePresetId || "senior");
    setUsedModel(targetConv.usedModel || "gemini-2.5-flash");
    setEditBehavior(targetConv.editBehavior || "preserve");
    setInput("");
    setAttachments([]);
    setQuestionQueue([]);
    setErrorMessage("");
    setIsEditingHeaderTitle(false);
  };

  const handleNewConversation = (targetFolderId?: string | null) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);

    const newConv = createDefaultConversation(targetFolderId);
    const updated = [newConv, ...conversations];
    setConversations(updated);
    saveConversationsToStorage(updated);

    setActiveConversationId(newConv.id);
    saveActiveConversationIdToStorage(newConv.id);

    setMessages(newConv.messages);
    setSystemInstruction(newConv.systemInstruction || systemPresets[0].prompt);
    setActivePresetId(newConv.activePresetId || "senior");
    setUsedModel(newConv.usedModel || "gemini-2.5-flash");
    setEditBehavior(newConv.editBehavior || "preserve");
    setInput("");
    setAttachments([]);
    setQuestionQueue([]);
    setErrorMessage("");
    setIsEditingHeaderTitle(false);
  };

  const handleDeleteConversation = (id: string) => {
    setConversationToDeleteId(id);
    setIsDeleteConvModalOpen(true);
  };

  const confirmDeleteConversation = () => {
    if (!conversationToDeleteId) return;

    const remaining = conversations.filter(c => c.id !== conversationToDeleteId);
    if (remaining.length === 0) {
      const freshConv = createDefaultConversation();
      setConversations([freshConv]);
      saveConversationsToStorage([freshConv]);
      setActiveConversationId(freshConv.id);
      saveActiveConversationIdToStorage(freshConv.id);
      setMessages(freshConv.messages);
      setSystemInstruction(freshConv.systemInstruction || systemPresets[0].prompt);
      setActivePresetId(freshConv.activePresetId || "senior");
      setUsedModel(freshConv.usedModel || "gemini-2.5-flash");
      setEditBehavior(freshConv.editBehavior || "preserve");
    } else {
      setConversations(remaining);
      saveConversationsToStorage(remaining);

      if (conversationToDeleteId === activeConversationId) {
        const nextActive = remaining[0];
        setActiveConversationId(nextActive.id);
        saveActiveConversationIdToStorage(nextActive.id);
        setMessages(nextActive.messages);
        setSystemInstruction(nextActive.systemInstruction || systemPresets[0].prompt);
        setActivePresetId(nextActive.activePresetId || "senior");
        setUsedModel(nextActive.usedModel || "gemini-2.5-flash");
        setEditBehavior(nextActive.editBehavior || "preserve");
      }
    }

    setConversationToDeleteId(null);
    setIsDeleteConvModalOpen(false);
  };

  const handleRenameConversation = (id: string, newTitle: string) => {
    setConversations(prev => {
      const updated = prev.map(c => c.id === id ? { ...c, title: newTitle, updatedAt: Date.now() } : c);
      saveConversationsToStorage(updated);
      return updated;
    });
  };

  const handleDuplicateConversation = (id: string) => {
    const orig = conversations.find(c => c.id === id);
    if (!orig) return;

    const now = Date.now();
    const copy: Conversation = {
      ...orig,
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `conv-${now}-${Math.random().toString(36).substring(2, 7)}`,
      title: `${orig.title} (Cópia)`,
      createdAt: now,
      updatedAt: now,
      messages: JSON.parse(JSON.stringify(orig.messages))
    };

    const updated = [copy, ...conversations];
    setConversations(updated);
    saveConversationsToStorage(updated);
    setActiveConversationId(copy.id);
    saveActiveConversationIdToStorage(copy.id);

    setMessages(copy.messages);
    setSystemInstruction(copy.systemInstruction || systemPresets[0].prompt);
    setActivePresetId(copy.activePresetId || "senior");
    setUsedModel(copy.usedModel || "gemini-2.5-flash");
    setEditBehavior(copy.editBehavior || "preserve");
  };

  const handleMoveConversationToFolder = (convId: string, folderId: string | null) => {
    setConversations(prev => {
      const updated = prev.map(c => 
        c.id === convId 
          ? { ...c, folderId: folderId || null, updatedAt: Date.now() } 
          : c
      );
      saveConversationsToStorage(updated);
      return updated;
    });
  };

  // Gerenciamento de Pastas
  const handleCreateFolder = (name: string, color: string) => {
    const newFolder: FolderType = {
      id: `folder-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name,
      color,
      createdAt: Date.now()
    };
    const updated = [...folders, newFolder];
    setFolders(updated);
    saveFoldersToStorage(updated);
  };

  const handleEditFolder = (id: string, name: string, color: string) => {
    const updated = folders.map(f => f.id === id ? { ...f, name, color } : f);
    setFolders(updated);
    saveFoldersToStorage(updated);
  };

  const handleDeleteFolder = (id: string) => {
    setFolderToDeleteId(id);
    setIsDeleteFolderModalOpen(true);
  };

  const confirmDeleteFolder = () => {
    if (!folderToDeleteId) return;

    const updatedFolders = folders.filter(f => f.id !== folderToDeleteId);
    setFolders(updatedFolders);
    saveFoldersToStorage(updatedFolders);

    // Remove vínculo das conversas que estavam nesta pasta
    setConversations(prev => {
      const updated = prev.map(c => c.folderId === folderToDeleteId ? { ...c, folderId: null } : c);
      saveConversationsToStorage(updated);
      return updated;
    });

    setFolderToDeleteId(null);
    setIsDeleteFolderModalOpen(false);
  };

  // Sincronização automática das mensagens e dados da conversa ativa
  useEffect(() => {
    if (!activeConversationId) return;
    // Evita atualizar o estado de conversas a cada token de streaming para prevenir loops de renderização
    if (isGenerating) return;

    setConversations(prev => {
      const activeConv = prev.find(c => c.id === activeConversationId);
      if (!activeConv) return prev;

      // Se a conversa ainda tiver o título padrão e já tiver mensagem do usuário, gera um título inteligente
      let currentTitle = activeConv.title;
      const firstUserMsg = messages.find(m => m.role === 'user')?.versions[0];
      if ((currentTitle === 'Nova Conversa' || !currentTitle) && firstUserMsg) {
        currentTitle = generateSmartTitle(firstUserMsg);
      }

      const updated = prev.map(conv => {
        if (conv.id === activeConversationId) {
          return {
            ...conv,
            title: currentTitle,
            messages,
            systemInstruction,
            activePresetId,
            usedModel,
            editBehavior,
            updatedAt: Date.now(),
          };
        }
        return conv;
      });

      saveConversationsToStorage(updated);
      return updated;
    });
  }, [messages, systemInstruction, activePresetId, usedModel, editBehavior, activeConversationId, isGenerating]);

  const totalTokensEstimate = Math.ceil(
    messages.reduce(
      (acc, msg) => acc + (msg.versions[msg.activeVersionIndex]?.length || 0),
      0
    ) / 4
  );

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans overflow-hidden relative">
      
      {/* Sidebar de Histórico, Pastas e Configurações */}
      <Sidebar
        isOpen={!isReaderMode && isSidebarOpen}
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
        typingSpeed={typingSpeed}
        onTypingSpeedChange={setTypingSpeed}
        onClearChatClick={() => setIsConfirmModalOpen(true)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={handleRenameConversation}
        onDuplicateConversation={handleDuplicateConversation}
        onMoveConversationToFolder={handleMoveConversationToFolder}
        folders={folders}
        onCreateFolder={handleCreateFolder}
        onEditFolder={handleEditFolder}
        onDeleteFolder={handleDeleteFolder}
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
        
        {/* Header Dinâmico com Título Editável e Pasta */}
        <header className="h-16 border-b border-slate-200 bg-white px-3 md:px-6 flex items-center justify-between z-10 shrink-0 gap-2">
          <div className="flex items-center gap-2.5 overflow-hidden min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors shrink-0 cursor-pointer"
              title={isSidebarOpen ? "Ocultar Menu Lateral" : "Mostrar Menu Lateral"}
            >
              {isSidebarOpen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>

            {/* Título da Conversa Ativa com Edição Inline */}
            <div className="flex flex-col min-w-0 flex-1">
              {isEditingHeaderTitle ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (headerTitleDraft.trim() && activeConversation) {
                      handleRenameConversation(activeConversation.id, headerTitleDraft.trim());
                    }
                    setIsEditingHeaderTitle(false);
                  }}
                  className="flex items-center gap-1.5 py-0.5"
                >
                  <input
                    type="text"
                    autoFocus
                    value={headerTitleDraft}
                    onChange={(e) => setHeaderTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setIsEditingHeaderTitle(false);
                    }}
                    className="px-2 py-0.5 text-xs font-bold text-slate-900 border border-indigo-400 rounded-lg focus:outline-none bg-indigo-50/50 max-w-xs"
                  />
                  <button
                    type="submit"
                    className="p-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                    title="Salvar título"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingHeaderTitle(false)}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                    title="Cancelar"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <h1 
                    onClick={() => {
                      if (activeConversation) {
                        setHeaderTitleDraft(activeConversation.title);
                        setIsEditingHeaderTitle(true);
                      }
                    }}
                    className="text-sm font-bold text-slate-800 truncate cursor-pointer hover:text-indigo-600 transition-colors flex items-center gap-1.5"
                    title="Clique para renomear esta conversa"
                  >
                    <span className="truncate">{activeConversation?.title || 'Nova Conversa'}</span>
                    <Edit3 className="w-3.5 h-3.5 text-slate-400 hover:text-indigo-600 shrink-0 opacity-70" />
                  </h1>

                  {/* Badge de Pasta da Conversa Ativa */}
                  {activeFolder && activeFolderColor ? (
                    <button
                      type="button"
                      onClick={() => setIsHeaderMoveModalOpen(true)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${activeFolderColor.bg} ${activeFolderColor.text} ${activeFolderColor.border} shrink-0 hover:scale-105 transition-all cursor-pointer`}
                      title="Clique para mover esta conversa de pasta"
                    >
                      <FolderIcon className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[120px]">{activeFolder.name}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsHeaderMoveModalOpen(true)}
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium text-slate-400 border border-dashed border-slate-300 hover:text-indigo-600 hover:border-indigo-400 hover:bg-indigo-50/40 transition-all cursor-pointer shrink-0"
                      title="Organizar esta conversa em uma pasta"
                    >
                      <FolderPlus className="w-3 h-3" />
                      <span>Adicionar à Pasta</span>
                    </button>
                  )}
                </div>
              )}

              <span className="text-[11px] text-slate-500 truncate hidden sm:block">
                Ramificações de histórico & edição inline • {messages.length} bloco(s)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
            {/* Botão de Modo Leitor */}
            <button
              type="button"
              onClick={() => setIsReaderMode(!isReaderMode)}
              className={`px-2.5 py-1.5 border rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 ${
                isReaderMode 
                  ? 'bg-amber-600 text-white border-amber-500 hover:bg-amber-700 animate-pulse' 
                  : 'border-slate-200 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50'
              }`}
              title={isReaderMode ? "Sair do Modo Leitor" : "Ativar Modo Leitor (Foco total no texto, ocultando inputs e sidebar)"}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isReaderMode ? "Sair do Leitor" : "Modo Leitor"}</span>
            </button>

            {/* Botão de Nova Conversa rápido no Header */}
            <button
              type="button"
              onClick={() => handleNewConversation()}
              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold border border-indigo-200/80 rounded-lg text-xs flex items-center gap-1 transition-all cursor-pointer shadow-sm active:scale-95"
              title="Iniciar uma nova conversa"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Nova Conversa</span>
            </button>
            {/* Botão de Imprimir */}
            <button
              onClick={handlePrint}
              className="px-2.5 py-1.5 border border-slate-200 text-slate-700 hover:text-slate-900 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 bg-white hover:bg-slate-50"
              title="Imprimir conversa"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline font-bold">Imprimir</span>
            </button>
            
            {/* Botão de Exportar Markdown */}
            <button
              onClick={handleExportMarkdown}
              className="px-2.5 py-1.5 border border-slate-200 text-slate-700 hover:text-slate-900 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 bg-white hover:bg-slate-50"
              title="Exportar como documento Markdown (.md)"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline font-bold">Exportar MD</span>
              <span className="sm:hidden font-bold">MD</span>
            </button>

            {/* Botão de Exportar JSON */}
            <button
              onClick={handleExportJSON}
              className="px-2.5 py-1.5 border border-slate-200 text-slate-700 hover:text-slate-900 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 bg-white hover:bg-slate-50"
              title="Exportar todo o histórico (com todas as versões e ramificações) como arquivo JSON"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline font-bold">Exportar JSON</span>
              <span className="sm:hidden font-bold">JSON</span>
            </button>

            {/* Botão de Salvar PDF */}
            <button
              onClick={handleExportPDF}
              disabled={isExportingPDF}
              className={`px-2.5 py-1.5 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-sm active:scale-95 ${
                isExportingPDF 
                  ? 'bg-amber-100 text-amber-800 border border-amber-200 cursor-not-allowed select-none' 
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-indigo-600/10'
              }`}
              title={isExportingPDF ? "Exportando PDF..." : "Salvar chat estilizado em PDF (Geração de Alta Fidelidade)"}
            >
              {isExportingPDF ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-amber-800 border-t-transparent animate-spin rounded-full"></span>
                  <span className="hidden sm:inline font-bold">Gerando PDF...</span>
                  <span className="sm:hidden font-bold">Gerando...</span>
                </>
              ) : (
                <>
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline font-bold">Salvar PDF</span>
                  <span className="sm:hidden font-bold">PDF</span>
                </>
              )}
            </button>

            <div className="relative flex items-center bg-indigo-50 border border-indigo-100 rounded-lg pr-2">
              <span className="absolute left-2.5 w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse pointer-events-none"></span>
              <select
                value={usedModel}
                onChange={(e) => setUsedModel(e.target.value)}
                className="pl-6 py-1.5 pr-2 bg-transparent text-[11px] text-indigo-600 font-medium outline-none cursor-pointer appearance-none"
                title="Selecione o modelo de IA (afeta o custo e a cota diária)"
              >
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (~1500 req/dia - Estável)</option>
                <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite (~1500 req/dia - Econômico)</option>
                <option value="gemini-flash-latest">Gemini Flash Latest (~1500 req/dia)</option>
                <option value="gemini-3.5-flash">Gemini 3.5 Flash (~1500 req/dia - Alta Demanda)</option>
                <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (~50 req/dia - Raciocínio)</option>
              </select>
            </div>
          </div>
        </header>

        {/* Barra de Controles do Modo Leitor */}
        {isReaderMode && (
          <div className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-4 shadow-lg z-30 shrink-0 border-b border-slate-800 animate-fade-in">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-400" />
              <div>
                <span className="font-bold text-sm text-amber-300">Modo Leitor Ativo</span>
                <p className="text-[11px] text-slate-400">Visualização imersiva para estudo (Pressione Esc para sair)</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Ajuste de Fonte */}
              <div className="flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700">
                <span className="text-[11px] font-bold text-slate-400 px-2 select-none">Fonte:</span>
                <button
                  type="button"
                  onClick={() => setReaderFontSize('normal')}
                  className={`px-2 py-1 rounded text-xs font-bold transition-colors cursor-pointer ${readerFontSize === 'normal' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'}`}
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setReaderFontSize('large')}
                  className={`px-2 py-1 rounded text-xs font-bold transition-colors cursor-pointer ${readerFontSize === 'large' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'}`}
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() => setReaderFontSize('xlarge')}
                  className={`px-2 py-1 rounded text-xs font-bold transition-colors cursor-pointer ${readerFontSize === 'xlarge' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'}`}
                >
                  A+
                </button>
              </div>

              {/* Tema de Leitura */}
              <div className="flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700">
                <span className="text-[11px] font-bold text-slate-400 px-2 select-none">Tema:</span>
                <button
                  type="button"
                  onClick={() => setReaderTheme('light')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${readerTheme === 'light' ? 'bg-slate-200 text-slate-900' : 'text-slate-300 hover:text-white'}`}
                >
                  Claro
                </button>
                <button
                  type="button"
                  onClick={() => setReaderTheme('dark')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${readerTheme === 'dark' ? 'bg-slate-950 text-indigo-300 border border-indigo-500/50' : 'text-slate-300 hover:text-white'}`}
                >
                  Escuro
                </button>
                <button
                  type="button"
                  onClick={() => setReaderTheme('sepia')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${readerTheme === 'sepia' ? 'bg-[#f4e4bc] text-[#5f4b32]' : 'text-slate-300 hover:text-white'}`}
                >
                  Sépia
                </button>
              </div>

              {/* Sair do Modo Leitor */}
              <button
                type="button"
                onClick={() => setIsReaderMode(false)}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow"
                title="Sair do Modo Leitor (Esc)"
              >
                <X className="w-4 h-4" />
                <span>Sair do Modo Leitor</span>
              </button>
            </div>
          </div>
        )}

        {/* Listagem de Mensagens */}
        <div 
          ref={chatContainerRef}
          onScroll={handleChatScroll}
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          id="chat-messages-container" 
          className={`flex-1 overflow-y-auto p-4 md:p-6 space-y-6 messages-container relative transition-colors duration-300 ${
            isReaderMode 
              ? readerTheme === 'dark' 
                ? 'bg-slate-950 text-slate-100' 
                : readerTheme === 'sepia' 
                  ? 'bg-[#fbf0d9] text-[#5f4b32]' 
                  : 'bg-slate-50 text-slate-900'
              : 'bg-slate-50 text-slate-900'
          }`}
        >
          <div className={`max-w-4xl mx-auto space-y-6 pb-4 ${
            readerFontSize === 'xlarge' 
              ? 'text-lg md:text-xl' 
              : readerFontSize === 'large' 
                ? 'text-base md:text-lg' 
                : 'text-sm md:text-base'
          }`}>
            
            {/* Cabeçalho de Impressão (visível apenas na impressão) */}
            <div className="hidden print:block mb-6 pb-4 border-b-2 border-slate-300">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Histórico de Conversa</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Data: {new Date().toLocaleDateString('pt-BR')} às {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} • Modelo: {usedModel}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-400 font-mono">
                  {messages.length} bloco(s) • ~{totalTokensEstimate.toLocaleString('pt-BR')} tokens
                </div>
              </div>
              {systemInstruction && (
                <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Instrução do Sistema:</span>
                  <p className="mt-0.5 whitespace-pre-wrap">{systemInstruction}</p>
                </div>
              )}
            </div>
            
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

            {/* Aviso de erro com diagnóstico e botão de nova tentativa rápida */}
            {errorMessage && (
              <div className="bg-rose-50/90 border border-rose-200 text-rose-800 rounded-xl p-4 text-sm flex items-start justify-between gap-3 shadow-sm animate-fade-in">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-bold text-rose-900">Não foi possível carregar a resposta</span>
                    <p className="text-rose-700 leading-relaxed text-xs">{errorMessage}</p>
                    <div className="text-[11px] text-slate-500 pt-1 flex flex-wrap gap-2">
                      <span>💡 <strong>Dica:</strong> Se a API do Gemini estiver instável, aguarde alguns segundos ou envie sua mensagem novamente.</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage("")}
                  className="text-xs font-semibold px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-md transition-colors shrink-0 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Botão Flutuante de Voltar ao Final (Smart Lock) */}
          {isSmartLocked && (
            <div className="sticky bottom-4 flex justify-center z-20 pointer-events-none">
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="pointer-events-auto flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-xl text-xs font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer border border-indigo-500/30 animate-bounce"
                title="Smart Lock ativo: Auto-scroll pausado. Clique para voltar ao final."
              >
                <span>↓ Voltar ao final</span>
              </button>
            </div>
          )}
        </div>

        {/* Input de Envio de Mensagem (Oculto no Modo Leitor) */}
        {!isReaderMode && (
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

            {/* Preview de Anexos Pendentes */}
            {attachments.length > 0 && (
              <div className="mb-2 p-2.5 bg-slate-50 border border-slate-200/80 rounded-2xl">
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                    Arquivos Anexados ({attachments.length})
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Prontos para análise pelo Gemini
                  </span>
                </div>
                <AttachmentPreview 
                  attachments={attachments} 
                  onRemove={handleRemoveAttachment} 
                />
              </div>
            )}

            {/* Input Oculto de Arquivos */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleFileUpload(e.target.files);
                  e.target.value = '';
                }
              }}
              multiple
              accept="image/*,.pdf,.csv,.txt,.md,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql"
              className="hidden"
            />

            <form 
              onSubmit={handleSendMessage} 
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative flex items-end bg-white border rounded-2xl focus-within:ring-2 focus-within:ring-indigo-500/40 focus-within:border-indigo-500/50 shadow-sm transition-all p-1.5 gap-2 ${
                isDraggingOver 
                  ? 'border-dashed border-2 border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/20' 
                  : 'border-slate-250'
              }`}
            >
              {/* Overlay de Drag and Drop */}
              {isDraggingOver && (
                <div className="absolute inset-0 z-20 bg-indigo-500/10 backdrop-blur-[1px] rounded-2xl border-2 border-dashed border-indigo-500 flex items-center justify-center pointer-events-none">
                  <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm bg-white/90 px-4 py-2 rounded-xl shadow-md border border-indigo-200">
                    <UploadCloud className="w-5 h-5 text-indigo-600 animate-bounce" />
                    Solte seus arquivos aqui (Imagens, PDFs, CSVs, Código)
                  </div>
                </div>
              )}

              {/* Botão de Anexo */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all cursor-pointer shrink-0"
                title="Anexar imagens, PDFs, planilhas CSV ou documentos de texto"
              >
                <Paperclip className="w-5 h-5" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isProcessingQueue 
                    ? "Digite novas dúvidas (elas serão adicionadas no final da fila)..." 
                    : attachments.length > 0
                    ? "Descreva o que a IA deve fazer com os arquivos anexados ou pressione Enviar..."
                    : "Insira sua dúvida, anexe arquivos (PDFs, CSVs, Imagens) ou envie comandos..."
                }
                className="flex-1 bg-transparent py-3 px-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none disabled:opacity-50 resize-none max-h-[180px] leading-relaxed font-sans"
              />
              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleStopGenerating}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold p-3 rounded-xl transition-all shadow-md flex items-center justify-center shrink-0 cursor-pointer"
                  title="Parar resposta da IA"
                >
                  <Square className="w-5 h-5 fill-current text-white" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && attachments.length === 0}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold p-3 rounded-xl transition-all shadow-md shadow-indigo-600/10 flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none shrink-0 cursor-pointer"
                  title="Enviar mensagem e anexos"
                >
                  <Send className="w-5 h-5" />
                </button>
              )}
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
                    ~{totalTokensEstimate.toLocaleString('pt-BR')} / {usedModel.includes('pro') ? '2.000.000' : '1.000.000'} tokens
                  </strong>
                  
                  {/* Barra de Progresso */}
                  <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden mx-1" title="Capacidade do Modelo">
                    <div 
                      className={`h-full rounded-full transition-all duration-300 ${
                        (totalTokensEstimate / (usedModel.includes('pro') ? 2000000 : 1000000)) > 0.8 
                          ? 'bg-rose-500' 
                          : (totalTokensEstimate / (usedModel.includes('pro') ? 2000000 : 1000000)) > 0.5 
                            ? 'bg-amber-500' 
                            : 'bg-emerald-500'
                      }`} 
                      style={{ width: `${Math.min((totalTokensEstimate / (usedModel.includes('pro') ? 2000000 : 1000000)) * 100, 100)}%` }}
                    ></div>
                  </div>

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
        )}

      </main>

      {/* Modal de Limpar Mensagens Desta Conversa */}
      <ConfirmModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={resetChat}
        title="Deseja limpar as mensagens desta conversa?"
        message="Esta ação apagará as mensagens da conversa atual. O título e a pasta da conversa serão mantidos intactos."
        confirmText="Limpar Mensagens"
      />

      {/* Modal de Excluir Conversa */}
      <ConfirmModal
        isOpen={isDeleteConvModalOpen}
        onClose={() => {
          setIsDeleteConvModalOpen(false);
          setConversationToDeleteId(null);
        }}
        onConfirm={confirmDeleteConversation}
        title="Deseja excluir esta conversa?"
        message="Esta conversa e todo o seu histórico de mensagens e versões serão removidos permanentemente."
        confirmText="Excluir Conversa"
      />

      {/* Modal de Excluir Pasta */}
      <ConfirmModal
        isOpen={isDeleteFolderModalOpen}
        onClose={() => {
          setIsDeleteFolderModalOpen(false);
          setFolderToDeleteId(null);
        }}
        onConfirm={confirmDeleteFolder}
        title="Deseja excluir esta pasta?"
        message="A pasta será excluída. As conversas contidas nela NÃO serão apagadas e ficarão disponíveis em 'Sem Pasta'."
        confirmText="Excluir Pasta"
      />

      {/* Modal de Mover Conversa Ativa (disparado pelo Header) */}
      {isHeaderMoveModalOpen && activeConversation && (
        <MoveToFolderModal
          isOpen={isHeaderMoveModalOpen}
          onClose={() => setIsHeaderMoveModalOpen(false)}
          folders={folders}
          currentFolderId={activeConversation.folderId || null}
          conversationTitle={activeConversation.title}
          onSelectFolder={(targetFolderId) => {
            handleMoveConversationToFolder(activeConversation.id, targetFolderId);
            setIsHeaderMoveModalOpen(false);
          }}
          onCreateNewFolder={() => {
            setIsHeaderMoveModalOpen(false);
            const folderName = prompt('Nome da nova pasta:');
            if (folderName && folderName.trim()) {
              const newFolder: FolderType = {
                id: `folder-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                name: folderName.trim(),
                color: 'indigo',
                createdAt: Date.now()
              };
              const updated = [...folders, newFolder];
              setFolders(updated);
              saveFoldersToStorage(updated);
              handleMoveConversationToFolder(activeConversation.id, newFolder.id);
            }
          }}
        />
      )}

      {/* Progress Bar para Exportação de PDF */}
      {isExportingPDF && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[9999] flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4 flex flex-col items-center">
            <div className="w-12 h-12 text-indigo-600 mb-4 animate-bounce">
              <Download size={48} />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">Exportando PDF</h3>
            <p className="text-sm text-slate-500 mb-6 text-center">{exportStatus}</p>
            
            <div className="w-full bg-slate-100 rounded-full h-3 mb-2 overflow-hidden">
              <div 
                className="bg-indigo-600 h-3 rounded-full transition-all duration-300 ease-out" 
                style={{ width: `${exportProgress}%` }}
              ></div>
            </div>
            <p className="text-xs font-semibold text-indigo-600 self-end">{exportProgress}%</p>
          </div>
        </div>
      )}

    </div>
  );
}
