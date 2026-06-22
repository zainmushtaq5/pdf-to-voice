import fetch from "node-fetch";

async function testSpeechEndpoint(model: string, apiKey: string) {
  try {
    console.log(`Testing OpenRouter /v1/audio/speech with model "${model}"...`);
    const res = await fetch("https://openrouter.ai/api/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        input: "Hello world, this is a test of OpenRouter Speech API.",
        voice: "alloy",
      }),
    });

    console.log(`Speech Endpoint Status: ${res.status} ${res.statusText}`);
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      console.log(
        `Speech Endpoint Success! Received buffer size: ${buffer.byteLength}`,
      );
      return true;
    } else {
      const txt = await res.text();
      console.log(`Speech Endpoint Error details:`, txt);
    }
  } catch (err: any) {
    console.error("Speech Endpoint Catch Error:", err.message || err);
  }
  return false;
}

async function testChatEndpoint(model: string, apiKey: string) {
  try {
    console.log(
      `Testing OpenRouter /v1/chat/completions for audio output with model "${model}"...`,
    );
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        modalities: ["text", "audio"],
        audio: {
          voice: "alloy",
          format: "wav",
        },
        messages: [
          {
            role: "user",
            content:
              "Please read the following text: Hello world, this is a test of Grok Voice.",
          },
        ],
      }),
    });

    console.log(`Chat Endpoint Status: ${res.status} ${res.statusText}`);
    if (res.ok) {
      const json = (await res.json()) as any;
      console.log(
        `Chat Endpoint Success! Candidates:`,
        JSON.stringify(json, null, 2),
      );
      return true;
    } else {
      const txt = await res.text();
      console.log(`Chat Endpoint Error details:`, txt);
    }
  } catch (err: any) {
    console.error("Chat Endpoint Catch Error:", err.message || err);
  }
  return false;
}

async function run() {
  const apiKey = process.env.OPENROUTER_API_KEY1;

  // Let's test potential model names for Grok Voice TTS 1.0 or OpenAI TTS fallback
  const models = [
    "xai/grok-voice-tts-1.0",
    "x-ai/grok-voice-tts-1.0",
    "xai/grok-voice-tts-1",
    "openai/tts-1",
    "openai/tts-1-hd",
  ];

  for (const m of models) {
    const ok = await testSpeechEndpoint(m, apiKey);
    if (ok) {
      console.log(`SPEECH SUBSCRIBED WITH MODEL: ${m}`);
      return;
    }
  }

  // Test chat models for audio modalities
  const chatAudioModels = [
    "openai/gpt-4o-audio-preview",
    "openai/gpt-audio-mini",
  ];
  for (const m of chatAudioModels) {
    const ok = await testChatEndpoint(m, apiKey);
    if (ok) {
      console.log(`CHAT AUDIO SUBSCRIBED WITH MODEL: ${m}`);
      return;
    }
  }
}

run();
