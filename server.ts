import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

// High limits for handling full book contents
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Initialize Gemini client on the server side
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

// Mock backup if no API Key (always fall back gracefully)
const getAiClient = () => {
  if (!ai) {
    console.warn("GEMINI_API_KEY is not configured in environment variables.");
  }
  return ai;
};

// Resilient helper to dynamically try alternative models if the primary one experiences high demand / rate limits
async function generateContentResilient(
  client: any,
  contents: any,
  config?: any,
  fallbackModels = [
    "gemini-1.5-flash",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
    "gemini-1.5-pro",
    "gemini-2.5-pro",
  ],
) {
  let lastError: any = null;
  for (const model of fallbackModels) {
    let attempt = 0;
    const maxAttempts = 3; // local retry per model
    while (attempt < maxAttempts) {
      try {
        console.log(
          `[Resilient AI] Despatching request to model "${model}" (Attempt ${attempt + 1}/${maxAttempts})...`,
        );
        const response = await client.models.generateContent({
          model,
          contents,
          config,
        });
        if (response && response.text) {
          console.log(
            `[Resilient AI] Successfully generated text using model "${model}"!`,
          );
          return response;
        }
      } catch (err: any) {
        lastError = err;
        console.warn(
          `[Resilient AI Warning] Model "${model}" failed (Attempt ${attempt + 1}/${maxAttempts}): ${err.message || err}`,
        );
        const errMsg = (err.message || "").toLowerCase();

        // If it's a transient high demand, rate limit, copy overloaded, or busy error, wait and retry / fall back
        const isTransient =
          errMsg.includes("demand") ||
          errMsg.includes("limit") ||
          errMsg.includes("429") ||
          errMsg.includes("busy") ||
          errMsg.includes("exhausted") ||
          errMsg.includes("overloaded") ||
          errMsg.includes("503") ||
          errMsg.includes("temporary") ||
          errMsg.includes("quota") ||
          errMsg.includes("unavailable");
        if (isTransient) {
          // Robust exponential backoff starting at 2.5 seconds, then 5 seconds, then 10 seconds, capped at 12s
          const backoff = Math.min(
            2500 * Math.pow(2, attempt) + Math.floor(Math.random() * 800),
            12000,
          );
          console.warn(
            `[Resilient AI] Transient workload/quota issue detected on "${model}". Cooling off for ${backoff}ms before retrying or switching...`,
          );
          await new Promise((resolve) => setTimeout(resolve, backoff));
          attempt++;
        } else {
          // If it's an invalid model, authentication issue or structural API issue, break and try next fallback model immediately
          break;
        }
      }
    }
  }
  throw (
    lastError ||
    new Error(
      "All fallback models in the resiliency pool failed to complete the request.",
    )
  );
}

// API Route: AI summary of book sections or chapters
app.post("/api/summary", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: "Missing text to summarize." });
    }

    const client = getAiClient();
    if (!client) {
      return res.json({
        summary:
          "Notice: Gemini API key is missing. Add GEMINI_API_KEY to your environment variables to enable professional AI summaries of your chapters! Here is a local placeholder summary of the current section.",
      });
    }

    const response = await generateContentResilient(
      client,
      `You are an expert reading assistant. Summarize the following chapter or section of a book clearly and concisely. Highlight key themes, active characters, and primary action points so the reader gets a solid overview in 3-4 bullet points:\n\n${text.substring(0, 50000)}`,
      undefined,
      [
        "gemini-1.5-flash",
        "gemini-3.5-flash",
        "gemini-2.5-flash",
        "gemini-1.5-pro",
        "gemini-2.5-pro",
      ],
    );

    res.json({ summary: response.text });
  } catch (error: any) {
    console.error("Gemini summary error:", error);
    res
      .status(500)
      .json({ error: error.message || "Failed to generate summary." });
  }
});

// API Route: AI Explain highlighted text
app.post("/api/explain", async (req, res) => {
  try {
    const { text, context } = req.body;
    if (!text) {
      return res.status(400).json({ error: "No text highlighted to explain." });
    }

    const client = getAiClient();
    if (!client) {
      return res.json({
        explanation: `Notice: Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets to unlock on-demand dictionary definitions, contextual explanations, and terminology guidance.\n\nYou highlighted: "${text}"`,
      });
    }

    const response = await generateContentResilient(
      client,
      `You are a helpful e-reader book companion. The user has highlighted a specific word or sentence from the book. Explain this term, concept, or phrase in the context of the book section. Break down definitions, historical context, or complex metaphors simply.
          
Book Section Context:
"${context ? context.substring(0, 3000) : "Context not provided."}"

Highlighted Text to Explain:
"${text}"`,
      undefined,
      [
        "gemini-1.5-flash",
        "gemini-3.5-flash",
        "gemini-2.5-flash",
        "gemini-1.5-pro",
        "gemini-2.5-pro",
      ],
    );

    res.json({ explanation: response.text });
  } catch (error: any) {
    console.error("Gemini explain error:", error);
    res
      .status(500)
      .json({ error: error.message || "Failed to generate explanation." });
  }
});

