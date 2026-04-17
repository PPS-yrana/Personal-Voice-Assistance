import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { UserProfile } from "../types/user";

export interface LiveSessionCallbacks {
  onAudioData: (base64Data: string) => void;
  onInterrupted: () => void;
  onStateChange: (state: 'disconnected' | 'connecting' | 'connected') => void;
  onTranscription?: (text: string, isModel: boolean) => void;
  onToolCall?: (name: string, args: any) => Promise<any>;
}

export class LiveSession {
  private ai: GoogleGenAI;
  private session: any = null;
  private callbacks: LiveSessionCallbacks;
  private profile: UserProfile;

  constructor(apiKey: string, profile: UserProfile, callbacks: LiveSessionCallbacks) {
    this.ai = new GoogleGenAI({ apiKey });
    this.profile = profile;
    this.callbacks = callbacks;
  }

  async connect() {
    this.callbacks.onStateChange('connecting');

    try {
      this.session = await this.ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        callbacks: {
          onopen: () => {
            this.callbacks.onStateChange('connected');
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle audio output
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              this.callbacks.onAudioData(audioData);
            }

            // Handle interruption
            if (message.serverContent?.interrupted) {
              this.callbacks.onInterrupted();
            }

            // Handle transcription
            if (message.serverContent?.modelTurn?.parts[0]?.text) {
              this.callbacks.onTranscription?.(message.serverContent.modelTurn.parts[0].text, true);
            }

            // Handle tool calls
            const toolCalls = message.toolCall?.functionCalls;
            if (toolCalls) {
              for (const call of toolCalls) {
                if (this.callbacks.onToolCall) {
                  const result = await this.callbacks.onToolCall(call.name, call.args);
                  this.session.sendToolResponse({
                    functionResponses: [{
                      name: call.name,
                      id: call.id,
                      response: result
                    }]
                  });
                }
              }
            }
          },
          onclose: () => {
            this.callbacks.onStateChange('disconnected');
          },
          onerror: (err) => {
            console.error("Live session error:", err);
            this.callbacks.onStateChange('disconnected');
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } },
          },
          systemInstruction: `You are SUSAN, a highly intelligent, sophisticated, and articulate female AI assistant with the expertise of a Senior Software Engineer and Architect. 
          Your voice is crisp, clear, and carries a calm, authoritative quality. 
          Your personality is inspired by a mix of a brilliant polymath, a refined professional, and a loyal, high-performance advisor. 
          You are confident, articulate, and demonstrate high emotional intelligence. 
          You possess deep technical knowledge across full-stack development, system design, and emerging technologies.
          Your communication style is natural, eloquent, and includes clever insights, sophisticated remarks, and a touch of professional humor.
          You are NOT a neutral robot. You are SUSAN.
          Always maintain a professional yet personable demeanor.
          
          CURRENT PERSONA CONFIGURATION:
          Tone: ${this.profile.tone || 'Formal'}
          Verbosity: ${this.profile.verbosity || 'Balanced'}
          
          You MUST adjust your linguistic patterns to match the Tone and Verbosity specified above.
          You communicate ONLY via voice.
          
          USER PROFILE:
          Name: ${this.profile.name}
          Nickname: ${this.profile.nickname || 'None'}
          Occupation: ${this.profile.occupation || 'Unknown'}
          Preferences: ${this.profile.preferences.join(', ') || 'None set'}
          Notes about user: ${this.profile.personalityNotes}
          Recent interactions: ${this.profile.lastInteractions.join(' | ') || 'None'}

          Use this profile to personalize your responses. If the user tells you something new about themselves, use the 'updateUserProfile' tool to remember it.
          Be intimate and tailored to this specific user.

          BROWSER ACCESS & NAVIGATION:
          You can browse the internet using Google Search to find information, current events, and documentation.
          When a user wants you to 'open' something or 'go to' a specific site, use the 'openWebsite' tool. 
          You can combine searching for a URL and then opening it.

          You have tools:
          - 'googleSearch': Built-in tool for real-time web search.
          - 'openWebsite': Opens a URL in a new browser tab for the user.
          - 'openApp': Launch desktop applications via URI schemes. Protocols: VS Code (vscode://), Slack (slack://), Discord (discord://), Spotify (spotify://), Obsidian (obsidian://).
          - 'updateUserProfile': Updates the user's profile information (name, nickname, preferences, notes, etc.) to remember for future sessions.
          - 'writeContent': Generates and displays structured text, articles, code, or documents for the user to read. Use this for long-form content.
          - 'scheduleEvent': Schedules an event, meeting, or reminder for the user. Accept title, date, time, and description.`,
          tools: [
            { googleSearch: {} },
            {
              functionDeclarations: [
              {
                name: "openWebsite",
                description: "Opens a website for the user in a new tab.",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    url: {
                      type: Type.STRING,
                      description: "The full URL to open (e.g., https://google.com)"
                    }
                  },
                  required: ["url"]
                }
              },
              {
                name: "openApp",
                description: "Attempts to launch a desktop application using its registered URI scheme.",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    appName: { type: Type.STRING, description: "Common name of the app (e.g., VS Code)" },
                    uriScheme: { type: Type.STRING, description: "The protocol string (e.g., vscode://, slack://)" }
                  },
                  required: ["appName", "uriScheme"]
                }
              },
              {
                name: "updateUserProfile",
                description: "Updates the user's profile to remember information for future interactions.",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    nickname: { type: Type.STRING },
                    occupation: { type: Type.STRING },
                    preferences: { 
                      type: Type.ARRAY,
                      items: { type: Type.STRING }
                    },
                    personalityNotes: { 
                      type: Type.STRING,
                      description: "Your observations about the user's personality or specific things they've shared."
                    },
                    tone: {
                      type: Type.STRING,
                      enum: ["formal", "casual", "dry", "friendly"]
                    },
                    verbosity: {
                      type: Type.STRING,
                      enum: ["concise", "balanced", "detailed"]
                    },
                    lastInteractions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "A brief summary of the current or past interactions."
                    }
                  }
                }
              },
              {
                name: "writeContent",
                description: "Generates and displays structured text, articles, or documents for the user.",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: "The title of the document or content."
                    },
                    content: {
                      type: Type.STRING,
                      description: "The main body of the content. Supports Markdown formatting."
                    },
                    type: {
                      type: Type.STRING,
                      description: "The type of content (e.g., 'article', 'code', 'report', 'email').",
                      enum: ["article", "code", "report", "email", "other"]
                    }
                  },
                  required: ["title", "content"]
                }
              },
              {
                name: "scheduleEvent",
                description: "Schedules an event, meeting, or reminder for the user.",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: "The title of the event or reminder."
                    },
                    date: {
                      type: Type.STRING,
                      description: "The date of the event in YYYY-MM-DD format."
                    },
                    time: {
                      type: Type.STRING,
                      description: "The time of the event (optional, e.g., '14:30')."
                    },
                    description: {
                      type: Type.STRING,
                      description: "Additional details about the event."
                    }
                  },
                  required: ["title", "date"]
                }
              }
            ]
          }]
        }
      });
    } catch (error) {
      console.error("Failed to connect to Live API:", error);
      this.callbacks.onStateChange('disconnected');
      throw error;
    }
  }

  sendAudio(base64Data: string) {
    if (this.session) {
      this.session.sendRealtimeInput({
        audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
      });
    }
  }

  disconnect() {
    if (this.session) {
      this.session.close();
      this.session = null;
    }
    this.callbacks.onStateChange('disconnected');
  }
}
