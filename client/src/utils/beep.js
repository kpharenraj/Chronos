let audioContext;

function getAudioContext() {
  if (typeof window === 'undefined') {
    return null;
  }

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    return null;
  }
  audioContext ||= new AudioContextConstructor();
  return audioContext;
}

export function primeAudio() {
  const context = getAudioContext();
  if (context?.state === 'suspended') {
    void context.resume().catch((error) => {
      console.warn('Audio could not be enabled', error);
    });
  }
}

export function playBeep() {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  const playTone = () => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startTime = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.16, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.24);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.25);
  };

  if (context.state === 'suspended') {
    void context.resume().then(playTone).catch((error) => {
      console.warn('Beep could not be played', error);
    });
    return;
  }
  playTone();
}
