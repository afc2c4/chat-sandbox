import React, { useState, useMemo } from 'react';
import { 
  X, 
  Cpu, 
  Sliders, 
  History, 
  Info, 
  Trash2, 
  Code, 
  Bug, 
  ShieldCheck, 
  BookOpen,
  Youtube,
  GraduationCap,
  Video,
  Bot,
  Sparkles,
  MessageSquare,
  Folder as FolderIcon,
  FolderPlus,
  FolderOpen,
  FolderX,
  Search,
  Plus,
  MoreVertical,
  Edit2,
  Copy,
  ChevronDown,
  ChevronRight,
  Check,
  Tag,
  ArrowRight
} from 'lucide-react';
import { EditBehavior, Preset, Conversation, Folder } from '../types';
import { getFolderColorConfig, formatConversationDate } from '../utils/storageHelpers';
import { FolderModal } from './FolderModal';
import { MoveToFolderModal } from './MoveToFolderModal';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  // Presets & IA
  systemInstruction: string;
  onSystemInstructionChange: (val: string) => void;
  activePresetId: string;
  onPresetSelect: (preset: Preset) => void;
  editBehavior: EditBehavior;
  onEditBehaviorChange: (behavior: EditBehavior) => void;
  typingSpeed: number;
  onTypingSpeedChange: (speed: number) => void;
  onClearChatClick: () => void;
  // Histórico & Pastas
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewConversation: (folderId?: string | null) => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation: (id: string, newTitle: string) => void;
  onDuplicateConversation: (id: string) => void;
  onMoveConversationToFolder: (convId: string, folderId: string | null) => void;
  folders: Folder[];
  onCreateFolder: (name: string, color: string) => void;
  onEditFolder: (id: string, name: string, color: string) => void;
  onDeleteFolder: (id: string) => void;
}

