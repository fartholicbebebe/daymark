// Native Russian Web Speech API helper for instant hands-free voice task capture

export interface VoiceSession {
  stop: () => void;
}

export function isVoiceSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startRussianVoiceCapture(callbacks: {
  onTranscript: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (msg: string) => void;
}): VoiceSession | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    callbacks.onError('Голосовой ввод поддерживается в Chrome, Edge и Safari');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = 'ru-RU';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event: any) => {
    let combined = '';
    let finalFlag = false;
    for (let i = 0; i < event.results.length; i += 1) {
      combined += event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) finalFlag = true;
    }
    callbacks.onTranscript(combined.trim(), finalFlag);
  };

  recognition.onerror = (ev: any) => {
    const err = ev?.error === 'not-allowed'
      ? 'Доступ к микрофону запрещён в браузере'
      : ev?.error === 'no-speech'
      ? 'Речь не распознана — попробуйте сказать чуть громче'
      : 'Не удалось запустить голосовой ввод';
    callbacks.onError(err);
  };

  recognition.onend = () => callbacks.onEnd();

  try {
    recognition.start();
  } catch {
    callbacks.onError('Микрофон уже используется');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {}
    },
  };
}
