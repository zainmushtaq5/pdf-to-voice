import fetch from "node-fetch";

async function run() {
  const models = [
    "google/gemini-2.5-flash",
    "google/gemini-3.5-flash",
    "x-ai/grok-4.3",
    "x-ai/grok-4.20",
  ];
  for (const m of models) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY1}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: m,
        modalities: ["text", "audio"],
        audio: { voice: "alloy", format: "wav" },
        messages: [{ role: "user", content: "Read this: Hello." }],
      }),
    });
    console.log(`Model: ${m}`);
    console.log(res.status, await res.text());
  }
}
run();
