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

  // Middleware para JSON com limite maior para acomodar códigos longos
  app.use(express.json({ limit: '10mb' }));

  // API do Gemini - Proxy segura no Servidor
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

      const { messages, systemInstruction } = req.body;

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
      const formattedContents = messages.map((msg: any) => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }]
      }));

      // Lógica resiliente com tentativas, recuo exponencial e failover de modelo
      let responseText = "";
      let lastError: any = null;
      let outOfQuotaModel = "";
      const modelsToTry = ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-flash-latest", "gemini-pro-latest", "gemini-2.0-flash-lite", "gemini-2.0-flash-lite-001"];

      for (const modelName of modelsToTry) {
        const maxAttempts = 3;
        let delayMs = 1500;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            console.log(`Solicitando geração de conteúdo - Modelo: ${modelName} (Tentativa ${attempt}/${maxAttempts})`);
            const response = await ai.models.generateContent({
              model: modelName,
              contents: formattedContents,
              config: {
                systemInstruction: systemInstruction || "Você é um assistente técnico especialista de desenvolvimento.",
                temperature: 0.7,
              }
            });
            
            if (response && response.text) {
              responseText = response.text;
              break; // Concluiu com sucesso!
            }
          } catch (err: any) {
            lastError = err;
            console.warn(`Aviso: Falha na tentativa ${attempt} usando o modelo ${modelName}. Detalhe:`, err?.message || err);
            
            // Verifica se é erro de quota/rate limit (429)
            const isRateLimit = err?.status === 429 || err?.status === 'RESOURCE_EXHAUSTED' || err?.message?.includes('429');
            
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
             return res.json({
               text: `**Cota Diária Esgotada!**\n\nIdentificamos que a sua chave de API atingiu o limite de cota gratuita (por exemplo, 20 requests por dia no modelo atual ou cotas diárias de uso). \n\nPara continuar utilizando o chat hoje, é necessário configurar o "Billing" na sua conta do Google AI Studio ou voltar amanhã.`,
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
        model: lastError?.usedModel || "gemini" 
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
