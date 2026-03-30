import { create } from 'zustand';

interface InterviewState {
  role: string;
  setRole: (role: string) => void;
  
  thinkTime: string;
  setThinkTime: (time: string) => void;
  
  voice: string;
  setVoice: (voice: string) => void;
  
  interviewerMessage: string;
  setInterviewerMessage: (msg: string) => void;
  appendInterviewerMessage: (chunk: string) => void;
  
  chatHistory: Array<{role: 'user' | 'assistant', content: string}>;
  addChatHistory: (message: {role: 'user' | 'assistant', content: string}) => void;
  clearChatHistory: () => void;
  
  isAIThinking: boolean;
  setIsAIThinking: (thinking: boolean) => void;

  isAvatarSpeaking: boolean;
  setIsAvatarSpeaking: (speaking: boolean) => void;
}

export const useInterviewStore = create<InterviewState>((set) => ({
  role: '',
  setRole: (role) => set({ role }),
  
  thinkTime: '10s',
  setThinkTime: (thinkTime) => set({ thinkTime }),
  
  voice: 'native',
  setVoice: (voice) => set({ voice }),

  interviewerMessage: '"你好！首先，请你简单介绍一下自己吧！"',
  setInterviewerMessage: (interviewerMessage) => set({ interviewerMessage }),
  appendInterviewerMessage: (chunk) => set((state) => ({ interviewerMessage: state.interviewerMessage + chunk })),

  chatHistory: [{role: 'assistant', content: "你好！首先，请你简单介绍一下自己吧！"}],
  addChatHistory: (message) => set((state) => ({ chatHistory: [...state.chatHistory, message] })),
  clearChatHistory: () => set({ chatHistory: [{role: 'assistant', content: "你好！首先，请你简单介绍一下自己吧！"}] }),

  isAIThinking: false,
  setIsAIThinking: (isAIThinking) => set({ isAIThinking }),

  isAvatarSpeaking: false,
  setIsAvatarSpeaking: (isAvatarSpeaking) => set({ isAvatarSpeaking }),
}));