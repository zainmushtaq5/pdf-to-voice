import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

async function run() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("No API key");
    return;
  }
  const ai = new GoogleGenAI({ apiKey });
  const textToSay = "یہ کتاب ایک نئی صبح کا پیغام دیتی ہے۔";
  
  const models = ["gemini-2.5-flash", "gemini-2.0-flash-001", "gemini-3.5-flash"];
  for (const model of models) {
    try {
      console.log("Testing model:", model);
      const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: `Please read the following Urdu text natively and fluently in Urdu. Do not add any intro. Text: ${textToSay}` }] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Aoede" },
            },
          },
        },
      });
      const data = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (data) {
        console.log(`Success with ${model}! Audio length: ${data.length}`);
        return; // success
      } else {
        console.log(`No audio from ${model}`);
      }
    } catch (err: any) {
      console.error(`Failed ${model}:`, err.message);
    }
  }
}
run();
