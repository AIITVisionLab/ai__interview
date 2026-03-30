"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { 
  FlaskConical, 
  MessageSquarePlus, 
  Wand2, 
  BarChart3, 
  Mic, 
  Code, 
  Server, 
  Globe, 
  Users, 
  ChevronLeft,
  Volume2,
  Clock,
  Play,
  Square,
  Code2
} from "lucide-react";
import clsx from "clsx";
import { useMicrophone } from "@/hooks/usemicrophone";
import { useInterviewStore } from "@/store/interviewstore";
import dynamic from 'next/dynamic';

// Dynamically import Live2DAvatar to avoid SSR issues with PIXI
const Live2DAvatar = dynamic(() => import('@/components/live2davatar'), { ssr: false });

export default function App() {
  // 0: Role Selection, 1: Voice & Rhythm, 2: Avatar Selection, 3: Interview
  const [step, setStep] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  type ReportData = { score: number; tags: string[]; summary: string };
  const maxQuestions = 10;
  const candidateThinkSeconds = 10;
  
  const { 
    isRecording, 
    transcript, 
    toggleRecording,
    stopRecording,
    setTranscript,
    isSpeechSupported,
    speechError
  } = useMicrophone();

  const {
    role, setRole,
    thinkTime, setThinkTime,
    voice, setVoice,
    interviewerMessage, setInterviewerMessage, appendInterviewerMessage,
    chatHistory, addChatHistory, clearChatHistory,
    isAIThinking, setIsAIThinking,
    isAvatarSpeaking, setIsAvatarSpeaking
  } = useInterviewStore();

  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [thinkingTimeLeft, setThinkingTimeLeft] = useState<number | null>(null);
  const thinkingTimerRef = useRef<number | null>(null);
  const isAwaitingAnswerRef = useRef(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  const questionCountRef = useRef(0);
  const [questionCount, setQuestionCount] = useState(0);
  const sendUserMessageRef = useRef<(text: string) => Promise<void>>(async () => {});
  const chatHistoryRef = useRef(chatHistory);
  const roleRef = useRef(role);
  const voiceRef = useRef(voice);

  const previousRecordingRef = useRef(isRecording);
  const recordingHint = speechError
    ? `语音识别不可用（${speechError}），请手动输入：`
    : isSpeechSupported
      ? "正在听写中：请直接说话，或手动输入后回车发送："
      : "浏览器不支持语音识别，请手动输入：";

  useEffect(() => {
    chatHistoryRef.current = chatHistory;
  }, [chatHistory]);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  const exitInterviewAndGenerateReport = useCallback(async (historyOverride?: Array<{ role: 'user' | 'assistant'; content: string }>) => {
    stopRecording();
    if (thinkingTimerRef.current !== null) {
      clearInterval(thinkingTimerRef.current);
      thinkingTimerRef.current = null;
    }
    setThinkingTimeLeft(null);
    isAwaitingAnswerRef.current = false;
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setIsGeneratingReport(true);
    setStep(4);

    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: historyOverride ?? chatHistoryRef.current, role: roleRef.current })
      });
      
      if (res.ok) {
        const data = await res.json();
        setReportData(data);
        
        if (window.parent !== window) {
          window.parent.postMessage({
            type: 'INTERVIEW_REPORT',
            data: data
          }, '*');
        }
      }
    } catch (error) {
      console.error('Failed to generate report:', error);
    } finally {
      setIsGeneratingReport(false);
    }
  }, [stopRecording]);

  const isInterviewEndMessage = useCallback((text: string) => {
    const normalized = text.replace(/\s+/g, "");
    return /(?:面试|对话)(?:到此|到这里)?结束|(?:本次|今天)(?:面试|交流)(?:到此|到这里)?结束|结束对话|我们就聊到这里|先到这里|感谢(?:你|您的)(?:回答|分享).*?(?:到此|到这里)?结束|(?:祝你|祝您).*(?:顺利|成功).*?(?:结束|再见)/.test(normalized);
  }, []);

  const clearCandidateTimer = useCallback(() => {
    if (thinkingTimerRef.current !== null) {
      clearInterval(thinkingTimerRef.current);
      thinkingTimerRef.current = null;
    }
    setThinkingTimeLeft(null);
  }, []);

  const playTTS = useCallback(async (text: string, voiceId: string, onEnd?: () => void) => {
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: voiceId })
      });

      if (!response.ok) {
        onEnd?.();
        return;
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.src = audioUrl;
      
      audio.onplay = () => setIsAvatarSpeaking(true);
      audio.onended = () => {
        setIsAvatarSpeaking(false);
        URL.revokeObjectURL(audioUrl);
        onEnd?.();
      };
      audio.onerror = () => {
        setIsAvatarSpeaking(false);
        onEnd?.();
      };
      
      await audio.play();
    } catch {
      setIsAvatarSpeaking(false);
      onEnd?.();
    }
  }, [setIsAvatarSpeaking]);

  const startCandidateTimer = useCallback((onTimeout: () => void) => {
    clearCandidateTimer();
    setThinkingTimeLeft(candidateThinkSeconds);
    thinkingTimerRef.current = window.setInterval(() => {
      setThinkingTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (thinkingTimerRef.current !== null) {
            clearInterval(thinkingTimerRef.current);
            thinkingTimerRef.current = null;
          }
          Promise.resolve().then(() => onTimeout());
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }, [candidateThinkSeconds, clearCandidateTimer]);

  const handleAnswerTimeout = useCallback(() => {
    if (!isAwaitingAnswerRef.current) return;
    isAwaitingAnswerRef.current = false;
    if (questionCountRef.current >= maxQuestions) {
      exitInterviewAndGenerateReport();
      return;
    }
    sendUserMessageRef.current("（我超时未作答，请继续下一个问题。）");
  }, [exitInterviewAndGenerateReport, maxQuestions]);

  const sendUserMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    clearCandidateTimer();
    isAwaitingAnswerRef.current = false;

    if (questionCountRef.current >= maxQuestions) {
      const nextHistory = [...chatHistoryRef.current, { role: 'user' as const, content: trimmed }];
      addChatHistory({ role: 'user', content: trimmed });
      exitInterviewAndGenerateReport(nextHistory);
      return;
    }

    const historyForRequest = chatHistoryRef.current;
    addChatHistory({ role: 'user', content: trimmed });
    setIsAIThinking(true);
    setInterviewerMessage("");

    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
    }
    chatAbortRef.current = new AbortController();

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, role: roleRef.current, history: historyForRequest }),
        signal: chatAbortRef.current.signal
      });

      if (!res.body) throw new Error("No response body");
      
      setIsAIThinking(false);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let fullResponse = "";

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          appendInterviewerMessage(chunk);
          fullResponse += chunk;
        }
      }

      if (!fullResponse) return;

      addChatHistory({ role: 'assistant', content: fullResponse });

      const nextQuestionCount = questionCountRef.current + 1;
      questionCountRef.current = nextQuestionCount;
      setQuestionCount(nextQuestionCount);

      if (isInterviewEndMessage(fullResponse)) {
        exitInterviewAndGenerateReport();
        return;
      }

      isAwaitingAnswerRef.current = true;
      playTTS(fullResponse, voiceRef.current, () => startCandidateTimer(handleAnswerTimeout));
    } catch (error) {
      const isAbort =
        typeof error === "object" &&
        error &&
        String((error as { name?: unknown }).name ?? "") === "AbortError";
      if (!isAbort) {
        console.error("Chat error:", error);
        setInterviewerMessage("抱歉，网络出现了一点问题，请重试。");
      }
      setIsAIThinking(false);
    } finally {
      chatAbortRef.current = null;
    }
  }, [addChatHistory, appendInterviewerMessage, clearCandidateTimer, exitInterviewAndGenerateReport, handleAnswerTimeout, isInterviewEndMessage, maxQuestions, playTTS, setInterviewerMessage, setIsAIThinking, startCandidateTimer]);

  useEffect(() => {
    sendUserMessageRef.current = sendUserMessage;
  }, [sendUserMessage]);

  useEffect(() => {
    if (step === 3) {
      if (questionCountRef.current === 0 && interviewerMessage.trim()) {
        questionCountRef.current = 1;
        setQuestionCount(1);
        isAwaitingAnswerRef.current = true;
        startCandidateTimer(handleAnswerTimeout);
      }
      return;
    }

    if (questionCountRef.current !== 0) {
      questionCountRef.current = 0;
      setQuestionCount(0);
    }
    isAwaitingAnswerRef.current = false;
    clearCandidateTimer();
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
  }, [step, interviewerMessage, clearCandidateTimer, handleAnswerTimeout, startCandidateTimer]);

  useEffect(() => {
    if (isRecording) {
      if (thinkingTimerRef.current !== null) {
        clearInterval(thinkingTimerRef.current);
        thinkingTimerRef.current = null;
      }
      setThinkingTimeLeft(null);
    }
  }, [isRecording]);

  useEffect(() => {
    // If recording just stopped and we have transcript
    const textToSend = transcript.trim();
    if (previousRecordingRef.current && !isRecording && textToSend && isAwaitingAnswerRef.current) {
      sendUserMessage(textToSend);
    }
    
    previousRecordingRef.current = isRecording;
  }, [isRecording, transcript, sendUserMessage]);

  const handleRestart = () => {
    clearChatHistory();
    setInterviewerMessage('"你好！首先，请你简单介绍一下自己吧！"');
    setReportData(null);
    setStep(0);
  };

  return (
    <div className="flex flex-col h-screen w-full bg-[#09090b] text-zinc-50 overflow-hidden font-sans">
      {/* Top Header */}
      <header className="h-16 border-b border-zinc-800 flex items-center px-6 shrink-0">
        <div className="flex items-center gap-2 text-blue-400">
          <FlaskConical className="w-6 h-6" />
          <span className="text-xl font-bold text-zinc-100">AI 实验室</span>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col max-w-6xl mx-auto w-full p-6 overflow-hidden">
        {/* Secondary Navigation */}
        <nav className="flex items-center gap-8 border-b border-zinc-800/50 pb-4 mb-8 shrink-0">
          <button className="flex items-center gap-2 text-zinc-400 hover:text-zinc-200 transition-colors text-sm">
            <MessageSquarePlus className="w-4 h-4" />
            引导创建
          </button>
          <button className="flex items-center gap-2 text-zinc-400 hover:text-zinc-200 transition-colors text-sm">
            <Wand2 className="w-4 h-4" />
            智能优化
          </button>
          <button className="flex items-center gap-2 text-zinc-400 hover:text-zinc-200 transition-colors text-sm">
            <BarChart3 className="w-4 h-4" />
            简历分析
          </button>
          <button className="flex items-center gap-2 text-blue-400 font-medium border-b-2 border-blue-400 pb-4 -mb-[18px] text-sm">
            <Mic className="w-4 h-4" />
            模拟面试
          </button>
        </nav>

        {/* Dynamic Content based on Step */}
        <div className="flex-1 overflow-auto relative">
          {/* Back Button (Only show in steps 1, 2, 3) */}
          {step > 0 && step < 3 && (
            <button 
              onClick={() => setStep(step - 1)}
              className="absolute left-0 top-0 flex items-center gap-1 text-zinc-400 hover:text-zinc-200 bg-zinc-900/50 px-3 py-1.5 rounded-md border border-zinc-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              返回
            </button>
          )}
          {step === 3 && (
            <button 
              onClick={() => exitInterviewAndGenerateReport()}
              className="absolute left-0 top-0 flex items-center gap-1 text-zinc-400 hover:text-zinc-200 bg-zinc-900/50 px-3 py-1.5 rounded-md border border-zinc-800 transition-colors z-10"
            >
              <ChevronLeft className="w-4 h-4" />
              退出测评
            </button>
          )}

          {/* Step 0: Role Selection */}
          {step === 0 && (
            <div className="flex flex-col items-center justify-center h-full pt-12">
              <h2 className="text-2xl font-semibold mb-12">选择你的 AI 导师</h2>
              
              <div className="grid grid-cols-2 gap-6 max-w-3xl w-full">
                {/* Role Cards */}
                <button 
                  onClick={() => { setRole('frontend'); setStep(1); }} 
                  className={clsx(
                    "flex items-start gap-4 p-6 rounded-xl border bg-zinc-900/30 hover:bg-zinc-800/50 transition-all text-left group",
                    role === 'frontend' ? "border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.1)]" : "border-zinc-800 hover:border-zinc-700"
                  )}
                >
                  <div className="p-3 rounded-lg bg-blue-500/10 text-blue-400 group-hover:scale-110 transition-transform">
                    <Code className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-medium text-zinc-200 mb-1">前端专家</h3>
                    <p className="text-sm text-zinc-500 leading-relaxed">专注于 React, Vue, CSS 和前端工程化</p>
                  </div>
                </button>

                <button 
                  onClick={() => { setRole('backend'); setStep(1); }} 
                  className={clsx(
                    "flex items-start gap-4 p-6 rounded-xl border bg-zinc-900/30 hover:bg-zinc-800/50 transition-all text-left group",
                    role === 'backend' ? "border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.1)]" : "border-zinc-800 hover:border-zinc-700"
                  )}
                >
                  <div className="p-3 rounded-lg bg-emerald-500/10 text-emerald-400 group-hover:scale-110 transition-transform">
                    <Server className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-medium text-zinc-200 mb-1">后端架构师</h3>
                    <p className="text-sm text-zinc-500 leading-relaxed">专注于系统设计, 数据库, API 和微服务</p>
                  </div>
                </button>

                <button 
                  onClick={() => { setRole('fullstack'); setStep(1); }} 
                  className={clsx(
                    "flex items-start gap-4 p-6 rounded-xl border bg-zinc-900/30 hover:bg-zinc-800/50 transition-all text-left group",
                    role === 'fullstack' ? "border-purple-500 shadow-[0_0_15px_rgba(168,85,247,0.1)]" : "border-zinc-800 hover:border-zinc-700"
                  )}
                >
                  <div className="p-3 rounded-lg bg-purple-500/10 text-purple-400 group-hover:scale-110 transition-transform">
                    <Globe className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-medium text-zinc-200 mb-1">全栈负责人</h3>
                    <p className="text-sm text-zinc-500 leading-relaxed">关注端到端交付、系统集成和业务理解</p>
                  </div>
                </button>

                <button 
                  onClick={() => { setRole('hrbp'); setStep(1); }} 
                  className={clsx(
                    "flex items-start gap-4 p-6 rounded-xl border bg-zinc-900/30 hover:bg-zinc-800/50 transition-all text-left group",
                    role === 'hrbp' ? "border-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.1)]" : "border-zinc-800 hover:border-zinc-700"
                  )}
                >
                  <div className="p-3 rounded-lg bg-rose-500/10 text-rose-400 group-hover:scale-110 transition-transform">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-medium text-zinc-200 mb-1">HRBP</h3>
                    <p className="text-sm text-zinc-500 leading-relaxed">关注软技能、职业规划和文化匹配</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Step 1: Voice & Rhythm */}
          {step === 1 && (
            <div className="flex flex-col items-center justify-center h-full pt-12">
              <div className="text-center mb-12">
                <h2 className="text-2xl font-semibold mb-2">声音与节奏</h2>
                <p className="text-zinc-400">配置测评助手的语音风格和思考时间</p>
              </div>
              
              <div className="flex gap-8 max-w-4xl w-full">
                {/* Think Time */}
                <div className="flex-1 bg-zinc-900/40 border border-zinc-800 rounded-2xl p-8">
                  <div className="flex items-center gap-2 mb-6 text-blue-400 font-medium">
                    <Clock className="w-5 h-5" />
                    思考时间
                  </div>
                  <div className="flex gap-4">
                    {[
                      { time: '0s', label: '即时' },
                      { time: '10s', label: '准备' },
                      { time: '30s', label: '准备' },
                    ].map((item) => (
                      <button 
                        key={item.time}
                        onClick={() => setThinkTime(item.time)}
                        className={clsx(
                          "flex-1 flex flex-col items-center justify-center py-4 rounded-xl border transition-all",
                          thinkTime === item.time 
                            ? "border-blue-500 bg-blue-500/10 text-blue-400" 
                            : "border-zinc-700 hover:border-zinc-500 text-zinc-300"
                        )}
                      >
                        <span className="text-2xl font-semibold mb-1">{item.time}</span>
                        <span className="text-xs opacity-70">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Voice Selection */}
                <div className="flex-1 bg-zinc-900/40 border border-zinc-800 rounded-2xl p-8">
                  <div className="flex items-center gap-2 mb-6 text-emerald-400 font-medium">
                    <Volume2 className="w-5 h-5" />
                    导师声音
                  </div>
                  <div className="space-y-3">
                    {[
                      { id: 'native', name: '原生 (Native) - Shimmer (快)' },
                      { id: 'paimon', name: '派蒙 (Paimon - 原神)' },
                      { id: 'furina', name: '芙宁娜 (Furina - 原神)' },
                      { id: 'yae', name: '八重神子 (Yae Miko - 原神)' },
                      { id: 'kokomi', name: '珊瑚宫心海 (Kokomi - 原神)' },
                    ].map((v) => (
                      <button 
                        key={v.id}
                        onClick={() => setVoice(v.id)}
                        className={clsx(
                          "w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-all text-left text-sm",
                          voice === v.id 
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-400" 
                            : "border-zinc-800 hover:border-zinc-600 text-zinc-300 bg-zinc-900/50"
                        )}
                      >
                        {v.name}
                        {voice === v.id && <div className="w-2 h-2 rounded-full bg-emerald-500" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button 
                onClick={() => setStep(2)}
                className="mt-12 bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-full font-medium transition-colors"
              >
                下一步
              </button>
            </div>
          )}

          {/* Step 2: Avatar Selection */}
          {step === 2 && (
            <div className="flex flex-col items-center justify-center h-full pt-12">
              <div className="text-center mb-12">
                <h2 className="text-2xl font-semibold mb-2">面试官形象</h2>
                <p className="text-zinc-400">选择一位让你感到舒适的面试官</p>
              </div>

              <div className="bg-zinc-900/40 border border-zinc-800 rounded-2xl p-12 max-w-2xl w-full flex flex-col items-center">
                {/* Play Button Overlay */}
                <div className="relative mb-6 group cursor-pointer">
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-xl z-10">
                    <Play className="w-12 h-12 text-white/80" fill="currentColor" />
                  </div>
                  <div className="border-2 border-zinc-700 rounded-xl overflow-hidden bg-zinc-800 w-64 h-64 flex items-center justify-center shadow-xl">
                    <img 
                      src="https://img.alicdn.com/imgextra/i4/O1CN01Z7z6eK1R2R5Y4y5A7_!!6000000002058-2-tps-800-800.png" 
                      alt="Avatar" 
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <p className="text-lg font-medium text-zinc-200">专业面试官 - 艾琳</p>
              </div>

              <button 
                onClick={() => setStep(3)}
                className="mt-12 bg-blue-600 hover:bg-blue-500 text-white px-10 py-3 rounded-full font-medium transition-colors flex items-center gap-2 shadow-[0_0_20px_rgba(37,99,235,0.3)]"
              >
                开始面试 <span className="text-lg leading-none">→</span>
              </button>
            </div>
          )}

          {/* Step 3: Interview Interface */}
          {step === 3 && (
            <div className="flex flex-col items-center justify-center h-full relative">
              {/* Code Button (Top Right) */}
              <button className="absolute right-0 top-0 text-zinc-400 hover:text-zinc-200 bg-zinc-900/50 p-2 rounded-md border border-zinc-800 transition-colors">
                <Code2 className="w-5 h-5" />
              </button>

              {/* Avatar */}
              <div className="mb-8 relative w-full flex justify-center">
                <div className="w-[400px] h-[500px] rounded-2xl overflow-hidden flex items-end justify-center transition-all duration-500 relative">
                  {/* Live2D Component */}
                  <Live2DAvatar 
                    audioElement={audioRef.current}
                    isSpeaking={isAvatarSpeaking} 
                  />
                  
                  {/* Fallback Image (shown if Live2D fails or loading) */}
                  <div className={clsx(
                    "absolute inset-0 -z-10 flex items-center justify-center bg-zinc-900 border-4 border-zinc-800 rounded-full w-64 h-64 mx-auto my-auto transition-all duration-500",
                    isAvatarSpeaking ? "scale-105 border-blue-500/50 shadow-[0_0_30px_rgba(59,130,246,0.3)]" : "scale-100"
                  )}>
                    <img 
                        src="https://img.alicdn.com/imgextra/i4/O1CN01Z7z6eK1R2R5Y4y5A7_!!6000000002058-2-tps-800-800.png" 
                        alt="AI 导师" 
                        className={clsx(
                          "w-full h-full object-cover rounded-full transition-transform duration-300",
                          isAvatarSpeaking && "animate-[pulse_2s_infinite]"
                        )}
                      />
                  </div>
                </div>
              </div>

              {/* Subtitle Box */}
              <div className="bg-zinc-900/80 border border-zinc-700/50 backdrop-blur-md rounded-2xl p-6 max-w-2xl w-full text-center relative shadow-2xl mb-12 min-h-[120px] flex flex-col justify-center">
                {isRecording ? (
                  <div className="flex flex-col items-center w-full">
                    <p className="text-sm text-zinc-400 mb-2">{recordingHint}</p>
                    <input 
                      type="text" 
                      value={transcript}
                      onChange={(e) => setTranscript(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          toggleRecording();
                        }
                      }}
                      placeholder="在这里输入你的回答 (按回车发送)..."
                      className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-4 py-3 text-zinc-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      autoFocus
                    />
                  </div>
                ) : (
                  <p className="text-lg leading-relaxed text-zinc-100 tracking-wide inline-block text-left">
                    {interviewerMessage}
                    {!isAIThinking && <span className="inline-block w-2 h-5 bg-blue-500 ml-1 animate-pulse align-middle"></span>}
                  </p>
                )}
                
                {isAIThinking && !isRecording && (
                  <div className="mt-4 flex items-center justify-center gap-2 text-sm text-blue-400">
                    <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
                    正在组织语言 / 生成语音...
                  </div>
                )}
                
                {/* Decorative stands */}
                <div className="absolute -bottom-6 left-1/4 w-1.5 h-6 bg-zinc-700/50"></div>
                <div className="absolute -bottom-6 right-1/4 w-1.5 h-6 bg-zinc-700/50"></div>
              </div>

              {/* Thinking Timer (Bottom Left) */}
              {thinkingTimeLeft !== null && (
                <div className="absolute left-4 bottom-4 bg-zinc-900/80 border border-zinc-700/50 rounded-lg px-3 py-2 text-sm text-zinc-300 backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-400" />
                    <span>第 {questionCount}/{maxQuestions} 题 · 思考 {thinkingTimeLeft}s</span>
                  </div>
                </div>
              )}

              {/* Microphone Button */}
              <div className="relative mt-8">
                <button 
                  onClick={toggleRecording}
                  className={clsx(
                    "w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-2xl z-10 relative",
                    isRecording 
                      ? "bg-red-500 hover:bg-red-600 scale-110 shadow-[0_0_40px_rgba(239,68,68,0.4)]" 
                      : "bg-white hover:bg-zinc-200"
                  )}
                >
                  {isRecording ? (
                    <Square className="w-8 h-8 text-white fill-current" />
                  ) : (
                    <Mic className="w-8 h-8 text-zinc-900" />
                  )}
                </button>
                {/* Ripple Effect when recording */}
                {isRecording && (
                  <>
                    <div className="absolute inset-0 rounded-full border-2 border-red-500 animate-ping opacity-50 z-0"></div>
                    <div className="absolute inset-[-10px] rounded-full border-2 border-red-500 animate-ping opacity-30 z-0" style={{ animationDelay: '0.2s' }}></div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Report Interface */}
          {step === 4 && (
            <div className="flex flex-col items-center justify-center h-full pt-12">
              <h2 className="text-3xl font-semibold mb-8">测评总结报告</h2>
              
              <div className="bg-zinc-900/80 border border-zinc-700/50 rounded-2xl p-8 max-w-2xl w-full relative shadow-2xl">
                {isGeneratingReport ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="text-zinc-400 text-lg">AI 导师正在为您生成测评报告...</p>
                  </div>
                ) : reportData ? (
                  <div className="space-y-8">
                    <div className="text-center border-b border-zinc-800 pb-8">
                      <div className="text-6xl font-bold text-blue-400 mb-2">{reportData.score}</div>
                      <div className="text-zinc-500">综合技术评分</div>
                    </div>
                    
                    <div>
                      <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-emerald-400" />
                        能力标签
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {reportData.tags?.map((tag: string, i: number) => (
                          <span key={i} className="px-3 py-1.5 bg-zinc-800 text-zinc-200 rounded-full text-sm border border-zinc-700">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    
                    <div>
                      <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
                        <MessageSquarePlus className="w-5 h-5 text-purple-400" />
                        导师建议
                      </h3>
                      <p className="text-zinc-300 leading-relaxed bg-zinc-800/50 p-4 rounded-xl border border-zinc-700/50">
                        {reportData.summary}
                      </p>
                    </div>

                    <div className="flex justify-center pt-4">
                      <button 
                        onClick={handleRestart}
                        className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-2.5 rounded-full font-medium transition-colors"
                      >
                        返回首页
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center text-red-400 py-12">
                    报告生成失败，请重试。
                    <button onClick={handleRestart} className="block mx-auto mt-4 text-zinc-400 hover:text-white underline">返回</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
