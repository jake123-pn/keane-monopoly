export interface VoiceCallbacks {
  onSignal: (toPeerId: string, signal: unknown) => void;
  onVoiceState: (micOn: boolean, speaking: boolean) => void;
  onRemoteSpeaking?: (peerId: string, speaking: boolean) => void;
  onError: (message: string) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

/**
 * Manages live peer-to-peer WebRTC microphone voice chat for players in the
 * same online room, with real Web Audio speaking detection.
 */
export class VoiceChatManager {
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private localStream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private audioCtx: AudioContext | null = null;
  private speakTimer: number | null = null;
  private lastSpeaking = false;
  private micEnabled = false;
  private callbacks: VoiceCallbacks;

  constructor(callbacks: VoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public isMicOn(): boolean {
    return this.micEnabled;
  }

  public async enableMic(): Promise<boolean> {
    if (this.localStream) {
      this.setTrackEnabled(true);
      return true;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      this.callbacks.onError('Microphone is not supported in this browser.');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.micEnabled = true;

      // Attach local audio tracks to any existing peer connections
      for (const [peerId, pc] of this.peers.entries()) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.callbacks.onSignal(peerId, { sdp: pc.localDescription });
      }

      this.startSpeakingMonitor(stream);
      this.callbacks.onVoiceState(true, false);
      return true;
    } catch {
      this.callbacks.onError(
        'Microphone access was blocked. Allow microphone permission to talk with friends.'
      );
      return false;
    }
  }

  public disableMic(): void {
    this.setTrackEnabled(false);
    this.lastSpeaking = false;
    this.callbacks.onVoiceState(false, false);
  }

  public async toggleMic(): Promise<boolean> {
    if (this.micEnabled) {
      this.disableMic();
      return false;
    }
    return this.enableMic();
  }

  private setTrackEnabled(enabled: boolean): void {
    this.micEnabled = enabled;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = enabled;
      });
    }
  }

  private startSpeakingMonitor(stream: MediaStream): void {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      this.audioCtx = new Ctx();
      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      this.speakTimer = window.setInterval(() => {
        if (!this.analyser || !this.micEnabled) {
          if (this.lastSpeaking) {
            this.lastSpeaking = false;
            this.callbacks.onVoiceState(this.micEnabled, false);
          }
          return;
        }
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const speaking = avg > 16;
        if (speaking !== this.lastSpeaking) {
          this.lastSpeaking = speaking;
          this.callbacks.onVoiceState(this.micEnabled, speaking);
        }
      }, 180);
    } catch {
      // Speaking indicator is optional enhancement
    }
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.callbacks.onSignal(peerId, { candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      let audio = this.audioElements.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        this.audioElements.set(peerId, audio);
      }
      audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      audio.play().catch(() => {});
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  public async connectToPeers(peerIds: string[], myPeerId: string): Promise<void> {
    const keep = new Set(peerIds.filter((id) => id !== myPeerId));
    // Cleanup removed peers
    for (const pid of Array.from(this.peers.keys())) {
      if (!keep.has(pid)) {
        this.removePeer(pid);
      }
    }
    // Initiate offers deterministically where myPeerId > targetId
    for (const pid of keep) {
      if (!this.peers.has(pid)) {
        const pc = this.getOrCreatePeer(pid);
        if (myPeerId > pid && this.localStream) {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            this.callbacks.onSignal(pid, { sdp: pc.localDescription });
          } catch {
            // Retry on next signal/toggle
          }
        }
      }
    }
  }

  public async handleSignal(fromPeerId: string, signal: unknown): Promise<void> {
    const data = signal as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    if (!data || typeof data !== 'object') return;
    const pc = this.getOrCreatePeer(fromPeerId);

    try {
      if (data.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        if (data.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.callbacks.onSignal(fromPeerId, { sdp: pc.localDescription });
        }
      } else if (data.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    } catch {
      // Ignore stale ICE/SDP races
    }
  }

  public removePeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const audio = this.audioElements.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      this.audioElements.delete(peerId);
    }
  }

  public dispose(): void {
    if (this.speakTimer !== null) {
      window.clearInterval(this.speakTimer);
      this.speakTimer = null;
    }
    for (const pid of Array.from(this.peers.keys())) {
      this.removePeer(pid);
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.micEnabled = false;
  }
}
