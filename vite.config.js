import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function formatConversation(messages) {
  return messages
    .map((m) => `${m.role === "assistant" ? "Assistant" : "Patient"}: ${m.content}`)
    .join("\n");
}

function extractResponseText(data) {
  if (typeof data.output_text === "string") return data.output_text.trim();

  return (
    data.output
      ?.flatMap((item) => item.content || [])
      .map((content) => content.text || "")
      .join("")
      .trim() || ""
  );
}

function getEnvValue(env, key) {
  return env[key] || env[`\uFEFF${key}`];
}

async function callOpenAI({ apiKey, system, messages }) {
  const openAIRes = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      instructions: system || "",
      input: formatConversation(messages),
      max_output_tokens: 220,
      temperature: 0.4,
    }),
  });

  const data = await openAIRes.json();
  if (!openAIRes.ok) {
    throw new Error(data.error?.message || "OpenAI request failed");
  }

  return extractResponseText(data);
}

async function callGemini({ apiKey, system, messages, model }) {
  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: system || "" }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: formatConversation(messages) }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 220,
          temperature: 0.4,
        },
      }),
    }
  );

  const data = await geminiRes.json();
  if (!geminiRes.ok) {
    throw new Error(data.error?.message || "Gemini request failed");
  }

  return (
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim() || ""
  );
}

function assistantApiPlugin(config) {
  return {
    name: "assistant-api",
    configureServer(server) {
      server.middlewares.use("/api/assistant", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        try {
          if (!config.openaiApiKey && !config.geminiApiKey) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: "Missing OPENAI_API_KEY or GOOGLE_API_KEY" }));
            return;
          }

          let rawBody = "";
          for await (const chunk of req) rawBody += chunk;
          const body = JSON.parse(rawBody || "{}");
          const messages = Array.isArray(body.messages) ? body.messages : [];
          const providerArgs = { system: body.system, messages };
          const reply = config.openaiApiKey
            ? await callOpenAI({ ...providerArgs, apiKey: config.openaiApiKey })
            : await callGemini({ ...providerArgs, apiKey: config.geminiApiKey, model: config.geminiModel });

          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ reply }));
        } catch (error) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: error.message || "Assistant error" }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const config = {
    openaiApiKey: getEnvValue(env, "OPENAI_API_KEY"),
    geminiApiKey: getEnvValue(env, "GOOGLE_API_KEY") || getEnvValue(env, "GEMINI_API_KEY"),
    geminiModel: getEnvValue(env, "GEMINI_MODEL") || "gemini-2.0-flash",
  };

  return {
    plugins: [react(), assistantApiPlugin(config)],
    esbuild: {
      loader: "jsx",
      include: /.*\.jsx?$/,
      exclude: [],
    },
    optimizeDeps: {
      esbuildOptions: {
        loader: {
          ".js": "jsx",
        },
      },
    },
  };
});
