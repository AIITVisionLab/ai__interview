import OpenAI from 'openai';

const apiKey = process.env.DEEPSEEK_API_KEY || 'sk-30dfb4eb4b5f49fc9c33552cbd4cfa10';
const baseURL = process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1';

const openai = new OpenAI({
  apiKey: apiKey,
  baseURL: baseURL,
});

export async function POST(req: Request) {
  try {
    const { history, role } = await req.json();
    const safeHistory = Array.isArray(history) ? history : [];
    const userTurns = safeHistory.filter(
      (m) => m?.role === 'user' && typeof m?.content === 'string' && m.content.trim()
    ).length;
    const assistantTurns = safeHistory.filter(
      (m) => m?.role === 'assistant' && typeof m?.content === 'string' && m.content.trim()
    ).length;
    const assistantQuestionTurns = safeHistory.filter(
      (m) =>
        m?.role === 'assistant' &&
        typeof m?.content === 'string' &&
        m.content.trim() &&
        /[?？]/.test(m.content)
    ).length;

    if (userTurns < 2 || assistantQuestionTurns < 2) {
      return new Response(JSON.stringify({
        score: 1,
        tags: ["对话不足", "测评无效"],
        summary: `本次对话轮次不足（学生回答 ${userTurns} 次、导师提问 ${assistantQuestionTurns} 次），无法生成可信的 AI 准入测评结果。请至少完成 2 轮技术问答后再生成报告。`
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const roleNameMap: Record<string, string> = {
      frontend: '前端方向',
      backend: '后端方向',
      fullstack: '全栈方向',
      hrbp: '综合素质'
    };
    const currentRole = roleNameMap[role] || '计算机实验室';

    const systemPrompt = `你是一个高校计算机实验室的资深导师/学长，现在有一位学生申请加入${currentRole}，你刚刚完成了对他的技术初筛对话测评。
请基于以下对话记录，生成一份结构化的测评报告。
你必须直接输出合法 JSON，不要包含任何 Markdown 标记，且只允许输出这三个字段：
- score：整数，1-100
- tags：字符串数组，3-5 个
- summary：约 100 字，给导师的招新建议`;

    // 将历史对话转换为大模型所需的格式
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...safeHistory
    ];

    const completion = await openai.chat.completions.create({
      model: 'deepseek-chat',
      messages: messages,
      temperature: 0.3, // 降低随机性，确保 JSON 格式稳定
      response_format: { type: 'json_object' } // 尝试强制 JSON 输出（如果 DeepSeek 支持）
    });

    const resultText = completion.choices[0]?.message?.content || "{}";
    
    // 尝试解析并返回 JSON
    try {
      const jsonResult = JSON.parse(resultText);
      return new Response(JSON.stringify(jsonResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (parseError) {
      console.error('Failed to parse JSON:', resultText);
      // Fallback
      return new Response(JSON.stringify({
        score: 60,
        tags: ["无法解析", "需人工审核"],
        summary: "AI 报告生成失败，请结合录音自行判断。"
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

  } catch (error) {
    console.error('Report API Error:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
