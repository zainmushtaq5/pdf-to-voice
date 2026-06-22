import fetch from "node-fetch";

async function testGrokVoice(apiKey: string) {
  try {
    const model = "x-ai/grok-voice-tts-1.0";
    console.log(`Testing OpenRouter /v1/chat/completions with "${model}"...`);
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        messages: [
          {
            role: "user",
            content:
              "Please read the following text: Hello world, this is a test.",
          },
        ],
      }),
    });

    console.log(`Chat Endpoint Status: ${res.status} ${res.statusText}`);
    const txt = await res.text();
    console.log(`Chat Endpoint Response:`, txt);
  } catch (err: any) {
    console.error("Catch Error:", err.message || err);
  }
}

async function testGrokVoiceDirectSpeech(apiKey: string) {
  try {
    const model = "x-ai/grok-voice-tts-1.0";
    console.log(
      `Testing OpenRouter /v1/audio/speech with "${model}" under standard properties...`,
    );
    const res = await fetch("https://openrouter.ai/api/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        input: "یہ کتاب ایک نئی صبح کا پیغام دیتی ہے۔",
        voice: "onyx", // onyx, alloy, echo, fable, shimmer, nova
      }),
    });

    console.log(`Direct Speech Status: ${res.status} ${res.statusText}`);
    const txt = await res.text().catch(() => "");
    console.log(`Direct Speech Response preview:`, txt.substring(0, 500));
  } catch (err: any) {
    console.error("Direct Speech Catch Error:", err.message || err);
  }
}

const key = process.env.OPENROUTER_API_KEY1;
async function run() {
  await testGrokVoice(key);
  await testGrokVoiceDirectSpeech(key);
}
run();
