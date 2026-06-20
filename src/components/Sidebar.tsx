import React from 'react';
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
  BookOpen 
} from 'lucide-react';
import { EditBehavior, Preset } from '../types';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  systemInstruction: string;
  onSystemInstructionChange: (val: string) => void;
  activePresetId: string;
  onPresetSelect: (preset: Preset) => void;
  editBehavior: EditBehavior;
  onEditBehaviorChange: (behavior: EditBehavior) => void;
  onClearChatClick: () => void;
}

export const systemPresets: Preset[] = [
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
  onClearChatClick,
}) => {
  const renderPresetIcon = (iconName: string) => {
    switch (iconName) {
      case 'Code':
        return <Code className="w-4 h-4 text-indigo-400" />;
      case 'Bug':
        return <Bug className="w-4 h-4 text-rose-450 text-rose-400" />;
      case 'ShieldCheck':
        return <ShieldCheck className="w-4 h-4 text-cyan-405 text-cyan-400" />;
      case 'BookOpen':
        return <BookOpen className="w-4 h-4 text-amber-450 text-amber-400" />;
      default:
        return <Code className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <aside className={`fixed md:relative inset-y-0 left-0 bg-slate-900 border-r border-slate-800 transition-all duration-300 ease-in-out flex flex-col z-20 ${
      isOpen ? 'w-80 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0 overflow-hidden'
    }`}>
      {/* Título Sidebar */}
      <div className="p-5 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <Cpu className="text-indigo-400 w-6 h-6 animate-pulse" />
          <span className="font-bold text-lg tracking-wider bg-gradient-to-r from-indigo-400 to-indigo-300 bg-clip-text text-transparent">
            BranchChat v3
          </span>
        </div>
        <button 
          type="button"
          className="md:hidden text-slate-400 hover:text-slate-100 p-1.5 hover:bg-slate-800 rounded-lg transition-all"
          onClick={onClose}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Conteúdo rolável */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        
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
                className={`flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-all hover:scale-[1.02] active:scale-[0.98] ${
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
            placeholder="Insira as diretrizes para guiar o comportamento base da IA..."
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
              className={`w-full text-left flex p-3 rounded-xl border transition-all ${
                editBehavior === 'preserve' 
                  ? 'bg-slate-950 border-indigo-500/40 text-slate-100 shadow-md shadow-indigo-500/5' 
                  : 'bg-slate-950/20 border-slate-850 hover:bg-slate-950 hover:border-slate-800 text-slate-400'
              }`}
            >
              <input
                type="radio"
                name="editBehaviorOption"
                checked={editBehavior === 'preserve'}
                onChange={() => {}} // Lidar pelo botão pai para facilidade de toque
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
              className={`w-full text-left flex p-3 rounded-xl border transition-all ${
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

      </div>

      {/* Botão inferior de exclusão */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/40 shrink-0">
        <button
          type="button"
          onClick={onClearChatClick}
          className="flex items-center justify-center gap-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all w-full border border-rose-500/20 active:scale-95 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          Limpar Conversa Completa
        </button>
      </div>
    </aside>
  );
};