// API Route: AI Chat about currently opened section
app.post("/api/chat", async (req, res) => {
  try {
    const { messages, bookContext } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid context or messages." });
    }

    const client = getAiClient();
    if (!client) {
      return res.json({
        response:
          "I'm your book companion! I would love to talk about this book with you, but the GEMINI_API_KEY environment variable is currently missing. Please set it in Settings > Secrets to enable real-time interactive discussions.",
      });
    }

    const systemInstruction = `You are a friendly and intelligent reading tutor and book companion. You help the user understand the book they are currently reading. Answer questions about characters, plot, literary devices, themes, or historical details based on the provided section.

The book segment currently being read:
"${bookContext ? bookContext.substring(0, 15000) : "Not available."}"

Maintain a conversational, enthusiastic, and insightful tone. Keep answers concise, and address the user's questions clearly.`;

    // Package previous messages into chat structure
    let response;
    const userMessage = messages[messages.length - 1]?.text || "";
    try {
      const chat = client.chats.create({
        model: "gemini-3.5-flash",
        config: {
          systemInstruction,
        },
      });
      response = await chat.sendMessage({ message: userMessage });
    } catch (chatErr) {
      console.warn(
        "[Chat Model Switching] Primary gemini-3.5-flash failed, switching to premium resilient gemini-1.5-flash:",
        chatErr,
      );
      const chat = client.chats.create({
        model: "gemini-1.5-flash",
        config: {
          systemInstruction,
        },
      });
      response = await chat.sendMessage({ message: userMessage });
    }

    res.json({ response: response.text });
  } catch (error: any) {
    console.error("Gemini chat error:", error);
    res
      .status(500)
      .json({ error: error.message || "Failed to fulfill conversation." });
  }
});

// API Route: AI intelligent chapter outline divider
app.post("/api/outline", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: "No book content provided." });
    }

    const client = getAiClient();
    if (!client) {
      // Fallback outline dividers if no API key
      return res.json({
        chapters: [
          { title: "Introduction", charIndex: 0 },
          { title: "Part 1", charIndex: Math.floor(text.length * 0.3) },
          { title: "Part 2", charIndex: Math.floor(text.length * 0.6) },
        ],
      });
    }

    // Subsample text to avoid excessive tokens
    const sample = text.substring(0, 25000);
    const response = await generateContentResilient(
      client,
      `You are an expert e-book compiler. Examine this book/document sample (start of the book) and suggest 3 to 6 logical chapter or part divisions based on content transitions, headers, or narrative shifts. For each division, provide a suitable title and estimate the character index (relative to a sample of total length ${text.length}).
      
Return your assessment in a strict JSON format with an array of chapters containing 'title' (a string name) and 'charIndex' (an integer estimating where this part starts in text of length ${text.length}). Ensure the first chapter starts at 0.

Sample text:
${sample}`,
      {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            chapters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: "Descriptive name of the chapter or section.",
                  },
                  charIndex: {
                    type: Type.INTEGER,
                    description:
                      "The estimated character starting point for this chapter (e.g. 0, 4500, etc.)",
                  },
                },
                required: ["title", "charIndex"],
              },
            },
          },
          required: ["chapters"],
        },
      },
      [
        "gemini-1.5-flash",
        "gemini-3.5-flash",
        "gemini-2.5-flash",
        "gemini-1.5-pro",
        "gemini-2.5-pro",
      ],
    );

    const parsed = JSON.parse(response.text.trim());
    res.json(parsed);
  } catch (error: any) {
    console.error("Outline generator error:", error);
    // Safe manual split backup
    const length = req.body.text.length;
    res.json({
      chapters: [
        { title: "Start Section", charIndex: 0 },
        { title: "Middle Section", charIndex: Math.floor(length * 0.5) },
      ],
    });
  }
});

