import { Conversation, Folder, Message } from '../types';
import { systemPresets } from '../components/Sidebar';

export const STORAGE_KEYS = {
  CONVERSATIONS: 'branchchat_conversations_v3',
  FOLDERS: 'branchchat_folders_v3',
  ACTIVE_CONVERSATION_ID: 'branchchat_active_conversation_id_v3',
};

export const FOLDER_COLORS = [
  { id: 'indigo', label: 'Índigo', bg: 'bg-indigo-500/15', text: 'text-indigo-400', border: 'border-indigo-500/30', dot: 'bg-indigo-400' },
  { id: 'emerald', label: 'Esmeralda', bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30', dot: 'bg-emerald-400' },
  { id: 'amber', label: 'Âmbar', bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', dot: 'bg-amber-400' },
  { id: 'rose', label: 'Rosa', bg: 'bg-rose-500/15', text: 'text-rose-400', border: 'border-rose-500/30', dot: 'bg-rose-400' },
  { id: 'cyan', label: 'Ciano', bg: 'bg-cyan-500/15', text: 'text-cyan-400', border: 'border-cyan-500/30', dot: 'bg-cyan-400' },
  { id: 'purple', label: 'Púrpura', bg: 'bg-purple-500/15', text: 'text-purple-400', border: 'border-purple-500/30', dot: 'bg-purple-400' },
  { id: 'blue', label: 'Azul', bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30', dot: 'bg-blue-400' },
];

export const getFolderColorConfig = (colorId?: string) => {
  return FOLDER_COLORS.find(c => c.id === colorId) || FOLDER_COLORS[0];
};

export const createInitialWelcomeMessages = (): Message[] => [
  {
    id: "welcome",
    role: "model",
    versions: [
      "Olá! Sou seu assistente de desenvolvimento avançado e interativo.\n\nSinta-se à vontade para enviar trechos de código ou dúvidas tecnológicas.\n\n💡 **Guia de Edição**: Você pode editar tanto as minhas respostas quanto os seus prompts anteriores a qualquer momento! Ao salvar como *Nova Versão*, você bifurca e ramifica a conversa mantendo o histórico intacto."
    ],
    activeVersionIndex: 0,
    isEditing: false,
    tempContent: ""
  }
];

export const createDefaultConversation = (folderId?: string | null): Conversation => {
  const now = Date.now();
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `conv-${now}-${Math.random().toString(36).substring(2, 9)}`,
    title: "Nova Conversa",
    folderId: folderId || null,
    messages: createInitialWelcomeMessages(),
    systemInstruction: systemPresets[0].prompt,
    activePresetId: systemPresets[0].id,
    usedModel: "gemini-2.5-flash",
    editBehavior: 'preserve',
    createdAt: now,
    updatedAt: now,
  };
};

export const createDefaultFolders = (): Folder[] => [
  {
    id: 'folder-projetos',
    name: 'Projetos & Arquitetura',
    color: 'indigo',
    createdAt: Date.now() - 20000,
  },
  {
    id: 'folder-estudos',
    name: 'Estudos & Tutoriais',
    color: 'emerald',
    createdAt: Date.now() - 10000,
  }
];

export const loadFoldersFromStorage = (): Folder[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FOLDERS);
    if (!raw) {
      const defaults = createDefaultFolders();
      saveFoldersToStorage(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    const defaults = createDefaultFolders();
    saveFoldersToStorage(defaults);
    return defaults;
  } catch (err) {
    console.warn('[storageHelpers] Erro ao carregar pastas do storage:', err);
    return createDefaultFolders();
  }
};

export const saveFoldersToStorage = (folders: Folder[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.FOLDERS, JSON.stringify(folders));
  } catch (err) {
    console.warn('[storageHelpers] Erro ao salvar pastas no storage:', err);
  }
};

export const loadConversationsFromStorage = (): Conversation[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONVERSATIONS);
    if (!raw) {
      const defaultConv = createDefaultConversation();
      saveConversationsToStorage([defaultConv]);
      return [defaultConv];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    const defaultConv = createDefaultConversation();
    saveConversationsToStorage([defaultConv]);
    return [defaultConv];
  } catch (err) {
    console.warn('[storageHelpers] Erro ao carregar conversas do storage:', err);
    return [createDefaultConversation()];
  }
};

export const saveConversationsToStorage = (conversations: Conversation[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.CONVERSATIONS, JSON.stringify(conversations));
  } catch (err) {
    console.warn('[storageHelpers] Erro ao salvar conversas no storage:', err);
  }
};

export const loadActiveConversationIdFromStorage = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_CONVERSATION_ID);
  } catch (err) {
    console.warn('[storageHelpers] Erro ao carregar activeConversationId:', err);
    return null;
  }
};

export const saveActiveConversationIdToStorage = (id: string): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_CONVERSATION_ID, id);
  } catch (err) {
    console.warn('[storageHelpers] Erro ao salvar activeConversationId:', err);
  }
};

export const generateSmartTitle = (firstMessage: string): string => {
  const clean = firstMessage.replace(/[\n\r\t]+/g, ' ').trim();
  if (!clean) return 'Nova Conversa';
  if (clean.length <= 42) return clean;
  return `${clean.slice(0, 42)}...`;
};

export const formatConversationDate = (timestamp: number): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  
  if (isToday) return `Hoje às ${timeStr}`;
  if (isYesterday) return `Ontem às ${timeStr}`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
