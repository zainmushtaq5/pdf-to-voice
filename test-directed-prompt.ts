import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

async function run() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("No API key defined.");
    return;
  }
  const ai = new GoogleGenAI({ apiKey });
  const textToSay = "یہ کتاب ایک نئی صبح کا پیغام دیتی ہے۔";
  
  try {
    console.log("Testing gemini-3.1-flash-tts-preview with strict narrator prompt instructions...");
    const promptText = `Please read the following text aloud in a completely warm, fluent, and highly realistic human voice with beautiful native accent and proper breathing cadence. Do NOT use any robotic or flat tones, and do NOT output any intro or outro comments. Read ONLY the Urdu text below:

${textToSay}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text: promptText }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Aoede" },
          },
        },
      },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      console.log("Success! Audio length:", base64Audio.length);
    } else {
      console.log("Empty or invalid candidate response.", JSON.stringify(response.candidates?.[0]));
    }
  } catch (error: any) {
    console.error("Failed model execution:", error.message || error);
  }
}

run();