// Helper to pack raw PCM with a standard 44-byte WAV header for native browser support
function addWavHeader(pcmBuffer: Buffer, sampleRate: number = 24000): Buffer {
  const header = Buffer.alloc(44);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataLen = pcmBuffer.length;
  const fileLen = 36 + dataLen;

  // RIFF identifier
  header.write("RIFF", 0);
  // file length
  header.writeUInt32LE(fileLen, 4);
  // WAVE identifier
  header.write("WAVE", 8);
  // fmt chunk identifier
  header.write("fmt ", 12);
  // chunk size (16 for PCM)
  header.writeUInt32LE(16, 16);
  // audio format (1 represents linear PCM)
  header.writeUInt16LE(1, 20);
  // number of channels (1 for mono)
  header.writeUInt16LE(numChannels, 22);
  // sample rate
  header.writeUInt32LE(sampleRate, 24);
  // byte rate
  header.writeUInt32LE(byteRate, 28);
  // block align
  header.writeUInt16LE(blockAlign, 32);
  // bits per sample
  header.writeUInt16LE(bitsPerSample, 34);
  // data chunk identifier
  header.write("data", 36);
  // chunk size
  header.writeUInt32LE(dataLen, 40);

  return Buffer.concat([header, pcmBuffer]);
}

// Resilient helper to dynamically generate premium TTS narration with multiple models and robust retries
async function generateTTSResilient(
  client: any,
  text: string,
  language: string,
  voiceName: string,
  models = [
    "gemini-3.1-flash-tts-preview",
    "gemini-3.1-flash-tts",
    "gemini-2.5-flash",
  ],
): Promise<string> {
  let lastError: any = null;
  const cleanText = text.trim();

  // High-fidelity voice directive wrapper
  const promptText = `Please read the following text aloud with an incredibly warm, fluent, comfortable, and highly realistic human voice. Use the perfect slow, paced, expressive, and natural conversational pauses, proper native accentuation, and rich emotional cadence of a skilled audiobook narrator or standard Google/Gemini Voice Assistant. Avoid any artificial, flat, monotone, Monotonous or robotic sounds. Do not add any introductory explanations or greetings. Speak ONLY the story words in the text below:

${cleanText}`;

  for (const model of models) {
    let attempt = 0;
    const maxAttempts = 2;
    while (attempt < maxAttempts) {
      try {
        console.log(
          `[TTS Resilient] Generating fluent premium narration on model "${model}" with voice "${voiceName}" (Attempt ${attempt + 1}/${maxAttempts})...`,
        );
        const response = await client.models.generateContent({
          model,
          contents: [{ parts: [{ text: promptText }] }],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          console.log(
            `[TTS Resilient] Premium human narration generated successfully using model "${model}"!`,
          );
          return base64Audio;
        }
        throw new Error("No audio inline data returned in response model.");
      } catch (err: any) {
        lastError = err;
        console.warn(
          `[TTS Resilient Warning] Model "${model}" failed (Attempt ${attempt + 1}/${maxAttempts}): ${err.message || err}`,
        );
        const errMsg = (err.message || "").toLowerCase();

        const isTransient =
          errMsg.includes("demand") ||
          errMsg.includes("limit") ||
          errMsg.includes("429") ||
          errMsg.includes("busy") ||
          errMsg.includes("exhausted") ||
          errMsg.includes("overloaded") ||
          errMsg.includes("503") ||
          errMsg.includes("temporary") ||
          errMsg.includes("quota") ||
          errMsg.includes("unavailable");
        if (isTransient) {
          const backoff = Math.min(
            2000 * Math.pow(2, attempt) + Math.floor(Math.random() * 500),
            6000,
          );
          console.warn(
            `[TTS Resilient] Transient workload/quota issue on "${model}". Cooling off for ${backoff}ms before retrying or switching...`,
          );
          await new Promise((resolve) => setTimeout(resolve, backoff));
          attempt++;
        } else {
          // If structural error, try next model immediately
          break;
        }
      }
    }
  }
  throw (
    lastError ||
    new Error("All human-narrator models in the fallback pool failed.")
  );
}

// API Route: High-Quality Narrator Proxy (Neural voice)
app.post("/api/tts", async (req, res) => {
  try {
    const { text, lang, voice } = req.body;
    if (!text) {
      return res.status(400).json({ error: "Missing text parameter" });
    }

    const language = lang || "ur";
    const client = getAiClient();

    // 1. Try High-Fidelity Gemini TTS Neural Voice (Fluent, Natural & Human) if client is active
    if (client) {
      try {
        console.log(
          `[TTS Engine] Generating premium fluent narration with Gemini for text length: ${text.length} (Voice: ${voice})`,
        );

        // Receive custom premium voice or fallback to default
        const voiceName = voice || (language === "ur" ? "Aoede" : "Charon");

        const base64Audio = await generateTTSResilient(
          client,
          text,
          language,
          voiceName,
        );

        if (base64Audio) {
          const pcmBuffer = Buffer.from(base64Audio, "base64");
          // Pack PCM data inside a playable WAV container
          const wavBuffer = addWavHeader(pcmBuffer, 24000);
          res.setHeader("Content-Type", "audio/wav");
          return res.send(wavBuffer);
        }
      } catch (geminiError: any) {
        console.error(
          "[TTS Engine Error] Gemini complex TTS pool failed:",
          geminiError.message || geminiError,
        );
        // Fall through to basic Google Translate TTS fallback
      }
    }

    console.warn(
      `[TTS Engine] Premium Neural Voice (Gemini) exhausted or failed. Signaling frontend to use Native OS Voices.`,
    );
    return res.status(503).json({
      error: "Premium Engine exhausted. Falling back to native system voice.",
    });
  } catch (error: any) {
    console.error("TTS generation proxy error:", error);
    res.status(500).json({ error: error.message || "TTS synthesis failed." });
  }
});

// API Route: OCR transcription for Scanned Pages / Book Images (Multimodal)
app.post("/api/ocr", async (req, res) => {
  try {
    const { imageData, mimeType } = req.body;
    if (!imageData) {
      return res.status(400).json({ error: "Missing image data." });
    }

    // 1. Try OpenRouter GPT-4o Mini with user's requested key first
    const openrouterKey = process.env.OPENROUTER_API_KEY;

    if (!openrouterKey) {
      throw new Error("OPENROUTER_API_KEY is not set");
    }
    if (openrouterKey) {
      try {
        console.log(
          "[OpenRouter OCR] Despatching transcription request to openai/gpt-4o-mini...",
        );
        const response = await fetch(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openrouterKey}`,
              "HTTP-Referer": "https://ai.studio/build",
              "X-Title": "AI Voice Book Reader",
            },
            body: JSON.stringify({
              model: "openai/gpt-4o-mini",
              messages: [
                {
                  role: "user",
                  content: [
                    {
                      type: "text",
                      text: "You are an expert Urdu editor and professional calligraphy/hand-written Nastaliq and digital book transcriber. Transcribe the elegant Urdu text visible in this image word-for-word exactly as it is written. Preserve the native Urdu characters, clean paragraph layouts, and narration punctuation. Do NOT translate the text to English; only transcribe and output the Urdu text clearly. Do not output any notes, formatting brackets, explanations, markdown code fence tags, or commentary. Output ONLY the raw Urdu text.",
                    },
                    {
                      type: "image_url",
                      image_url: {
                        url: `data:${mimeType || "image/jpeg"};base64,${imageData}`,
                      },
                    },
                  ],
                },
              ],
            }),
          },
        );

        if (response.ok) {
          const data = await response.json();
          const transcribedTxt = data.choices?.[0]?.message?.content?.trim();
          if (transcribedTxt) {
            console.log(
              "[OpenRouter OCR] Successfully transcribed Urdu text with openai/gpt-4o-mini!",
            );
            return res.json({ text: transcribedTxt });
          } else {
            console.warn(
              "[OpenRouter OCR Warning] Model returned empty content. Falling back to Gemini...",
            );
          }
        } else {
          const bodyTxt = await response.text().catch(() => "");
          console.warn(
            `[OpenRouter OCR Warning] API reported status ${response.status}: ${bodyTxt}. Falling back to Gemini...`,
          );
        }
      } catch (openRouterErr: any) {
        console.error(
          "[OpenRouter OCR Error] Attempt to use OpenRouter failed:",
          openRouterErr.message || openRouterErr,
        );
        // Fall through to Gemini OCR
      }
    }

    // 2. Fallback to Gemini Resilient OCR pool
    console.log(
      "[OCR Fallback] Falling back to standard resilient Gemini OCR pool...",
    );
    const client = getAiClient();
    if (!client) {
      return res.json({
        text: "Notice: Gemini API key is missing. Deploy GEMINI_API_KEY in Secrets to empower Urdu OCR scanner transcription.",
      });
    }

    const imagePart = {
      inlineData: {
        mimeType: mimeType || "image/jpeg",
        data: imageData,
      },
    };

    const response = await generateContentResilient(
      client,
      {
        parts: [
          imagePart,
          {
            text: "You are an expert Urdu translator and Nastaliq handwriting transcriber. Transcribe the elegant Urdu text visible in this image word-for-word exactly as it is written. Preserve the native Urdu characters, clean paragraph structure, and narration sentences. Do not translate the text to English; only transcribe and output the Urdu text clearly. Do not output any notes, introductory words, or commentary, just output the pure Urdu text transcription.",
          },
        ],
      },
      undefined,
      [
        "gemini-1.5-flash",
        "gemini-2.5-flash",
        "gemini-3.5-flash",
        "gemini-1.5-pro",
        "gemini-2.5-pro",
      ],
    );

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("OCR transcription error:", error);
    res
      .status(500)
      .json({ error: error.message || "Failed to transcribe page image." });
  }
});

// Setup Vite Dev server or static files depending on mode
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `[AI Voice Book Reader Server] Running on http://localhost:${PORT}`,
    );
  });
}

startServer();
