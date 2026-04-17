import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, Power, Globe, Shield, Zap, Activity, User as UserIcon, Settings, LogIn, Calendar, Clock, Bell, Bug, Terminal } from 'lucide-react';
import { AudioStreamer } from '../lib/audio-streamer';
import { LiveSession } from '../lib/live-session';
import { UserProfile, DEFAULT_PROFILE } from '../types/user';
import { ProfileModal } from './ProfileModal';
import { ContentViewer } from './ContentViewer';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, User } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, addDoc, query, where, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    providerInfo: any[];
  }
}

const handleFirestoreError = (error: unknown, operationType: OperationType, path: string | null) => {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error Detailed: ', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
};

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  time?: string;
  description?: string;
  createdAt: any;
}

const NEXGEN_UI = () => {
  const [state, setState] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [frequencies, setFrequencies] = useState<number[]>(new Array(32).fill(0));
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [logs, setLogs] = useState<{ time: string, msg: string, type: 'info' | 'warn' | 'error' | 'tool' }[]>([]);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isContentOpen, setIsContentOpen] = useState(false);
  const [generatedContent, setGeneratedContent] = useState({ title: '', content: '', type: '' });
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);

  const addLog = (msg: string, type: 'info' | 'warn' | 'error' | 'tool' = 'info') => {
    const time = new Date().toLocaleTimeString('en-GB', { hour12: false, fractionalSecondDigits: 3 });
    setLogs(prev => [...prev.slice(-49), { time, msg, type }]);
  };

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        // Load profile from Firestore
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          setProfile(userDoc.data() as UserProfile);
        } else {
          // Create initial profile
          const newProfile: UserProfile = {
            ...DEFAULT_PROFILE,
            uid: user.uid,
            name: user.displayName || 'User',
          };
          await setDoc(doc(db, 'users', user.uid), newProfile);
          setProfile(newProfile);
        }
      } else {
        setProfile(DEFAULT_PROFILE);
      }
      setIsAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      setError("Login failed: " + err.message);
    }
  };
  
  const audioStreamerRef = useRef<AudioStreamer | null>(null);
  const liveSessionRef = useRef<LiveSession | null>(null);

  useEffect(() => {
    return () => {
      liveSessionRef.current?.disconnect();
      audioStreamerRef.current?.stop();
    };
  }, []);

  const [micPermission, setMicPermission] = useState<PermissionState | 'unknown'>('unknown');

  useEffect(() => {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' as PermissionName }).then((result) => {
        setMicPermission(result.state);
        result.onchange = () => setMicPermission(result.state);
      }).catch(() => setMicPermission('unknown'));
    }
  }, []);

  const handleToggleConnection = async () => {
    if (state !== 'disconnected') {
      addLog("User requested termination of link...", 'warn');
      liveSessionRef.current?.disconnect();
      audioStreamerRef.current?.stop();
      return;
    }

    addLog("Initializing neural uplink sequence...", 'info');
    setError(null);
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        addLog("CRITICAL ERROR: GEMINI_API_KEY is missing", 'error');
        throw new Error("GEMINI_API_KEY is missing");
      }

      // Check if mediaDevices is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        addLog("CRITICAL ERROR: MediaDevices or GetUserMedia unavailable", 'error');
        throw new Error("Your browser or environment does not support microphone access. Ensure you are using HTTPS.");
      }

      audioStreamerRef.current = new AudioStreamer(
        (base64Data) => {
          liveSessionRef.current?.sendAudio(base64Data);
          setIsListening(true);
        },
        (msg) => addLog(msg, 'info')
      );

      // Start mic immediately (user gesture context)
      await audioStreamerRef.current.start();

      liveSessionRef.current = new LiveSession(apiKey, profile, {
        onAudioData: (base64Data) => {
          audioStreamerRef.current?.addAudioChunk(base64Data);
          setIsSpeaking(true);
          setIsListening(false);
        },
        onInterrupted: () => {
          addLog("Neural output interrupted by local override", 'warn');
          audioStreamerRef.current?.clearQueue();
          setIsSpeaking(false);
        },
        onStateChange: (newState) => {
          addLog(`Link state transition: ${newState}`, 'info');
          setState(newState);
        },
        onToolCall: async (name, args) => {
          addLog(`EXECUTING TOOL: ${name} with parameters: ${JSON.stringify(args)}`, 'tool');
          if (name === 'openWebsite') {
            window.open(args.url, '_blank');
            return { success: true, message: `Opened ${args.url}` };
          }
          if (name === 'openApp') {
            addLog(`ATTEMPTING APP LAUNCH: ${args.appName} via ${args.uriScheme}`, 'tool');
            window.open(args.uriScheme, '_self');
            return { success: true, message: `Attempted to launch ${args.appName}. Note: Browser might block or prompt for unknown protocols.` };
          }
          if (name === 'writeContent') {
            setGeneratedContent({
              title: args.title,
              content: args.content,
              type: args.type || 'article'
            });
            setIsContentOpen(true);
            return { success: true, message: "Content generated and displayed in the viewer." };
          }
          if (name === 'scheduleEvent') {
            if (currentUser) {
              const eventPath = `users/${currentUser.uid}/calendar`;
              addLog(`SCHEDULING EVENT: ${args.title} on ${args.date}`, 'tool');
              try {
                await addDoc(collection(db, eventPath), {
                  uid: currentUser.uid,
                  title: args.title,
                  date: args.date,
                  time: args.time || null,
                  description: args.description || null,
                  createdAt: serverTimestamp()
                });
                return { success: true, message: `Event '${args.title}' scheduled for ${args.date} at ${args.time || 'unspecified time'}.` };
              } catch (e) {
                const handled = handleFirestoreError(e, OperationType.WRITE, eventPath);
                return { error: `Failed to schedule event: ${handled.message}` };
              }
            } else {
              return { error: "Authentication required to schedule events." };
            }
          }
          if (name === 'updateUserProfile') {
            if (currentUser) {
              addLog("UPDATING CLOUD PROFILE...", 'tool');
              const updated = { ...profile, ...args, updatedAt: serverTimestamp() };
              await updateDoc(doc(db, 'users', currentUser.uid), args);
              setProfile(prev => ({ ...prev, ...args }));
              return { success: true, message: "Profile updated in cloud memory." };
            } else {
              setProfile(prev => ({ ...prev, ...args }));
              return { success: true, message: "Profile updated locally (not logged in)." };
            }
          }
          return { error: "Unknown tool" };
        }
      });

      await liveSessionRef.current.connect();
    } catch (err: any) {
      let msg = err.message || "Failed to connect";
      console.error("Connection error:", err);
      
      if (msg.includes("Permission denied") || msg.includes("NotAllowedError") || err.name === 'NotAllowedError') {
        msg = "Microphone access denied. Click the lock icon in your browser's address bar, set Microphone to 'Allow', then refresh this page.";
      } else if (msg.includes("Requested entity was not found")) {
        msg = "API Key error or model not found. Please check your Gemini API configuration.";
      }
      
      setError(msg);
      setState('disconnected');
      audioStreamerRef.current?.stop();
    }
  };

  // Animation loop for audio visualizer
  useEffect(() => {
    let animationFrameId: number;
    
    const updateFrequencies = () => {
      if (state === 'connected' && audioStreamerRef.current) {
        const data = audioStreamerRef.current.getFrequencyData();
        if (data.length > 0) {
          // Downsample spectrum to 32 bars for the UI
          const samples = 32;
          const chunkSize = Math.floor(data.length / samples);
          const newFrequencies = [];
          
          for (let i = 0; i < samples; i++) {
            let sum = 0;
            for (let j = 0; j < chunkSize; j++) {
              sum += data[i * chunkSize + j];
            }
            const avg = sum / chunkSize;
            // Normalize to 0-100 range with a slight boost for visibility
            newFrequencies.push(Math.min(100, (avg / 255) * 120));
          }
          setFrequencies(newFrequencies);
        }
      } else {
        // Smoothly return to baseline when disconnected
        setFrequencies(prev => prev.map(v => Math.max(0, v * 0.9)));
      }
      animationFrameId = requestAnimationFrame(updateFrequencies);
    };

    updateFrequencies();
    return () => cancelAnimationFrame(animationFrameId);
  }, [state]);

  // Reset listening state after a short delay if no new audio comes in
  useEffect(() => {
    if (isListening) {
      const timer = setTimeout(() => setIsListening(false), 500);
      return () => clearTimeout(timer);
    }
  }, [isListening]);

  // Reset speaking state after a short delay if no new audio comes in
  useEffect(() => {
    if (isSpeaking) {
      const timer = setTimeout(() => setIsSpeaking(false), 1000);
      return () => clearTimeout(timer);
    }
  }, [isSpeaking]);

  // Fetch calendar events
  useEffect(() => {
    if (currentUser) {
      const eventPath = `users/${currentUser.uid}/calendar`;
      const q = query(
        collection(db, eventPath),
        orderBy('date', 'asc'),
        orderBy('time', 'asc')
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        addLog(`CALENDAR SYNC: ${snapshot.size} events found`, 'info');
        const eventData: CalendarEvent[] = [];
        snapshot.forEach((doc) => {
          eventData.push({ id: doc.id, ...doc.data() } as CalendarEvent);
        });
        // Filter to show only today and future events
        const todayStr = new Date().toISOString().split('T')[0];
        setEvents(eventData.filter(e => e.date >= todayStr).slice(0, 3));
      }, (err) => {
        handleFirestoreError(err, OperationType.GET, eventPath);
        setError("Missing or insufficient permissions for Calendar data. Please ensure you are logged in.");
      });
      
      return () => unsubscribe();
    } else {
      setEvents([]);
    }
  }, [currentUser]);

  return (
    <div className="fixed inset-0 bg-[var(--bg-deep)] text-[var(--text-main)] flex flex-col items-center justify-center overflow-hidden font-sans">
      {/* HUD: Top Navigation */}
      <div className="absolute top-5 left-5 p-7 uppercase tracking-[2px] text-[10px] text-[var(--text-dim)] border-l border-t border-[var(--accent-dim)] m-5">
        <div className="text-[var(--accent-cyan)] font-bold mb-1">System Active</div>
        <div>Ver: 3.1-FLASH-LIVE</div>
        <div>Mic: {micPermission.toUpperCase()}</div>
        <div className="mt-2 text-[var(--accent-cyan)] opacity-80">Technical Core: Senior Dev</div>
        
        <button 
          onClick={() => setIsDebugMode(!isDebugMode)}
          className={`mt-4 flex items-center gap-2 px-3 py-1.5 border transition-all ${isDebugMode ? 'border-[var(--accent-cyan)] text-[var(--accent-cyan)] bg-[var(--accent-cyan)]/10' : 'border-[var(--accent-dim)] text-[var(--text-dim)] hover:border-[var(--accent-cyan)]'}`}
        >
          <Bug className="w-3 h-3" />
          <span className="font-mono text-[9px] tracking-widest uppercase">{isDebugMode ? 'Debug: ON' : 'Debug: OFF'}</span>
        </button>
      </div>

      <div className="absolute top-5 right-5 p-7 uppercase tracking-[2px] text-[10px] text-[var(--text-dim)] text-right border-r border-t border-[var(--accent-dim)] m-5">
        <div className="text-[var(--accent-cyan)] font-bold mb-1">Connection</div>
        <div className="flex items-center justify-end gap-2 mb-2">
          {!currentUser ? (
            <button 
              onClick={handleLogin}
              className="flex items-center gap-2 px-3 py-1 border border-[var(--accent-cyan)] text-[var(--accent-cyan)] hover:bg-[var(--accent-cyan)] hover:text-[var(--bg-deep)] transition-all group"
            >
              <LogIn className="w-3 h-3" />
              <span>Login</span>
            </button>
          ) : (
            <button 
              onClick={() => setIsProfileOpen(true)}
              className="flex items-center gap-2 px-3 py-1 border border-[var(--accent-dim)] hover:border-[var(--accent-cyan)] hover:text-[var(--text-main)] transition-all group"
            >
              <UserIcon className="w-3 h-3 group-hover:text-[var(--accent-cyan)]" />
              <span>Profile</span>
            </button>
          )}
        </div>
        <div>{currentUser ? `User: ${currentUser.displayName}` : 'Guest Mode'}</div>
        <div>Secure WebSocket</div>
      </div>

      {/* Side Info Panels */}
      <div className="absolute left-15 top-1/2 -translate-y-1/2 w-[200px] flex flex-col gap-7">
        <div className="border-l-2 border-[var(--accent-cyan)] pl-4">
          <div className="text-[10px] text-[var(--text-dim)] uppercase mb-1">User</div>
          <div className="text-base font-mono truncate">{profile.nickname || profile.name}</div>
        </div>
        <div className="border-l-2 border-[var(--accent-cyan)] pl-4">
          <div className="text-[10px] text-[var(--text-dim)] uppercase mb-1">Entity</div>
          <div className="text-base font-mono">Neural Interface</div>
        </div>
        <div className="border-l-2 border-[var(--accent-cyan)] pl-4">
          <div className="text-[10px] text-[var(--text-dim)] uppercase mb-1">Assistant Profile</div>
          <div className="text-base font-mono">SUSAN Senior Arch</div>
        </div>
        <div className="border-l-2 border-[var(--accent-cyan)] pl-4">
          <div className="text-[10px] text-[var(--text-dim)] uppercase mb-1">Active Tone</div>
          <div className="text-base font-mono capitalize">{profile.tone || 'Formal'}</div>
        </div>
        <div className="border-l-2 border-[var(--accent-cyan)] pl-4">
          <div className="text-[10px] text-[var(--text-dim)] uppercase mb-1">Verbosity</div>
          <div className="text-base font-mono capitalize">{profile.verbosity || 'Balanced'}</div>
        </div>
        <div className="border-l-2 border-[var(--accent-cyan)] pl-4">
          <div className="text-[10px] text-[var(--text-dim)] uppercase mb-1">Encryption</div>
          <div className="text-base font-mono">AES-256-LIVE</div>
        </div>
      </div>

      {/* Side Info Panels (Right) - Calendar */}
      <div className="absolute right-15 top-1/2 -translate-y-1/2 w-[220px] flex flex-col gap-6">
        <div className="border-r-2 border-[var(--accent-cyan)] pr-4 text-right">
          <div className="flex items-center justify-end gap-2 mb-1">
            <Calendar className="w-3 h-3 text-[var(--accent-cyan)]" />
            <div className="text-[10px] text-[var(--text-dim)] uppercase">Upcoming Events</div>
          </div>
          <div className="flex flex-col gap-4 mt-3">
            {events.length > 0 ? (
              events.map((event) => (
                <motion.div 
                  key={event.id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="group cursor-default"
                >
                  <div className="text-[11px] font-bold text-[var(--accent-cyan)] truncate">{event.title}</div>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5 text-[9px] text-[var(--text-dim)] font-mono">
                    <Clock className="w-2.5 h-2.5" />
                    <span>{event.date} {event.time || ''}</span>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="text-[10px] text-[var(--text-dim)] italic">No events scheduled.</div>
            )}
          </div>
        </div>
      </div>

      {/* Main Interface Section */}
      <div className="flex flex-col items-center gap-10">
        <div className="flex items-center gap-4">
          <div className="p-3 border-2 border-[var(--accent-cyan)] shadow-[0_0_20px_var(--accent-glow)]">
            <Zap className="w-8 h-8 text-[var(--accent-cyan)]" />
          </div>
          <div>
            <h1 className="text-3xl font-black uppercase tracking-[8px] text-white">SUSAN</h1>
            <p className="text-[10px] uppercase tracking-[4px] text-[var(--accent-cyan)] font-bold">Neural Interface OS v2.4</p>
          </div>
        </div>

        <div className="relative w-80 h-80 flex items-center justify-center">
          {/* Rings */}
          <motion.div 
            animate={{ rotate: 360 }}
            transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
            className="absolute w-[380px] h-[380px] border border-dashed border-[var(--accent-dim)] rounded-full opacity-20"
          />
          <motion.div 
            animate={{ rotate: -360 }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
            className="absolute w-[340px] h-[340px] border-2 border-[var(--accent-cyan)] rounded-full opacity-10"
          />
          
          {/* Core Glow */}
          <AnimatePresence>
            {(isSpeaking || isListening) && (
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1.2, opacity: 0.4 }}
                exit={{ scale: 0.8, opacity: 0 }}
                className="absolute w-44 h-44 rounded-full blur-3xl bg-[var(--accent-cyan)]"
              />
            )}
          </AnimatePresence>

          {/* Main Button (Power Orb) */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleToggleConnection}
            className={`relative z-10 w-[180px] h-[180px] rounded-full flex items-center justify-center transition-all duration-500
              ${state === 'connected' 
                ? 'bg-[radial-gradient(circle,var(--accent-cyan)_0%,transparent_70%)] border-4 border-[var(--accent-cyan)] shadow-[0_0_50px_var(--accent-glow)]' 
                : 'bg-white/5 border border-white/10 hover:border-[var(--accent-cyan)]'}`}
          >
            {state === 'connecting' ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              >
                <Activity className="w-12 h-12 text-[var(--accent-cyan)]" />
              </motion.div>
            ) : (
              <Mic className={`w-12 h-12 ${state === 'connected' ? 'text-[var(--bg-deep)]' : 'text-white/20'}`} />
            )}
          </motion.button>
        </div>

        <div className="text-center mt-5">
          <div className="text-2xl font-light tracking-[8px] uppercase text-[var(--accent-cyan)] [text-shadow:0_0_10px_var(--accent-glow)]">
            {state === 'connected' ? (isSpeaking ? 'Speaking' : (isListening ? 'Listening' : 'Ready')) : state.toUpperCase()}
          </div>
          <div className="text-sm text-[var(--text-dim)] italic mt-2 max-w-xs">
            {state === 'connected' 
              ? "\"I am at your service. How shall we proceed today?\"" 
              : "\"System standby. Awaiting initialization sequence.\""}
          </div>
        </div>

        {/* Visualizer Bars (Spectrum Analyzer) */}
        <div className="flex items-end justify-center gap-1 h-[100px] mt-10 w-full max-w-lg px-4">
          {frequencies.map((val, i) => (
            <motion.div
              key={i}
              animate={{ 
                height: `${Math.max(4, val)}px`,
                opacity: state === 'connected' ? 0.8 : 0.2,
                backgroundColor: val > 85 ? '#ff00ff' : (val > 60 ? 'var(--accent-cyan)' : 'var(--accent-dim)')
              }}
              transition={{ type: 'spring', stiffness: 400, damping: 25, mass: 0.5 }}
              className="w-1 rounded-full transition-colors duration-200"
              style={{ 
                boxShadow: val > 60 ? `0 0 15px ${val > 85 ? 'rgba(255,0,255,0.4)' : 'var(--accent-glow)'}` : 'none',
                filter: `brightness(${0.7 + (val / 100)})`
              }}
            />
          ))}
        </div>
      </div>

      {/* HUD: Bottom Metadata */}
      <div className="absolute bottom-5 left-5 p-7 uppercase tracking-[2px] text-[10px] text-[var(--text-dim)] border-l border-b border-[var(--accent-dim)] m-5">
        <div className="text-[var(--accent-cyan)] font-bold mb-1">Environment</div>
        <div>Browser: Chrome/Vite</div>
        <div>AudioContext: {audioStreamerRef.current ? 'RUNNING' : 'IDLE'}</div>
      </div>

      <div className="absolute bottom-5 right-5 p-7 uppercase tracking-[2px] text-[10px] text-[var(--text-dim)] text-right border-r border-b border-[var(--accent-dim)] m-5">
        <div className="text-[var(--accent-cyan)] font-bold mb-1">Session Stats</div>
        <div>Uptime: 00:12:44</div>
        <div>Interactions: 14</div>
      </div>

      <ProfileModal 
        isOpen={isProfileOpen} 
        onClose={() => setIsProfileOpen(false)} 
        profile={profile} 
        onSave={async (updated) => {
          setProfile(updated);
          if (currentUser) {
            await updateDoc(doc(db, 'users', currentUser.uid), { ...updated, updatedAt: serverTimestamp() });
          }
        }} 
      />

      <ContentViewer
        isOpen={isContentOpen}
        onClose={() => setIsContentOpen(false)}
        title={generatedContent.title}
        content={generatedContent.content}
        type={generatedContent.type}
      />

      {/* Debug Panel */}
      <AnimatePresence>
        {isDebugMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: '240px', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 bg-[var(--bg-deep)]/95 border-t border-[var(--accent-dim)] backdrop-blur-xl z-40 overflow-hidden flex flex-col shadow-[0_-20px_50px_rgba(0,0,0,0.5)]"
          >
            <div className="flex items-center justify-between px-6 py-2 border-b border-[var(--accent-dim)] bg-black/40">
              <div className="flex items-center gap-3">
                <Terminal className="w-4 h-4 text-[var(--accent-cyan)]" />
                <span className="text-[10px] uppercase tracking-[3px] text-[var(--accent-cyan)] font-bold">Neural Uplink Diagnostics</span>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setLogs([])}
                  className="text-[9px] uppercase tracking-widest text-[var(--text-dim)] hover:text-[var(--accent-cyan)] transition-colors"
                >
                  Clear Logs
                </button>
                <button 
                  onClick={() => setIsDebugMode(false)}
                  className="text-[9px] uppercase tracking-widest text-red-500/70 hover:text-red-500 transition-colors ml-4"
                >
                  Close
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 font-mono text-[10px] custom-scrollbar bg-black/20">
              <div className="max-w-5xl mx-auto space-y-1">
                {logs.length > 0 ? logs.map((log, i) => (
                  <div key={i} className="flex gap-4 border-b border-[var(--accent-dim)]/30 py-1 hover:bg-white/5 transition-colors">
                    <span className="text-[var(--text-dim)] w-20 shrink-0">[{log.time}]</span>
                    <span className={`w-12 shrink-0 font-bold uppercase ${
                      log.type === 'error' ? 'text-red-500' : 
                      log.type === 'warn' ? 'text-yellow-500' : 
                      log.type === 'tool' ? 'text-purple-400' : 
                      'text-blue-400'
                    }`}>
                      {log.type}
                    </span>
                    <span className={log.type === 'error' ? 'text-red-400' : 'text-[var(--text-main)]'}>
                      {log.msg}
                    </span>
                  </div>
                )) : (
                  <div className="text-[var(--text-dim)] italic animate-pulse">Awaiting neural activity data packets...</div>
                )}
              </div>
            </div>
            
            <div className="px-6 py-1 bg-black/60 border-t border-[var(--accent-dim)] flex justify-between items-center text-[8px] uppercase tracking-[2px] text-[var(--text-dim)]">
              <span>Buffers: Active | Packets: Encrypted | Sync: Stable</span>
              <span className="text-[var(--accent-cyan)]">{logs.length} Log Entries</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error Message */}
      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-32 bg-red-500/20 border border-red-500/50 px-4 py-2 rounded text-red-400 text-xs font-mono uppercase tracking-wider"
          >
            Error: {error}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NEXGEN_UI;
