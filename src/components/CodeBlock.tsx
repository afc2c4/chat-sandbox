import React, { useState } from 'react';
import { Terminal, Copy, Check } from 'lucide-react';
import { highlightCode } from '../utils/codeHighlighter';
import 'highlight.js/styles/atom-one-dark.css';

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

  const { highlightedHtml, detectedLanguage } = highlightCode(code, language);
  const displayLang = (language || detectedLanguage || 'code').trim();
  const lines = code.trim().split('\n');

  return (
    <div className="my-5 rounded-xl border border-slate-800 bg-[#1e1e2e]/95 overflow-hidden shadow-2xl font-mono text-sm max-w-full not-prose">
      {/* Barra superior estilo MacOS/IDE */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#181825] border-b border-slate-800/80 select-none">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500/80 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block"></span>
          </div>
          <span className="text-xs text-slate-300 ml-3 flex items-center gap-1.5 font-sans font-medium uppercase tracking-wider">
            <Terminal className="w-3.5 h-3.5 text-indigo-400" />
            {displayLang}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-indigo-400 bg-slate-900/60 hover:bg-slate-800 border border-slate-750/80 px-2.5 py-1 rounded-md transition-all active:scale-95 font-sans cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400 animate-bounce" />
              <span className="text-emerald-400 font-semibold">Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>

      {/* Editor de Código com Numeração de Linhas e Destaque de Sintaxe */}
      <div className="flex overflow-x-auto max-w-full p-4 leading-relaxed text-slate-200">
        <div className="text-slate-500 text-right pr-4 border-r border-slate-800/80 select-none font-semibold shrink-0 min-w-[3rem] whitespace-nowrap text-xs pt-0.5">
          {lines.map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        
        <pre className="pl-4 flex-1 font-mono text-left whitespace-pre shrink-0 min-w-max text-sm">
          <code 
            className={`hljs language-${displayLang}`}
            dangerouslySetInnerHTML={{ __html: highlightedHtml }} 
          />
        </pre>
      </div>
    </div>
  );
};
