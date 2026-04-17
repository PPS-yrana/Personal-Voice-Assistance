/**
 * Handles audio capture and playback for real-time voice interaction.
 */
export class AudioStreamer {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private playbackGain: GainNode | null = null;
  private onAudioData: (base64Data: string) => void;
  private onLog?: (msg: string) => void;
  private isRecording = false;
  private audioQueue: Int16Array[] = [];
  private isPlaying = false;
  private nextPlayTime = 0;

  constructor(onAudioData: (base64Data: string) => void, onLog?: (msg: string) => void) {
    this.onAudioData = onAudioData;
    this.onLog = onLog;
  }

  async start() {
    if (this.isRecording) return;
    this.onLog?.("Initializing AudioStreamer...");

    try {
      this.audioContext = new AudioContext();
      
      // Ensure AudioContext is running (required by some browsers after a user gesture)
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Microphone access is not available. This might be due to a non-secure context or browser restrictions.");
      }

      console.log("Requesting microphone access...");
      
      // Try with basic constraints first for maximum compatibility
      try {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          } 
        });
      } catch (e) {
        console.warn("Failed with advanced constraints, trying basic...", e);
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      
      console.log("Microphone access granted");
      
      this.source = this.audioContext.createMediaStreamSource(this.mediaStream);
      
      // Setup Analyser
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.source.connect(this.analyser);

      // Setup Playback Gain (to connect playback to analyser)
      this.playbackGain = this.audioContext.createGain();
      this.playbackGain.connect(this.analyser);
      
      // Using ScriptProcessorNode for simplicity
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);

      this.processor.onaudioprocess = (e) => {
        if (!this.isRecording) return;
        
        const inputData = e.inputBuffer.getChannelData(0);
        // Downsample from context rate to 16kHz
        const downsampled = this.downsample(inputData, this.audioContext!.sampleRate, 16000);
        const pcm16Data = this.floatToPcm16(downsampled);
        const base64Data = this.arrayBufferToBase64(pcm16Data.buffer);
        this.onAudioData(base64Data);
      };

      this.source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);
      this.isRecording = true;
      this.nextPlayTime = this.audioContext.currentTime;
      this.onLog?.("AudioStreamer started: Mic active, Input downsampling to 16kHz");
      console.log("AudioStreamer started successfully");
    } catch (error) {
      console.error("Failed to start AudioStreamer:", error);
      this.stop();
      throw error;
    }
  }

  private downsample(buffer: Float32Array, fromRate: number, toRate: number): Float32Array {
    if (fromRate === toRate) return buffer;
    const ratio = fromRate / toRate;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      result[i] = buffer[Math.round(i * ratio)];
    }
    return result;
  }

  stop() {
    this.isRecording = false;
    this.onLog?.("Stopping AudioStreamer, closing contexts");
    this.mediaStream?.getTracks().forEach(track => track.stop());
    this.processor?.disconnect();
    this.source?.disconnect();
    this.audioContext?.close();
    this.audioContext = null;
    this.audioQueue = [];
    this.isPlaying = false;
  }

  /**
   * Adds received PCM16 audio data to the playback queue.
   */
  addAudioChunk(base64Data: string) {
    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const pcm16 = new Int16Array(bytes.buffer);
    this.audioQueue.push(pcm16);
    this.onLog?.(`Audio chunk received: ${len} bytes (Queue: ${this.audioQueue.length})`);
    
    if (!this.isPlaying) {
      this.playNextChunk();
    }
  }

  private async playNextChunk() {
    if (this.audioQueue.length === 0 || !this.audioContext) {
      this.isPlaying = false;
      return;
    }

    this.isPlaying = true;
    const pcm16 = this.audioQueue.shift()!;
    const float32 = this.pcm16ToFloat(pcm16);
    
    const buffer = this.audioContext.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    
    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    
    // Connect to both destination and analyser via playbackGain
    source.connect(this.audioContext.destination);
    if (this.playbackGain) {
      source.connect(this.playbackGain);
    }
    
    const startTime = Math.max(this.audioContext.currentTime, this.nextPlayTime);
    source.start(startTime);
    this.nextPlayTime = startTime + buffer.duration;
    
    source.onended = () => {
      this.playNextChunk();
    };
  }

  clearQueue() {
    this.audioQueue = [];
    this.nextPlayTime = this.audioContext?.currentTime || 0;
  }

  getFrequencyData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(0);
    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);
    return dataArray;
  }

  private floatToPcm16(float32Array: Float32Array): Int16Array {
    const pcm16 = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm16;
  }

  private pcm16ToFloat(pcm16Array: Int16Array): Float32Array {
    const float32 = new Float32Array(pcm16Array.length);
    for (let i = 0; i < pcm16Array.length; i++) {
      float32[i] = pcm16Array[i] / 0x8000;
    }
    return float32;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}
