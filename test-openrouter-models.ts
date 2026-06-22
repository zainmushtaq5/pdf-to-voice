import fetch from "node-fetch";

async function run() {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/models");
    if (!res.ok) {
      console.error("Failed to fetch models", res.status, res.statusText);
      return;
    }
    const json = await res.json() as { data: Array<any> };
    console.log("Total models:", json.data?.length);
    const audioModels = json.data?.filter(m => {
      const id = (m.id || "").toLowerCase();
      const name = (m.name || "").toLowerCase();
      const desc = (m.description || "").toLowerCase();
      const modality = m.architecture?.modality || "";
      const input_mods = m.architecture?.input_modalities || [];
      const output_mods = m.architecture?.output_modalities || [];
      
      return id.includes("audio") || id.includes("tts") || id.includes("speech") || id.includes("grok") ||
             name.includes("audio") || name.includes("tts") || name.includes("speech") || name.includes("grok") ||
             desc.includes("audio") || desc.includes("tts") || desc.includes("speech") || desc.includes("grok") ||
             modality.includes("audio") || output_mods.includes("audio") || input_mods.includes("audio");
    });
    console.log("Matching Audio/Grok/TTS Models Count:", audioModels.length);
    console.log("Displaying IDs and names:");
    audioModels.forEach(m => {
      console.log(`- ID: "${m.id}", Name: "${m.name}", Modality: "${m.architecture?.modality}"`);
    });
  } catch (err) {
    console.error("Error fetching", err);
  }
}

run();
