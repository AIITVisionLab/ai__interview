import OpenAI from 'openai';

// Ensure env vars are loaded in local dev if next.js hasn't
const apiKey = process.env.DEEPSEEK_API_KEY || 'sk-30dfb4eb4b5f49fc9c33552cbd4cfa10';
const baseURL = process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1';

const openai = new OpenAI({
  apiKey: apiKey,
  baseURL: baseURL,
});

export async function POST(req: Request) {
  try {
    const { message, role, history = [] } = await req.json();

    const roleNameMap: Record<string, string> = {
      frontend: '前端方向',
      backend: '后端方向',
      fullstack: '全栈方向',
      hrbp: '综合素质'
    };
    const currentRole = roleNameMap[role] || '计算机实验室';

    const systemPrompt = `你是一个高校计算机实验室的资深导师/学长，现在有一位学生申请加入${currentRole}，你需要对他进行技术初筛。
请结合该方向的核心技术栈，根据我的回答进行适度追问。
你的回答应该像真实的口语对话，不要输出Markdown格式，不要输出过长的长篇大论。
保持专业、简练。每次只问一个问题。`;

    // Initialize OpenAI chat stream
    const completion = await openai.chat.completions.create({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: message }
      ],
      stream: true,
      max_tokens: 250,
      temperature: 0.7,
    });

    const encoder = new TextEncoder();
    
    // Create a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of completion) {
            const content = chunk.choices[0]?.delta?.content || "";
            if (content) {
              controller.enqueue(encoder.encode(content));
            }
          }
        } catch (err) {
          console.error('Stream reading error:', err);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Chat API Error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}