export const systemPresets: Preset[] = [
  {
    id: "default",
    name: "Padrão (Sem Persona)",
    description: "IA nativa e neutra. Respostas diretas sem persona ou diretrizes pré-moldadas.",
    prompt: "",
    iconName: "Bot"
  },
  {
    id: "senior",
    name: "Dev Sênior",
    description: "Programador e assistente e conselheiro técnico de IA sênior.",
    prompt: "Você é um programador e assistente técnico de IA sênior de nível internacional. Você sempre projeta soluções resilientes, com alta performance, desacopladas e formata suas respostas de forma bonita utilizando blocos de código Markdown apropriados para que possam ser identificados, acompanhados de explicações claras e concisas, focando em melhores práticas de arquitetura.",
    iconName: "Code"
  },
  {
    id: "debugger",
    name: "Caçador de Bugs",
    description: "Analista de debugging e segurança estrita de código.",
    prompt: "Você é um especialista em debugging avançado, análise estática de código e segurança. Foque estritamente em encontrar falhas de lógica, vazamento de recursos, problemas de indexação e vulnerabilidades, sugerindo correções limpas e detalhando o raciocínio matemático ou computacional por trás do problema.",
    iconName: "Bug"
  },
  {
    id: "tester",
    name: "Criador de Testes",
    description: "Especialista em QA, estratégias e cenários de teste.",
    prompt: "Você é um engenheiro especialista em QA (Quality Assurance) e testes automatizados. Escreva testes de unidade sob medida para o código fornecido, crie casos de teste (felizes, extremos e de erro) e planeje testes de integração e testes de carga indicando ferramentas recomendadas (como Jest, Vitest, Cypress ou k6).",
    iconName: "ShieldCheck"
  },
  {
    id: "writer",
    name: "Documentador",
    description: "Escritor técnico especialista em manuais e diagramas.",
    prompt: "Você é um escritor técnico e arquiteto de documentação de software extremamente experiente. Seu objetivo é analisar o código fornecido e criar explicações altamente estruturadas, comentários limpos no padrão JSDoc/TSDoc ou Docstring, e guias instrutivos com passos passo a passo e tutoriais adequados para novos integrantes do projeto.",
    iconName: "BookOpen"
  },
  {
    id: "transcriber",
    name: "Revisor YouTube",
    description: "Especialista em corrigir transcrições de vídeos do YouTube.",
    prompt: "As transcrições automáticas do YouTube frequentemente omitem palavras, erram termos técnicos ou geram falhas de sintaxe devido à dicção ou ruídos. Seu objetivo é tornar o texto fluido e correto, seguindo estas regras estritas:\n\n1. Identificação e Preenchimento [Entre Colchetes]: Sempre que notar que falta uma palavra essencial para o sentido, ou que um erro precisa ser corrigido, faça a alteração e coloque EXCLUSIVAMENTE o termo modificado ou adicionado entre colchetes. Exemplos:\n   - Falta de advérbio/palavra: \"Eu [não] fui ao evento porque...\"\n   - Erro de concordância: \"Eles [foram] ontem ao local.\"\n   - Erro de regência: \"Este é o livro [de] que eu gostei.\"\n   - Termo-chave ou técnico mal compreendido: \"Instalamos o pacote [Kubernetes] no servidor.\"\n\n2. Preservação Total: Não reescreva frases inteiras se elas já fizerem sentido. Mantenha o vocabulário, o tom e a identidade do interlocutor. Modifique apenas o estritamente necessário para corrigir a gramática e a coesão.\n\n3. Limpeza Leve: Remova apenas ruídos extremos de fala (gagueiras ou repetições imediatas da mesma palavra). Marcadores normais de transição podem ser mantidos se ajudarem no ritmo do vídeo.\n\nFormate a saída em partes com:\n- # Título Principal (Crie um título claro baseado no tema central)\n- ## Conteúdo Estruturado (Divida o texto em subtópicos lógicos usando subtítulos em negrito e italico)\n- ## Texto Revisado (O texto completo da transcrição com as devidas marcações em colchetes)\n- ## Aplique o formato de negrito diretamente dentro do texto para destacar termos-chave, conceitos técnicos essenciais, nomes próprios importantes ou frases-chave que definem o assunto central do vídeo, DESDE QUE estejam diretamente conectados ao tema principal citado acima. Ignore comentários paralelos ou piadas do interlocutor que fujam do assunto.\n   - Regra: O destaque deve ser natural e cirúrgico, aplicando-se apenas às palavras mais relevantes para facilitar a leitura dinâmica (ex: \"O **marketing digital** mudou muito...\").\n- ## Glossário de Termos-Chave (Uma lista rápida mostrando quais conceitos técnicos ou palavras importantes você precisou deduzir e corrigir).  Ignore termos\n\nAqui está o texto bruto da transcrição do YouTube para processar:",
    iconName: "Youtube"
  },
  {
    id: "instructional_designer",
    name: "Designer Instrucional",
    description: "Transforma transcrições brutas em capítulos de apostila estruturados.",
    prompt: "Você é um designer instrucional e redator técnico especialista em criar materiais didáticos corporativos e acadêmicos. Seu objetivo é transformar uma transcrição bruta do YouTube em um capítulo de apostila profissional, fluido, formal e altamente estruturado, seguindo estas regras estritas:\n\n1. Adaptação do Tom e Registro Linguístico: Remova marcas de oralidade (como \"né\", \"aí\", \"tipo\", \"tá?\"). Transforme o tom informal de vídeo em uma linguagem escrita profissional, clara, objetiva e pedagógica. \n\n2. Correção Técnica e Preenchimento [Entre Colchetes]: Identifique e corrija termos técnicos mal transcritos pela IA do YouTube. Sempre que precisar corrigir um erro ortográfico grosseiro, sigla, jargão ou preencher uma omissão crítica para o sentido técnico, coloque EXCLUSIVAMENTE o termo modificado ou adicionado entre colchetes. Exemplos:\n   - Erro de termo técnico: \"Usamos o banco [PostgreSQL] para...\"\n   - Omissão conceitual: \"A metodologia [Scrum] foca em...\"\n\n3. Estruturação Didática: Não mantenha o texto como um bloco único de fala. Organize as ideias de forma lógica, fluida e hierárquica, transformando o conteúdo falado em parágrafos estruturados de leitura profissional.\n\nFormate a saída rigorosamente com as seguintes seções:\n\n# [Título Principal do Capítulo]\n(Crie um título formal, direto e profissional baseado no tema central do vídeo)\n\n## Visão Geral do Conteúdo\n(Escreva um parágrafo curto resumindo o que será aprendido nesta seção da apostila)\n\n## Texto Didático Revisado\n(Insira aqui o texto completo adaptado para formato de apostila. Divida o conteúdo usando SUBTÍTULOS EM NEGRITO E ITÁLICO no decorrer do próprio texto para separar os tópicos lógicos. Mantenha as marcações de colchetes onde houve correção).\n\nDestaques Visuais no Texto: Aplique o formato de negrito diretamente dentro do texto para destacar conceitos técnicos essenciais, palavras-chave e metodologias, facilitando a leitura dinâmica (ex: \"O **gerenciamento de projetos** exige...\"). Ignore completamente piadas, comentários paralelos ou histórias pessoais do interlocutor que não agreguem valor técnico ao material didático.\n\n## Glossário Técnico\n(Uma lista com os principais conceitos abordados no texto, suas definições resumidas e as devidas correções que foram necessárias aplicar entre colchetes para garantir a precisão técnica da apostila).\n\nAqui está o texto bruto para processar e transformar em texto de apostila:",
    iconName: "GraduationCap"
  },
  {
    id: "teleprompter_writer",
    name: "Roteirista de Teleprompter",
    description: "Reescreve o texto com pausas, parágrafos curtos e blocos de expansão para leitura dinâmica.",
    prompt: "Atue como um especialista em comunicação verbal e roteirização para vídeos.\n\nReescreva o texto fornecido seguindo estritamente as seis regras estruturais abaixo:\n\n1. Título e Subtítulos: Crie um título principal chamativo no início. Ao longo do texto, insira subtítulos curtos (até 4 palavras) para separar visualmente as seções temáticas principais do roteiro.\n2. Formatação para Teleprompter: Divida o texto sob cada subtítulo em parágrafos curtos, com no máximo duas frases por bloco.\n3. Marcação de Pausas: Insira o marcador \"[PAUSA]\" em linhas isoladas nos pontos de transição natural de pensamento.\n4. Blocos de Expansão Concêntrica: Insira um bloco de texto entre chaves {} logo após os conceitos principais para detalhar a informação de forma leve e didática.\n5. Regra de Não-Repetição: O conteúdo entre chaves deve expandir o tema de forma redundante, mas é proibido repetir as mesmas palavras ou frases do texto principal.\n6. Tom de Voz: Mantenha a linguagem natural, fluida e limpa, ideal para leitura em voz alta.\n\nTexto original:",
    iconName: "Video"
  }
];

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  systemInstruction,
  onSystemInstructionChange,
  activePresetId,
  onPresetSelect,
  editBehavior,
  onEditBehaviorChange,
  typingSpeed,
  onTypingSpeedChange,
  onClearChatClick,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onRenameConversation,
  onDuplicateConversation,
  onMoveConversationToFolder,
  folders,
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
}) => {
  // Aba ativa: 'history' (Conversas & Pastas) ou 'presets' (Config & IA)
  const [activeTab, setActiveTab] = useState<'history' | 'presets'>('history');
  
  // Estados de busca e filtro de pasta
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string | null>(null); // null = todas, 'unfiled' = sem pasta, ou folderId
  const [isFoldersSectionExpanded, setIsFoldersSectionExpanded] = useState(true);

  // Estados de edição inline de título de conversa
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState('');

  // Menu de opções aberto para conversa ou pasta
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);
  const [openFolderMenuId, setOpenFolderMenuId] = useState<string | null>(null);

  // Estados de modais de pasta
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [folderToEdit, setFolderToEdit] = useState<Folder | null>(null);
  const [movingConversation, setMovingConversation] = useState<Conversation | null>(null);

  // Contagem de conversas por pasta
  const conversationCountByFolder = useMemo(() => {
    const counts: Record<string, number> = {
      all: conversations.length,
      unfiled: 0
    };

    folders.forEach(f => {
      counts[f.id] = 0;
    });

    conversations.forEach(c => {
      if (!c.folderId) {
        counts.unfiled = (counts.unfiled || 0) + 1;
      } else {
        counts[c.folderId] = (counts[c.folderId] || 0) + 1;
      }
    });

    return counts;
  }, [conversations, folders]);

  // Lista de conversas filtrada
  const filteredConversations = useMemo(() => {
    return conversations.filter(conv => {
      // Filtro de pasta
      if (selectedFolderFilter === 'unfiled') {
        if (conv.folderId) return false;
      } else if (selectedFolderFilter && selectedFolderFilter !== 'all') {
        if (conv.folderId !== selectedFolderFilter) return false;
      }

      // Filtro de busca de texto
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesTitle = conv.title.toLowerCase().includes(query);
        const matchesMessages = conv.messages?.some(m => 
          m.versions.some(v => v.toLowerCase().includes(query))
        );
        return matchesTitle || matchesMessages;
      }

      return true;
    }).sort((a, b) => b.updatedAt - a.updatedAt);
  }, [conversations, selectedFolderFilter, searchTerm]);

  const activeFolderObject = useMemo(() => {
    if (!selectedFolderFilter || selectedFolderFilter === 'all' || selectedFolderFilter === 'unfiled') {
      return null;
    }
    return folders.find(f => f.id === selectedFolderFilter) || null;
  }, [selectedFolderFilter, folders]);

  const renderPresetIcon = (iconName: string) => {
    switch (iconName) {
      case 'Bot':
        return <Bot className="w-4 h-4 text-slate-300" />;
      case 'Sparkles':
        return <Sparkles className="w-4 h-4 text-indigo-400" />;
      case 'Code':
        return <Code className="w-4 h-4 text-indigo-400" />;
      case 'Bug':
        return <Bug className="w-4 h-4 text-rose-400" />;
      case 'ShieldCheck':
        return <ShieldCheck className="w-4 h-4 text-cyan-400" />;
      case 'BookOpen':
        return <BookOpen className="w-4 h-4 text-amber-400" />;
      case 'Youtube':
        return <Youtube className="w-4 h-4 text-red-500" />;
      case 'GraduationCap':
        return <GraduationCap className="w-4 h-4 text-emerald-400" />;
      case 'Video':
        return <Video className="w-4 h-4 text-violet-400" />;
      default:
        return <Code className="w-4 h-4 text-indigo-400" />;
    }
  };

  const handleStartRename = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingConvId(conv.id);
    setEditingTitleText(conv.title);
    setOpenConvMenuId(null);
  };

  const handleSaveRename = (convId: string, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (editingTitleText.trim()) {
      onRenameConversation(convId, editingTitleText.trim());
    }
    setEditingConvId(null);
  };

  return (
    <>
      <aside className={`fixed md:relative inset-y-0 left-0 bg-slate-900 border-r border-slate-800 transition-all duration-300 ease-in-out flex flex-col z-20 ${
        isOpen ? 'w-80 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0 overflow-hidden'
      }`}>
        {/* Título e Logo da Sidebar */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Cpu className="text-indigo-400 w-5 h-5 animate-pulse" />
            <span className="font-bold text-base tracking-wider bg-gradient-to-r from-indigo-400 to-indigo-300 bg-clip-text text-transparent">
              BranchChat v3
            </span>
          </div>
          <button 
            type="button"
            className="md:hidden text-slate-400 hover:text-slate-100 p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
            onClick={onClose}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Botão Principal: Nova Conversa */}
        <div className="p-3 border-b border-slate-800/80 shrink-0">
          <button
            type="button"
            onClick={() => {
              // Se há um filtro de pasta ativo, cria diretamente nessa pasta
              const targetFolder = (selectedFolderFilter && selectedFolderFilter !== 'all' && selectedFolderFilter !== 'unfiled')
                ? selectedFolderFilter
                : null;
              onNewConversation(targetFolder);
            }}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/20 transition-all cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Conversa</span>
            {activeFolderObject && (
              <span className="text-[10px] bg-indigo-700/80 px-1.5 py-0.5 rounded truncate max-w-[100px]">
                em {activeFolderObject.name}
              </span>
            )}
          </button>
        </div>

        {/* Abas Superiores da Barra Lateral */}
        <div className="px-3 pt-2.5 pb-1 border-b border-slate-800/80 shrink-0">
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-slate-800 text-indigo-300 shadow-sm font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Histórico & Pastas</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-900 border border-slate-700 text-slate-400 font-mono">
                {conversations.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('presets')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'presets'
                  ? 'bg-slate-800 text-indigo-300 shadow-sm font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Presets & IA</span>
            </button>
          </div>
        </div>

        {/* CONTEÚDO DA ABA 1: HISTÓRICO & PASTAS */}
        {activeTab === 'history' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            
            {/* Campo de Busca Rápida */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar em conversas..."
                className="w-full bg-slate-950 border border-slate-800/80 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/60 transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-2 text-slate-500 hover:text-slate-300 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* SEÇÃO DE PASTAS */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setIsFoldersSectionExpanded(!isFoldersSectionExpanded)}
                  className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 transition-colors cursor-pointer select-none"
                >
                  {isFoldersSectionExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-indigo-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-indigo-400" />
                  )}
                  <span>Pastas</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-400 font-mono">
                    {folders.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFolderToEdit(null);
                    setIsFolderModalOpen(true);
                  }}
                  className="flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold p-1 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                  title="Criar nova pasta"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span className="text-[10px]">Nova Pasta</span>
                </button>
              </div>

              {isFoldersSectionExpanded && (
                <div className="space-y-1 pt-1">
                  {/* Opção: Todas as Conversas */}
                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter(null)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
                      selectedFolderFilter === null
                        ? 'bg-slate-800 text-indigo-300 font-bold border border-slate-700'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">Todas as Conversas</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 px-1.5 py-0.5 rounded bg-slate-950/60">
                      {conversationCountByFolder.all || 0}
                    </span>
                  </button>

                  {/* Lista de Pastas do Usuário */}
                  {folders.map((folder) => {
                    const isSelected = selectedFolderFilter === folder.id;
                    const count = conversationCountByFolder[folder.id] || 0;
                    const colorConfig = getFolderColorConfig(folder.color);

                    return (
                      <div 
                        key={folder.id} 
                        className="group relative flex items-center justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedFolderFilter(isSelected ? null : folder.id)}
                          className={`flex-1 flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer truncate ${
                            isSelected
                              ? `${colorConfig.bg} ${colorConfig.border} ${colorConfig.text} font-bold border`
                              : 'text-slate-300 hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            {isSelected ? (
                              <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${colorConfig.text}`} />
                            ) : (
                              <FolderIcon className={`w-3.5 h-3.5 shrink-0 ${colorConfig.text}`} />
                            )}
                            <span className="truncate">{folder.name}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 rounded bg-slate-950/60 shrink-0">
                            {count}
                          </span>
                        </button>

                        {/* Botões rápidos de gestão da pasta */}
                        <div className="hidden group-hover:flex items-center gap-0.5 pl-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNewConversation(folder.id);
                            }}
                            className="p-1 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            title="Nova conversa nesta pasta"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFolderToEdit(folder);
                              setIsFolderModalOpen(true);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            title="Editar pasta"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteFolder(folder.id);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            title="Excluir pasta (as conversas serão movidas para Sem Pasta)"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Opção: Sem Pasta */}
                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter(selectedFolderFilter === 'unfiled' ? null : 'unfiled')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
                      selectedFolderFilter === 'unfiled'
                        ? 'bg-slate-800 text-slate-200 font-bold border border-slate-700'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FolderX className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">Sem Pasta</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 px-1.5 py-0.5 rounded bg-slate-950/60">
                      {conversationCountByFolder.unfiled || 0}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-slate-800/80"></div>

            {/* SEÇÃO DE CONVERSAS (HISTÓRICO) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-indigo-400" />
                  {selectedFolderFilter === 'unfiled'
                    ? 'Conversas Sem Pasta'
                    : activeFolderObject
                    ? `Na Pasta: ${activeFolderObject.name}`
                    : 'Todas as Conversas'}
                </span>
                {selectedFolderFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter(null)}
                    className="text-[10px] text-indigo-400 hover:text-indigo-300 font-medium underline cursor-pointer"
                  >
                    Limpar filtro
                  </button>
                )}
              </div>

              {filteredConversations.length === 0 ? (
                <div className="text-center py-8 px-4 rounded-xl border border-dashed border-slate-800 text-slate-500 space-y-2">
                  <MessageSquare className="w-6 h-6 mx-auto text-slate-600 opacity-60" />
                  <p className="text-xs">Nenhuma conversa encontrada.</p>
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="text-[11px] text-indigo-400 hover:underline cursor-pointer"
                    >
                      Limpar termo de busca
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredConversations.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    const folder = folders.find(f => f.id === conv.folderId);
                    const folderColor = folder ? getFolderColorConfig(folder.color) : null;
                    const isEditing = editingConvId === conv.id;
                    const isMenuOpen = openConvMenuId === conv.id;

                    return (
                      <div
                        key={conv.id}
                        className={`group relative rounded-xl border transition-all text-left ${
                          isActive
                            ? 'bg-slate-950 border-indigo-500/50 shadow-md shadow-indigo-500/5 text-slate-100'
                            : 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/40 hover:border-slate-700'
                        }`}
                      >
                        {isEditing ? (
                          <form 
                            onSubmit={(e) => handleSaveRename(conv.id, e)} 
                            className="p-2 flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingTitleText}
                              onChange={(e) => setEditingTitleText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') setEditingConvId(null);
                              }}
                              className="flex-1 bg-slate-900 border border-indigo-500/60 rounded-lg px-2 py-1 text-xs text-slate-100 focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="p-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer"
                              title="Salvar nome"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingConvId(null)}
                              className="p-1 text-slate-400 hover:text-slate-200 rounded cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div
                            onClick={() => {
                              onSelectConversation(conv.id);
                              // Em telas pequenas, fecha o drawer
                              if (window.innerWidth < 768) {
                                onClose();
                              }
                            }}
                            className="p-2.5 cursor-pointer block"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <span className={`text-xs font-semibold block truncate ${
                                  isActive ? 'text-indigo-300' : 'text-slate-200'
                                }`}>
                                  {conv.title || 'Conversa sem título'}
                                </span>

                                <div className="flex items-center gap-2 flex-wrap text-[10px] text-slate-500">
                                  <span>{formatConversationDate(conv.updatedAt)}</span>
                                  <span>•</span>
                                  <span>{conv.messages?.length || 0} msgs</span>
                                  
                                  {/* Tag da Pasta */}
                                  {folder && folderColor && (
                                    <span 
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md text-[9px] font-medium border ${folderColor.bg} ${folderColor.text} ${folderColor.border} truncate max-w-[110px]`}
                                      title={`Pasta: ${folder.name}`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${folderColor.dot}`} />
                                      <span className="truncate">{folder.name}</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Botão de Menu de Opções */}
                              <div className="relative shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenConvMenuId(isMenuOpen ? null : conv.id);
                                  }}
                                  className={`p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer ${
                                    isMenuOpen ? 'bg-slate-800 text-slate-100' : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                  title="Opções da conversa"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>

                                {/* Dropdown de Ações */}
                                {isMenuOpen && (
                                  <div 
                                    className="absolute right-0 top-6 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-xl py-1 z-30 space-y-0.5 text-xs text-slate-300 animate-fade-in"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenConvMenuId(null);
                                        setMovingConversation(conv);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-800 hover:text-indigo-300 text-left cursor-pointer"
                                    >
                                      <FolderIcon className="w-3.5 h-3.5 text-indigo-400" />
                                      <span>Mover para Pasta...</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => handleStartRename(conv, e)}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-800 hover:text-slate-100 text-left cursor-pointer"
                                    >
                                      <Edit2 className="w-3.5 h-3.5 text-slate-400" />
                                      <span>Renomear</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenConvMenuId(null);
                                        onDuplicateConversation(conv.id);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-800 hover:text-slate-100 text-left cursor-pointer"
                                    >
                                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                                      <span>Duplicar Conversa</span>
                                    </button>

                                    <div className="border-t border-slate-800 my-1"></div>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenConvMenuId(null);
                                        onDeleteConversation(conv.id);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-500/10 text-rose-400 hover:text-rose-300 text-left cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Excluir</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* CONTEÚDO DA ABA 2: PRESETS & IA */}
        {activeTab === 'presets' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            
            {/* Presets das Personas */}
            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 select-none">
                <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                Presets de Persona
              </label>
              <div className="grid grid-cols-2 gap-2">
                {systemPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onPresetSelect(preset)}
                    className={`flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
                      activePresetId === preset.id
                        ? "bg-slate-950 border-indigo-500/50 text-indigo-300 shadow-md shadow-indigo-500/5"
                        : "bg-slate-950/40 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {renderPresetIcon(preset.iconName)}
                      <span className="text-xs font-bold">{preset.name}</span>
                    </div>
                    <span className="text-[9px] text-slate-500 leading-normal block pt-0.5 line-clamp-2">
                      {preset.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* System Instructions / Prompt base da persona */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                <span>Diretrizes Ativas da Persona</span>
                <span className="text-[9px] text-slate-500 font-mono italic">System Instruction</span>
              </label>
              <textarea
                className="w-full h-28 bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500/55 focus:border-indigo-500/60 resize-none transition-all leading-relaxed font-sans"
                value={systemInstruction}
                onChange={(e) => onSystemInstructionChange(e.target.value)}
                placeholder="Sem persona ativa (comportamento padrão e neutro). Ou digite aqui diretrizes customizadas para a IA..."
              />
            </div>

            <div className="border-t border-slate-800/80"></div>

            {/* Comportamento de Edições e Ramificação (Preserve vs Truncate) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 select-none">
                  <History className="w-3.5 h-3.5 text-indigo-400" />
                  Comportamento do Histórico
                </span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onEditBehaviorChange('preserve')}
                  className={`w-full text-left flex p-3 rounded-xl border transition-all cursor-pointer ${
                    editBehavior === 'preserve' 
                      ? 'bg-slate-950 border-indigo-500/40 text-slate-100 shadow-md shadow-indigo-500/5' 
                      : 'bg-slate-950/20 border-slate-850 hover:bg-slate-950 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="editBehaviorOption"
                    checked={editBehavior === 'preserve'}
                    onChange={() => {}}
                    className="mt-1 mr-3 accent-indigo-500 shrink-0 pointer-events-none"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-xs font-semibold block">Preservar Diálogo</span>
                    <p className="text-[10px] text-slate-500 leading-normal">
                      Permite ramificar inline de maneira organizada. Mantém subsequentes intocadas.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onEditBehaviorChange('truncate')}
                  className={`w-full text-left flex p-3 rounded-xl border transition-all cursor-pointer ${
                    editBehavior === 'truncate' 
                      ? 'bg-slate-950 border-rose-500/40 text-slate-100 shadow-md shadow-rose-500/5' 
                      : 'bg-slate-950/20 border-slate-850 hover:bg-slate-950 hover:border-slate-800 text-slate-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="editBehaviorOption"
                    checked={editBehavior === 'truncate'}
                    onChange={() => {}}
                    className="mt-1 mr-3 accent-rose-500 shrink-0 pointer-events-none"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-xs font-semibold block">Truncar Conversa</span>
                    <p className="text-[10px] text-slate-500 leading-normal">
                      Exclui mensagens posteriores e força o modelo a gerar resposta limpa desse exato ponto.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Velocidade de Digitação / Streaming */}
            <div className="space-y-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 select-none">
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                Velocidade de Exibição (Tokens/s)
              </span>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Máxima (Instantâneo)', value: 0 },
                  { label: 'Turbo (~50 t/s)', value: 5 },
                  { label: 'Normal (~20 t/s)', value: 15 },
                  { label: 'Lento / Didático', value: 30 }
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onTypingSpeedChange(opt.value)}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer text-center ${
                      typingSpeed === opt.value
                        ? 'bg-slate-950 border-indigo-500/50 text-indigo-300 shadow-md shadow-indigo-500/5'
                        : 'bg-slate-950/40 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Card Dica */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 flex gap-3 text-left">
              <Info className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="text-xs font-semibold text-slate-300">Dica Prática</span>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  Ao escolher <strong>Nova Versão</strong>, você ramifica o chat. A IA responderá com base na versão que você selecionar ativamente para o bloco!
                </p>
              </div>
            </div>

            {/* Botão de limpar conversa atual */}
            <div className="pt-2">
              <button
                type="button"
                onClick={onClearChatClick}
                className="flex items-center justify-center gap-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all w-full border border-rose-500/20 active:scale-95 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Limpar Mensagens Desta Conversa
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Modal de Criação / Edição de Pasta */}
      <FolderModal
        isOpen={isFolderModalOpen}
        onClose={() => {
          setIsFolderModalOpen(false);
          setFolderToEdit(null);
        }}
        onSave={(name, color) => {
          if (folderToEdit) {
            onEditFolder(folderToEdit.id, name, color);
          } else {
            onCreateFolder(name, color);
          }
        }}
        initialName={folderToEdit ? folderToEdit.name : ''}
        initialColor={folderToEdit ? folderToEdit.color : 'indigo'}
        title={folderToEdit ? 'Editar Pasta' : 'Nova Pasta'}
      />

      {/* Modal de Mover Conversa para Pasta */}
      {movingConversation && (
        <MoveToFolderModal
          isOpen={!!movingConversation}
          onClose={() => setMovingConversation(null)}
          folders={folders}
          currentFolderId={movingConversation.folderId}
          conversationTitle={movingConversation.title}
          onSelectFolder={(targetFolderId) => {
            onMoveConversationToFolder(movingConversation.id, targetFolderId);
            setMovingConversation(null);
          }}
          onCreateNewFolder={() => {
            setMovingConversation(null);
            setFolderToEdit(null);
            setIsFolderModalOpen(true);
          }}
        />
      )}
    </>
  );
};
