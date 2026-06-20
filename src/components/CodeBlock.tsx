import React, { useState } from 'react';
import { Terminal, Copy, Check } from 'lucide-react';
import { highlightCode } from '../utils/codeHighlighter';

interface CodeBlockProps {
  code: string;
  language?: string;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const cleanLang = (language || 'javascript').trim();
  const highlightedHtml = highlightCode(code, cleanLang);
  const lines = code.trim().split('\n');

  return (
    <div className="my-6 rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden shadow-2xl font-mono text-sm max-w-full">
      {/* Barra superior estilo MacOS/VSCode */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800 select-none">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500/80 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block"></span>
          </div>
          <span className="text-xs text-slate-400 ml-3 flex items-center gap-1.5 font-sans font-medium uppercase tracking-wider">
            <Terminal className="w-3.5 h-3.5 text-indigo-400" />
            {cleanLang}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-indigo-400 bg-slate-950/50 hover:bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-md transition-all active:scale-95 font-sans"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-indigo-400 animate-bounce" />
              <span className="text-indigo-400 font-semibold">Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>

      {/* Editor de Código com Numeração de Linhas */}
      <div className="flex overflow-x-auto max-w-full p-4 leading-relaxed text-slate-300">
        <div className="text-slate-600 text-right pr-4 border-r border-slate-800/60 select-none font-semibold shrink-0 min-w-[3.5rem] whitespace-nowrap">
          {lines.map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        
        <pre className="pl-4 flex-1 font-mono text-left whitespace-pre shrink-0 min-w-max">
          <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
        </pre>
      </div>
    </div>
  );
};
