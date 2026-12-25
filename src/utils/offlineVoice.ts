export const VOICE_LANG_FALLBACK_CHAIN: (string | undefined)[] = [
  'es-US',
  'es-PE',
  'es-419',
  undefined, // Device default
];

export interface ResilientSpeechOptions {
  onStart?: (langUsed: string) => void;
  onResult: (transcript: string, langUsed: string) => void;
  onError?: (errorCode: string, userMessage: string, fallbackToManual: boolean) => void;
  onEnd?: () => void;
  continuous?: boolean;
  interimResults?: boolean;
}

export interface SpeechController {
  stop: () => void;
  isSupported: boolean;
}

/**
 * Starts browser/WebView speech recognition with an offline-resilient language fallback chain
 * (es-US -> es-PE -> es-419 -> device default) so missing language packs never crash the app.
 */
export function startResilientSpeechRecognition(
  options: ResilientSpeechOptions
): SpeechController {
  if (typeof window === 'undefined') {
    options.onError?.('unsupported', 'Voz no disponible. Usa productos o ingreso manual.', true);
    return { stop: () => {}, isSupported: false };
  }

  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRecognition) {
    options.onError?.(
      'unsupported',
      'Tu navegador no soporta voz directa. Usa productos rápidos o ingreso manual.',
      true
    );
    return { stop: () => {}, isSupported: false };
  }

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  let activeInstance: any = null;
  let stoppedByUser = false;
  let gotResult = false;
  let attemptIndex = 0;

  const tryStart = () => {
    if (stoppedByUser) return;
    if (attemptIndex >= VOICE_LANG_FALLBACK_CHAIN.length) {
      options.onError?.(
        'no-pack',
        isOffline
          ? 'Sin voz offline disponible. Usa productos rápidos o escribe el monto.'
          : 'No se pudo iniciar el dictado. Usa productos rápidos o escribe manualmente.',
        true
      );
      return;
    }

    const lang = VOICE_LANG_FALLBACK_CHAIN[attemptIndex];
    const langLabel = lang || 'predeterminado';

    try {
      const recognition = new SpeechRecognition();
      if (lang) {
        recognition.lang = lang;
      }
      recognition.continuous = Boolean(options.continuous);
      recognition.interimResults = Boolean(options.interimResults);
      recognition.maxAlternatives = 1;

      let retryTriggered = false;

      recognition.onstart = () => {
        options.onStart?.(langLabel);
      };

      recognition.onresult = (event: any) => {
        const results = event?.results;
        if (!results || results.length === 0) return;
        const last = results[results.length - 1];
        const transcript = String(last?.[0]?.transcript || '').trim();
        if (transcript) {
          gotResult = true;
          options.onResult(transcript, langLabel);
        }
      };

      recognition.onerror = (event: any) => {
        const err = String(event?.error || 'unknown');
        if (stoppedByUser) return;

        // Errors related to missing language pack or offline network -> try next fallback language
        if (
          err === 'language-not-supported' ||
          err === 'service-not-allowed' ||
          (isOffline && (err === 'network' || err === 'aborted'))
        ) {
          if (attemptIndex + 1 < VOICE_LANG_FALLBACK_CHAIN.length) {
            retryTriggered = true;
            attemptIndex++;
            try {
              recognition.abort();
            } catch {}
            setTimeout(tryStart, 120);
            return;
          }
        }

        const msgMap: Record<string, string> = {
          'no-speech': 'No se detectó voz. Toca el micrófono o usa productos rápidos.',
          'not-allowed': 'Permiso de micrófono denegado. Actívalo en ajustes o usa ingreso manual.',
          network: isOffline
            ? 'Sin internet: descarga el paquete de voz español en Ajustes de Android o usa productos.'
            : 'Sin conexión para voz. Usa productos rápidos o ingreso manual.',
          'language-not-supported':
            'Paquete de idioma no instalado. Descarga Español offline o usa ingreso manual.',
        };

        options.onError?.(
          err,
          msgMap[err] || 'No se pudo capturar la voz. Usa productos rápidos o ingreso manual.',
          err === 'network' || err === 'not-allowed' || err === 'language-not-supported' || err === 'service-not-allowed'
        );
      };

      recognition.onend = () => {
        if (!retryTriggered) {
          if (!gotResult && !stoppedByUser) {
            options.onEnd?.();
          } else {
            options.onEnd?.();
          }
        }
      };

      activeInstance = recognition;
      recognition.start();
    } catch {
      attemptIndex++;
      setTimeout(tryStart, 100);
    }
  };

  tryStart();

  return {
    isSupported: true,
    stop: () => {
      stoppedByUser = true;
      if (activeInstance) {
        try {
          activeInstance.stop();
        } catch {}
      }
    },
  };
}

export function openDeviceVoiceSettings(): boolean {
  if (typeof window === 'undefined') return false;
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  if (isAndroid) {
    try {
      // Android intent URI to open voice input / TTS settings safely without blocking
      const a = document.createElement('a');
      a.href = 'intent:#Intent;action=android.settings.VOICE_INPUT_SETTINGS;end';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
