export interface UserProfile {
  uid: string;
  name: string;
  nickname?: string;
  preferences: string[];
  personalityNotes: string; // SUSAN's notes about the user
  lastInteractions: string[]; // Brief summary of last few interactions
  birthday?: string;
  occupation?: string;
  tone?: 'formal' | 'casual' | 'dry' | 'friendly';
  verbosity?: 'concise' | 'balanced' | 'detailed';
}

export const DEFAULT_PROFILE: UserProfile = {
  uid: "",
  name: "Guest",
  preferences: [],
  personalityNotes: "New user, no history yet.",
  lastInteractions: [],
  tone: 'formal',
  verbosity: 'balanced'
};
