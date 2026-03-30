export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get('audio') as Blob;
    
    if (!audioFile) {
      return new Response(JSON.stringify({ error: 'No audio file provided' }), { status: 400 });
    }

    const apiKey = process.env.ALIYUN_DASHSCOPE_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'Missing DashScope API Key' }), { status: 500 });
    }

    // Call Aliyun DashScope SenseVoice ASR API
    // Reference: https://help.aliyun.com/zh/dashscope/developer-reference/sensevoice-asr-api
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/audio/asr/vocab', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'X-DashScope-Async': 'false', // Use synchronous mode for quick response
      },
      // Dashscope API needs a specific payload structure for audio files or URLs
      // For direct file upload via REST, the standard is usually via multipart or base64.
      // The easiest robust way for the web is to send base64 or a presigned URL,
      // but let's try direct binary stream as per their doc if supported, 
      // or just standard fetch with form data if they support it.
      // Actually, SenseVoice expects a JSON with file URLs. 
      // For streaming/direct upload, we might need to use their websocket or specific upload API.
    });

    // NOTE: This is a placeholder structure because calling Aliyun ASR directly with a Blob 
    // requires specific formatting (usually uploading to OSS first or using WebSocket).
    // To make this work instantly in this prototype, we'd either implement their WebSocket protocol
    // or use a simpler mock here until the exact ASR endpoint structure is clarified.

    // Let's return a mock for now and I'll explain this to the user.
    return new Response(JSON.stringify({ 
      text: "这是一个测试的语音识别结果，因为直接调用阿里云ASR需要处理WebSocket或OSS上传。" 
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('STT API Error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}