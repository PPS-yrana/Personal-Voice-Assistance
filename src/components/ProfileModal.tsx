import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, User, Settings, Save, Sparkles, Loader2 } from 'lucide-react';
import { UserProfile } from '../types/user';
import { GoogleGenAI } from '@google/genai';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSave: (profile: UserProfile) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, profile, onSave }) => {
  const [editedProfile, setEditedProfile] = useState<UserProfile>(profile);
  const [isGenerating, setIsGenerating] = useState(false);

  const handleSave = () => {
    onSave(editedProfile);
    onClose();
  };

  const generateSamplePreferences = async () => {
    setIsGenerating(true);
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API Key missing");

      const genAI = new GoogleGenAI({ apiKey });
      const model = (genAI as any).getGenerativeModel({ model: "gemini-1.5-flash" });

      const prompt = `Generate a comma-separated list of 5-7 interesting and diverse personal preferences or hobbies for a user profile. 
      The tone should be sophisticated and modern. 
      Examples: "Quantum Physics, Specialty Coffee, Urban Exploration, Neo-Noir Cinema".
      Return ONLY the comma-separated list, nothing else.`;

      const result = await model.generateContent(prompt);
      const text = result.response.text();
      const newPrefs = text.split(',').map(s => s.trim()).filter(Boolean);
      
      setEditedProfile(prev => ({
        ...prev,
        preferences: [...new Set([...prev.preferences, ...newPrefs])]
      }));
    } catch (error) {
      console.error("Failed to generate preferences:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-lg bg-[var(--bg-deep)] border border-[var(--accent-dim)] p-8 shadow-[0_0_50px_rgba(0,242,255,0.1)] overflow-hidden"
          >
            {/* Geometric Accents */}
            <div className="absolute top-0 right-0 w-24 h-24 border-t border-r border-[var(--accent-cyan)] opacity-20" />
            <div className="absolute bottom-0 left-0 w-24 h-24 border-b border-l border-[var(--accent-cyan)] opacity-20" />

            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="p-2 border border-[var(--accent-cyan)]">
                  <User className="w-5 h-5 text-[var(--accent-cyan)]" />
                </div>
                <h2 className="text-xl font-bold uppercase tracking-widest text-[var(--accent-cyan)]">User Profile</h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-[var(--accent-dim)] transition-colors text-[var(--text-dim)] hover:text-[var(--text-main)]"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-6 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-widest text-[var(--text-dim)]">Identification</label>
                <input
                  type="text"
                  value={editedProfile.name}
                  onChange={(e) => setEditedProfile({ ...editedProfile, name: e.target.value })}
                  placeholder="Full Name"
                  className="w-full bg-black/40 border border-[var(--accent-dim)] p-3 text-sm focus:border-[var(--accent-cyan)] outline-none transition-colors"
                />
                <input
                  type="text"
                  value={editedProfile.nickname || ''}
                  onChange={(e) => setEditedProfile({ ...editedProfile, nickname: e.target.value })}
                  placeholder="Nickname"
                  className="w-full bg-black/40 border border-[var(--accent-dim)] p-3 text-sm focus:border-[var(--accent-cyan)] outline-none transition-colors"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-widest text-[var(--text-dim)]">Occupation</label>
                <input
                  type="text"
                  value={editedProfile.occupation || ''}
                  onChange={(e) => setEditedProfile({ ...editedProfile, occupation: e.target.value })}
                  placeholder="What do you do?"
                  className="w-full bg-black/40 border border-[var(--accent-dim)] p-3 text-sm focus:border-[var(--accent-cyan)] outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-[var(--text-dim)]">Neural Tone</label>
                  <select
                    value={editedProfile.tone || 'formal'}
                    onChange={(e) => setEditedProfile({ ...editedProfile, tone: e.target.value as any })}
                    className="w-full bg-black/40 border border-[var(--accent-dim)] p-3 text-sm focus:border-[var(--accent-cyan)] outline-none transition-colors appearance-none cursor-pointer"
                  >
                    <option value="formal" className="bg-[var(--bg-deep)]">Formal</option>
                    <option value="casual" className="bg-[var(--bg-deep)]">Casual</option>
                    <option value="dry" className="bg-[var(--bg-deep)]">Dry / Stoic</option>
                    <option value="friendly" className="bg-[var(--bg-deep)]">Friendly</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-[var(--text-dim)]">Verbosity</label>
                  <select
                    value={editedProfile.verbosity || 'balanced'}
                    onChange={(e) => setEditedProfile({ ...editedProfile, verbosity: e.target.value as any })}
                    className="w-full bg-black/40 border border-[var(--accent-dim)] p-3 text-sm focus:border-[var(--accent-cyan)] outline-none transition-colors appearance-none cursor-pointer"
                  >
                    <option value="concise" className="bg-[var(--bg-deep)]">Concise</option>
                    <option value="balanced" className="bg-[var(--bg-deep)]">Balanced</option>
                    <option value="detailed" className="bg-[var(--bg-deep)]">Detailed</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase tracking-widest text-[var(--text-dim)]">Preferences (Comma separated)</label>
                  <button
                    onClick={generateSamplePreferences}
                    disabled={isGenerating}
                    className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-[var(--accent-cyan)] hover:text-white transition-colors disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    {isGenerating ? 'Generating...' : 'AI Suggest'}
                  </button>
                </div>
                <textarea
                  value={editedProfile.preferences.join(', ')}
                  onChange={(e) => setEditedProfile({ ...editedProfile, preferences: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                  placeholder="e.g. Coffee, Sci-fi, Late nights"
                  className="w-full bg-black/40 border border-[var(--accent-dim)] p-3 text-sm focus:border-[var(--accent-cyan)] outline-none transition-colors min-h-[80px] resize-none"
                />
              </div>

              <div className="p-4 border border-[var(--accent-dim)] bg-black/20 relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-1 h-full bg-[var(--accent-cyan)] opacity-50" />
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-3 h-3 text-[var(--accent-cyan)]" />
                  <span className="text-[10px] uppercase tracking-widest text-[var(--accent-cyan)]">SUSAN's Observations</span>
                </div>
                <p className="text-xs text-[var(--text-dim)] leading-relaxed italic">
                  "{editedProfile.personalityNotes}"
                </p>
              </div>
            </div>

            <div className="mt-8 flex gap-4">
              <button
                onClick={handleSave}
                className="flex-1 bg-[var(--accent-cyan)] text-[var(--bg-deep)] py-3 font-bold uppercase tracking-widest text-xs flex items-center justify-center gap-2 hover:bg-white transition-colors"
              >
                <Save className="w-4 h-4" />
                Save Protocol
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
