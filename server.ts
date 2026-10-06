import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

// Carrega variáveis do arquivo .env
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Rastreamento de requisições diárias para exibição estatística de cota e uso
  const dailyRequestTracker: Record<string, number> = {};
  const getTodayDateStr = () => new Date().toISOString().split('T')[0];
  const recordApiRequest = () => {
    const today = getTodayDateStr();
    dailyRequestTracker[today] = (dailyRequestTracker[today] || 0) + 1;
    return dailyRequestTracker[today];
  };
  const getTodayRequestCount = () => {
    const today = getTodayDateStr();
    return dailyRequestTracker[today] || 0;
  };

  // Middleware para JSON com limite expandido para suportar uploads de arquivos e imagens em Base64
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Sanitiza e valida o histórico para conformidade com a API do Gemini (Multimodal: texto + base64 + Files API)
  const sanitizeMessages = (rawMessages: any[]) => {
    if (!Array.isArray(rawMessages)) return [];

    const valid: Array<{ role: 'user' | 'model'; parts: any[] }> = [];

    for (const m of rawMessages) {
      if (!m) continue;
      const role = m.role === 'model' ? 'model' : 'user';
      const parts: any[] = [];

      // Anexos associados à mensagem (imagens em base64, PDFs/docs via Files API ou inline)
      if (Array.isArray(m.attachments)) {
        for (const att of m.attachments) {
          if (att.fileUri) {
            // Suporte a arquivos via Files API
            parts.push({
              fileData: {
                fileUri: att.fileUri,
                mimeType: att.type || 'application/octet-stream'
              }
            });
          } else if (att.base64Data) {
            // Suporte inline para imagens e documentos leves
            parts.push({
              inlineData: {
                data: att.base64Data,
                mimeType: att.type || 'image/png'
              }
            });
          }
        }
      }

      // Conteúdo textual da mensagem
      if (typeof m.content === 'string' && m.content.trim().length > 0) {
        parts.push({ text: m.content.trim() });
      }

      // Se houver qualquer parte válida (seja texto ou anexo), adiciona ao histórico
      if (parts.length > 0) {
        valid.push({ role, parts });
      }
    }

    if (valid.length === 0) {
      return [{ role: 'user', parts: [{ text: 'Olá!' }] }];
    }

    // A primeira mensagem deve sempre ser do usuário
    while (valid.length > 0 && valid[0].role !== 'user') {
      valid.shift();
    }

    if (valid.length === 0) {
      return [{ role: 'user', parts: [{ text: 'Olá!' }] }];
    }

    // Garante alternância estrita (user -> model -> user -> model)
    const alternating: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
    for (const msg of valid) {
      if (alternating.length === 0) {
        alternating.push(msg);
      } else {
        const prev = alternating[alternating.length - 1];
        if (prev.role === msg.role) {
          prev.parts.push(...msg.parts);
        } else {
          alternating.push(msg);
        }
      }
    }

    // A última mensagem deve SEMPRE ser do usuário para que o Gemini gere a resposta
    while (alternating.length > 0 && alternating[alternating.length - 1].role !== 'user') {
      alternating.pop();
    }

    if (alternating.length === 0) {
      return [{ role: 'user', parts: [{ text: 'Olá!' }] }];
    }

    return alternating;
  };

  // Endpoint para Upload de Arquivos na Files API do Gemini (PDFs, planilhas grandes, documentos)
  app.post("/api/files/upload", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        return res.status(400).json({
          error: {
            message: "A chave GEMINI_API_KEY não foi configurada. Por favor, adicione-a no painel 'Secrets' da IDE."
          }
        });
      }

      const { name, mimeType, base64Data } = req.body;
      if (!base64Data || !mimeType) {
        return res.status(400).json({
          error: { message: "Parâmetros 'base64Data' e 'mimeType' são obrigatórios." }
        });
      }

      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Converte Base64 para Blob para upload na Files API do SDK @google/genai
      const buffer = Buffer.from(base64Data, 'base64');
      const blob = new Blob([buffer], { type: mimeType });

      console.log(`[Files API] Fazendo upload do arquivo '${name || 'documento'}' (${mimeType}, ${(buffer.length / 1024).toFixed(1)} KB)...`);

      const uploadResult = await ai.files.upload({
        file: blob,
        mimeType: mimeType,
      } as any);

      console.log(`[Files API] Upload concluído com sucesso. URI: ${uploadResult.uri}`);

      return res.json({
        fileUri: uploadResult.uri,
        mimeType: uploadResult.mimeType || mimeType,
        name: uploadResult.name
      });
    } catch (err: any) {
      console.error("[Files API] Erro ao fazer upload do arquivo:", err);
      return res.status(500).json({
        error: {
          message: err?.message || "Falha ao enviar arquivo para o Google Gemini Files API."
        }
      });
    }
  });

  // API do Gemini - Streaming em Tempo Real com Server-Sent Events (SSE)
  app.post("/api/chat/stream", async (req, res) => {
    // Configura headers do Server-Sent Events (SSE)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.flushHeaders?.();

    let isClientConnected = true;
    req.on('close', () => {
      isClientConnected = false;
    });

    const sendSSE = (data: any) => {
      if (isClientConnected && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      }
    };

    // Envia ping inicial para abrir o fluxo imediatamente
    res.write(': ping\n\n');

    try {
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        sendSSE({
          error: {
            message: "A chave GEMINI_API_KEY não foi configurada. Por favor, adicione-a no painel 'Secrets' da IDE antes de enviar mensagens."
          }
        });
        return res.end();
      }

      const { messages, systemInstruction, requestedModel } = req.body;
      recordApiRequest();

      if (!messages || !Array.isArray(messages)) {
        sendSSE({
          error: {
            message: "Parâmetro 'messages' é obrigatório e deve ser um array."
          }
        });
        return res.end();
      }

      const formattedContents = sanitizeMessages(messages);

      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const defaultFallbackModels = [
        "gemini-2.5-flash",
        "gemini-2.0-flash",
        "gemini-2.5-pro",
        "gemini-2.0-flash-lite",
        "gemini-1.5-flash"
      ];

      const modelsToTry = requestedModel
        ? [requestedModel, ...defaultFallbackModels.filter(m => m !== requestedModel)]
        : defaultFallbackModels;

      let streamedAnyChunk = false;
      let lastError: any = null;
      let outOfQuotaModel = "";
      let successfulModel = "";

      for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
        const modelName = modelsToTry[mIdx];
        if (!isClientConnected) break;
        if (streamedAnyChunk) break;

        sendSSE({
          status: `Conectando ao modelo ${modelName}... (${mIdx + 1}/${modelsToTry.length})`
        });

        const maxAttempts = 2;
        let delayMs = 800;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          if (!isClientConnected) break;

          try {
            console.log(`[Stream] Conectando ao modelo: ${modelName} (Tentativa ${attempt}/${maxAttempts})`);
            
            if (attempt > 1) {
              sendSSE({
                status: `Reconectando ao modelo ${modelName} (tentativa ${attempt}/${maxAttempts})...`
              });
            }

            const streamResponse = await ai.models.generateContentStream({
              model: modelName,
              contents: formattedContents,
              config: {
                ...(systemInstruction?.trim() ? { systemInstruction: systemInstruction.trim() } : {}),
                temperature: 0.7,
              }
            });

            for await (const chunk of streamResponse) {
              if (!isClientConnected) break;
              const textChunk = chunk.text;
              if (textChunk) {
                streamedAnyChunk = true;
                successfulModel = modelName;
                sendSSE({
                  text: textChunk,
                  model: modelName
                });
              }
            }

            if (streamedAnyChunk) {
              // Concluído com sucesso
              break;
            }
          } catch (err: any) {
            lastError = err;

            // Se já tiver começado a enviar pedaços, encerra o stream informando o cliente
            if (streamedAnyChunk) {
              console.warn(`[Stream] Transmissão interrompida no meio pelo modelo ${modelName}:`, err?.message || err);
              sendSSE({
                error: {
                  message: `A transmissão da resposta foi interrompida pelo servidor Gemini (${err?.message || 'Conexão perdida'}). Clique em editar ou reenviar para continuar.`
                }
              });
              return res.end();
            }

            // Tratamento de failover antes de emitir chunks
            const isRateLimit = err?.status === 429 || err?.status === 'RESOURCE_EXHAUSTED' || err?.message?.includes('429');
            const isNotFound = err?.status === 404 || err?.code === 404 || err?.status === 'NOT_FOUND' || err?.message?.includes('NOT_FOUND') || err?.message?.includes('404');
            const isUnavailable = 
              err?.status === 503 || 
              err?.code === 503 || 
              err?.status === 'UNAVAILABLE' || 
              err?.error?.status === 'UNAVAILABLE' || 
              err?.error?.code === 503 || 
              err?.message?.includes('503') || 
              err?.message?.includes('UNAVAILABLE') || 
              err?.message?.includes('high demand') ||
              err?.message?.includes('Service Unavailable') ||
              err?.message?.includes('overloaded') ||
              err?.message?.includes('temporary');

            if (isUnavailable) {
              console.log(`[Stream] O modelo ${modelName} está temporariamente em alta demanda (503). Alternando para o próximo modelo...`);
              sendSSE({
                status: `Modelo ${modelName} temporariamente ocupado (alta demanda). Alternando para alternativa mais rápida...`
              });
              break; // Pula para o próximo modelo imediatamente sem esperar
            }

            if (isNotFound) {
              console.log(`[Stream] O modelo ${modelName} não está disponível (404). Alternando para o próximo modelo...`);
              sendSSE({
                status: `Modelo ${modelName} indisponível na sua região. Testando próximo modelo...`
              });
              break; // Pula para o próximo modelo imediatamente
            }

            if (isRateLimit) {
              console.log(`[Stream] Limite de requisições atingido no modelo ${modelName} (429). Alternando modelo...`);
              sendSSE({
                status: `Limite de requisições por minuto atingido no ${modelName}. Buscando rota alternativa...`
              });
              if (err?.message?.includes('Quota exceeded for metric') && err?.message?.includes('PerDay')) {
                outOfQuotaModel = modelName;
              }
              break;
            }

            console.log(`[Stream] Tentativa ${attempt} falhou no modelo ${modelName}. Detalhe:`, err?.message || err);

            if (attempt < maxAttempts) {
              await new Promise(r => setTimeout(r, delayMs));
              delayMs *= 1.5;
            }
          }
        }
      }

      if (!streamedAnyChunk && !res.writableEnded) {
        if (outOfQuotaModel) {
          const currentReqs = getTodayRequestCount();
          sendSSE({
            text: `**Cota Diária Esgotada!**\n\nIdentificamos que a sua chave de API atingiu o limite de cota gratuita.\n\n📊 **Estatísticas de Uso Diário:**\n- **Requisições realizadas hoje:** ${currentReqs} requests no modelo atual (**${requestedModel || outOfQuotaModel}**).\n- **Limite de referência do plano gratuito:** ~20 a 50 requests/dia (conforme a faixa de uso do Google AI Studio).\n\nPara continuar utilizando o chat hoje sem interrupções:\n1. Aguarde a renovação automática diária da cota.\n2. Configure faturamento ("Billing") na sua conta do Google AI Studio.\n3. Selecione outro modelo com maior disponibilidade no seletor do topo (ex: *Gemini 2.5 Flash* ou *Gemini Flash-Lite*).`,
            model: "system-warning",
            done: true
          });
          return res.end();
        }

        const errorMsg = lastError?.message || "Não foi possível obter resposta dos modelos de IA.";
        sendSSE({
          error: {
            message: `Serviço temporariamente indisponível. Detalhe: ${errorMsg}`
          }
        });
        return res.end();
      }

      // Envia evento de conclusão do stream
      sendSSE({
        done: true,
        model: successfulModel || "gemini"
      });
      res.end();

    } catch (err: any) {
      console.error("[Stream] Erro crítico no endpoint de streaming:", err);
      sendSSE({
        error: {
          message: err?.message || "Ocorreu um erro interno ao processar o fluxo de streaming."
        }
      });
      res.end();
    }
  });

  // API do Gemini - Proxy clássica no Servidor (não-streaming)
  app.post("/api/chat", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        return res.status(400).json({
          error: {
            message: "A chave GEMINI_API_KEY não foi configurada. Por favor, adicione-a no painel 'Secrets' da IDE antes de enviar mensagens."
          }
        });
      }

      const { messages, systemInstruction, requestedModel } = req.body;
      recordApiRequest();

      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({
          error: {
            message: "Parâmetro 'messages' é obrigatório e deve ser um array."
          }
        });
      }

      // Inicializa o SDK modernamente com telemetria
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Mapeia o histórico formatado para o esquema da API
      const formattedContents = sanitizeMessages(messages);

      // Lógica resiliente com tentativas, recuo exponencial e failover de modelo
      let responseText = "";
      let lastError: any = null;
      let outOfQuotaModel = "";
      let successfulModel = "";
      
      const defaultFallbackModels = [
        "gemini-2.5-flash",
        "gemini-2.0-flash",
        "gemini-3.7-flash",
        "gemini-2.5-pro",
        "gemini-2.0-flash-lite",
        "gemini-1.5-flash",
        "gemini-3.1-pro-preview"
      ];

      const modelsToTry = requestedModel
        ? [requestedModel, ...defaultFallbackModels.filter(m => m !== requestedModel)]
        : defaultFallbackModels;

      for (const modelName of modelsToTry) {
        const maxAttempts = 2;
        let delayMs = 1000;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            console.log(`[Chat] Conectando ao modelo: ${modelName} (Tentativa ${attempt}/${maxAttempts})`);
            const response = await ai.models.generateContent({
              model: modelName,
              contents: formattedContents,
              config: {
                ...(systemInstruction?.trim() ? { systemInstruction: systemInstruction.trim() } : {}),
                temperature: 0.7,
              }
            });
            
            if (response && response.text) {
              responseText = response.text;
              successfulModel = modelName;
              break; // Concluiu com sucesso!
            }
          } catch (err: any) {
            lastError = err;
            
            // Verifica se é erro de quota/rate limit (429)
            const isRateLimit = err?.status === 429 || err?.status === 'RESOURCE_EXHAUSTED' || err?.message?.includes('429');
            
            // Verifica se o modelo não existe (404)
            const isNotFound = err?.status === 404 || err?.code === 404 || err?.status === 'NOT_FOUND' || err?.message?.includes('NOT_FOUND') || err?.message?.includes('404');
            
            // Verifica se o modelo está temporariamente indisponível ou em alta demanda (503 / UNAVAILABLE)
            const isUnavailable = 
              err?.status === 503 || 
              err?.code === 503 || 
              err?.status === 'UNAVAILABLE' || 
              err?.error?.status === 'UNAVAILABLE' || 
              err?.error?.code === 503 || 
              err?.message?.includes('503') || 
              err?.message?.includes('UNAVAILABLE') || 
              err?.message?.includes('high demand') ||
              err?.message?.includes('Service Unavailable') ||
              err?.message?.includes('temporary');

            if (isUnavailable) {
              console.log(`[Chat] O modelo ${modelName} está temporariamente em alta demanda (503). Alternando imediatamente para o próximo modelo disponível...`);
              break;
            }

            if (isNotFound) {
              console.log(`[Chat] O modelo ${modelName} não foi encontrado (404). Realizando failover para o próximo.`);
              break;
            }

            if (isRateLimit) {
              if (err?.message?.includes('Quota exceeded for metric') && err?.message?.includes('PerDay')) {
                 outOfQuotaModel = modelName;
              }
              const retryMatch = err?.message?.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i);
              if (retryMatch) {
                 const secondsToWait = parseFloat(retryMatch[1]);
                 if (secondsToWait <= 35) {
                   delayMs = (secondsToWait + 0.5) * 1000;
                 } else {
                   console.log(`O modelo ${modelName} exige longa espera (${secondsToWait}s). Realizando failover para o próximo modelo.`);
                   break;
                 }
              } else {
                 console.log(`Rate limit atingido e sem tempo de retry claro. Realizando failover.`);
                 break; 
              }
            } else if (isUnavailable) {
              console.log(`O modelo ${modelName} reportou indisponibilidade ou alta demanda (503/UNAVAILABLE). Realizando failover imediato para otimizar a experiência.`);
              break; // Rompe as tentativas deste modelo e passa para o próximo modelo imediatamente
            } else if (attempt === maxAttempts) {
              break;
            }

            console.log(`Aguardando ${(delayMs/1000).toFixed(1)}s antes de retentar...`);
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            
            if (!isRateLimit) delayMs *= 2;
          }
        }

        if (responseText) {
          lastError = { usedModel: modelName };
          break;
        }
      }

      if (!responseText) {
        if (outOfQuotaModel) {
             const currentReqs = getTodayRequestCount();
             return res.json({
               text: `**Cota Diária Esgotada!**\n\nIdentificamos que a sua chave de API atingiu o limite de cota gratuita.\n\n📊 **Estatísticas de Uso Diário:**\n- **Requisições realizadas hoje:** ${currentReqs} requests no modelo atual (**${requestedModel || outOfQuotaModel}**).\n- **Limite de referência do plano gratuito:** ~20 a 50 requests/dia (conforme a faixa de uso do Google AI Studio).\n\nPara continuar utilizando o chat hoje sem interrupções:\n1. Aguarde a renovação automática diária da cota.\n2. Configure faturamento ("Billing") na sua conta do Google AI Studio.\n3. Selecione outro modelo com maior disponibilidade no seletor do topo (ex: *Gemini 2.5 Flash* ou *Gemini Flash-Lite*).`,
               model: "system-warning"
             });
        }
        const errorMsg = lastError?.message || "O Gemini não retornou nenhum texto de resposta após retentativas.";
        return res.status(503).json({
          error: {
            message: `Serviço temporariamente congestionado ou indisponível. Erro original: ${errorMsg}`
          }
        });
      }

      // Retorna a resposta ao usuário, informando qual modelo final deu certo
      return res.json({ 
        text: responseText,
        model: successfulModel || "gemini" 
      });

    } catch (err: any) {
      console.error("Erro na API do Gemini:", err);
      return res.status(500).json({
        error: {
          message: err?.message || "Ocorreu um erro interno ao processar a requisição no servidor."
        }
      });
    }
  });

  // Endpoint de Geração de Sumário Executivo para Exportação em PDF
  app.post("/api/chat/summarize", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      const { messages, style = 'formal', conversationTitle } = req.body;
      recordApiRequest();

      if (!messages || !Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({
          error: { message: "Parâmetro 'messages' é obrigatório e deve conter ao menos uma mensagem." }
        });
      }

      // Constrói a transcrição legível das mensagens selecionadas
      const formattedTranscript = messages.map((m: any, idx: number) => {
        const author = m.role === 'user' ? 'Usuário' : 'Assistente IA';
        let content = '';
        if (typeof m.content === 'string') {
          content = m.content;
        } else if (Array.isArray(m.versions)) {
          content = m.versions[m.activeVersionIndex || 0] || '';
        }
        return `[Bloco ${idx + 1} - ${author}]:\n${content}`;
      }).join('\n\n');

      // Se a chave não estiver configurada ou for placeholder, retorna fallback estruturado
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        const fallbackSummary = style === 'formal'
          ? `### 1. Contexto & Escopo Geral\nO presente documento consolida **${messages.length} mensagens selecionadas** da sessão ${conversationTitle ? `*"${conversationTitle}"*` : 'técnica'}.\n\n### 2. Principais Deliberações & Conclusões\n- Análise das consultas formuladas pelo usuário.\n- Respostas fundamentadas com soluções e direcionamentos técnicos.\n\n### 3. Encaminhamentos & Próximos Passos\n- Validação das orientações fornecidas e continuidade das implementações propostas.`
          : `### 🎯 Visão Geral da Sessão\nNesta discussão (${messages.length} mensagens selecionadas), exploramos conceitos centrais e aplicações práticas com auxílio do assistente de IA.\n\n### 📌 Conceitos-Chave Explicados\n- Estrutura passo a passo das dúvidas levantadas.\n- Resoluções detalhadas com foco no aprendizado contínuo.\n\n### 💡 Dicas de Estudo & Aplicação\n- Revise os exemplos de código e explicações presentes ao longo do documento para fixação.`;

        return res.json({
          summary: fallbackSummary,
          style,
          model: "extractive-fallback"
        });
      }

      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      const isFormal = style === 'formal';
      const systemInstruction = isFormal
        ? `Você é um consultor executivo sênior e redator de relatórios técnicos. Sua missão é criar um SUMÁRIO EXECUTIVO profissional, analítico e de alto valor que resuma com rigor e precisão a conversa fornecida.
Estruture o sumário em seções claras em Markdown:
### 1. Contexto & Escopo Geral
(Apresente o objetivo central da interação em 1 ou 2 parágrafos formais).
### 2. Principais Deliberações & Decisões Técnicas
(Liste em bullet points as discussões centrais, decisões tomadas ou orientações detalhadas).
### 3. Resultados Alcançados & Soluções Propostas
(Sintetize as entregas e resoluções apresentadas nas respostas da IA).
### 4. Encaminhamentos & Próximos Passos
(Recomendações e ações futuras sugeridas).
Mantenha tom formal, corporativo, refinado e objetivo em português do Brasil.`
        : `Você é um educador e mentor especialista em pedagogia e didática. Sua missão é criar um RESUMO DIDÁTICO E GUIA DE APRENDIZADO empolgante, claro e bem estruturado a partir da conversa fornecida.
Estruture o resumo em seções acolhedoras e didáticas em Markdown:
### 🎯 Visão Geral do Conteúdo
(Apresente o que foi aprendido e explorado nesta conversa de forma clara e motivadora).
### 📌 Conceitos-Chave Explicados
(Destaque em bullet points os conceitos, ferramentas e termos essenciais aprendidos).
### 💡 Principais Destaques & Resoluções Práticas
(Pontos altos das explicações e resoluções apresentadas).
### 🚀 Dicas de Fixação & Aplicação no Mundo Real
(Recomendações práticas para aplicar e exercitar o conhecimento).
Mantenha tom didático, encorajador, estruturado e visualmente atraente em português do Brasil.`;

      const userPrompt = `Abaixo está a transcrição da conversa${conversationTitle ? ` ("${conversationTitle}")` : ''} com ${messages.length} mensagens selecionadas para o documento em PDF:\n\n${formattedTranscript.slice(0, 35000)}\n\nGere o sumário ${isFormal ? 'executivo corporativo' : 'didático'} pronto para publicação.`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        config: {
          systemInstruction,
          temperature: 0.3,
        }
      });

      const summaryText = response?.text?.trim() || "Sumário executivo gerado com sucesso.";

      return res.json({
        summary: summaryText,
        style,
        model: "gemini-2.5-flash"
      });

    } catch (err: any) {
      console.error("[Summarize] Erro no endpoint /api/chat/summarize:", err);
      return res.status(500).json({
        error: {
          message: err?.message || "Erro ao processar o sumário executivo com a IA."
        }
      });
    }
  });

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date() });
  });

  // Configuração do Vite middleware com base no ambiente
  if (process.env.NODE_ENV !== "production") {
    console.log("Iniciando Vite em modo de desenvolvimento (MiddlewareMode)...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Servindo arquivos estáticos de produção compilados em /dist...");
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
    console.log(`Ambiente de Execução: ${process.env.NODE_ENV || "development"}`);
  });
}

startServer().catch((error) => {
  console.error("Falha fatal ao iniciar o servidor express fullstack:", error);
  process.exit(1);
});
