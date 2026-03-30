export async function POST(req: Request) {
  try {
    const { text, voice } = await req.json();

    const apiKey = process.env.ALIYUN_DASHSCOPE_API_KEY || 'sk-e6e250ed25d74c8e9c2129296166aac4';
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'Missing DashScope API Key' }), { status: 500 });
    }

    // Map the selected voice from frontend to Aliyun Sambert voices
    const voiceMap: Record<string, string> = {
      'native': 'sambert-zhichu-v1', // 默认男声
      'paimon': 'sambert-zhiwei-v1', // 模拟女生
      'furina': 'sambert-zhijia-v1',
      'yae': 'sambert-zhitian-v1',
      'kokomi': 'sambert-zhiniao-v1',
    };
    
    const selectedModel = voiceMap[voice] || 'sambert-zhichu-v1';

    // Call Aliyun DashScope Sambert TTS API
    // Reference: https://help.aliyun.com/zh/dashscope/developer-reference/sambert-tts-api
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/audio/text-to-speech/text-to-wav', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-DashScope-WorkSpace': 'default'
      },
      body: JSON.stringify({
        model: selectedModel,
        input: {
          text: text
        },
        parameters: {
          format: 'wav',
          sample_rate: 16000
        }
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("TTS API Error:", err);
      return new Response(JSON.stringify({ error: err }), { status: response.status });
    }

    const audioBuffer = await response.arrayBuffer();
    
    return new Response(audioBuffer, {
      status: 200,
      headers: { 
        'Content-Type': 'audio/wav',
        'Cache-Control': 'no-cache'
      },
    });
  } catch (error) {
    console.error('TTS API Error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}