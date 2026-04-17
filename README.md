# SUSAN AI

SUSAN is a highly sophisticated, real-time voice-to-voice AI assistant with the expertise of a Senior Software Engineer and Architect.

## Features
- **Senior Developer Intelligence**: Capable of discussing complex architectures, system design, and full-stack development.
- **Real-Time Voice Interaction**: Low-latency, voice-to-voice communication with a crisp, professional persona.
- **Dynamic Content Writing**: Generates markdown-formatted reports, articles, and code snippets on demand.
- **Calendar & Reminders**: Native scheduling system that stores events in Firestore and displays them in the HUD.
- **Spectrum Analyzer HUD**: High-tech visual interface with a real-time audio frequency visualizer.
- **Persistent Memory**: Remembers user preferences and personality notes across sessions via Firebase.
- **Persona Customization**: Adjust SUSAN's neural tone (Formal, Casual, Dry, Friendly) and verbosity (Concise, Balanced, Detailed) in the user profile.
- **Neural Diagnostics**: Real-time terminal for monitoring audio packets, tool calls, and neural state transitions.

## Technology Stack
- **Frontend**: React 18, Vite, Tailwind CSS, Motion (Framermotion)
- **AI Engine**: Google Gemini 2.0 Flash (Live API)
- **Backend**: Firebase Authentication & Firestore (for persistent memory)
- **Audio**: Web Audio API (AnalyserNode for real-time spectrum visualization)

## Local Setup

### 1. Prerequisites
- Node.js (v18+)
- A Gemini API Key from [AI Studio](https://aistudio.google.com/)

### 2. Installation
```bash
npm install
```

### 3. Environment Configuration
Create a `.env` file in the root:
```env
GEMINI_API_KEY=your_gemini_api_key
```

### 4. Running the App
```bash
npm run dev
```

## Security
This project uses Firebase for secure user data storage. Ensure your `firestore.rules` are deployed if using a custom Firebase project.
