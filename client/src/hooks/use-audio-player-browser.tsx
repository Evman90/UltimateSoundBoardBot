import { useState, useRef, useCallback } from 'react';
import { browserStorage } from '@/lib/browser-storage';

// Global callbacks for voice recognition coordination
let onAudioStartCallback: (() => void) | null = null;
let onAudioEndCallback: (() => void) | null = null;

export function setAudioPlaybackCallbacks(
  onStart: (() => void) | null,
  onEnd: (() => void) | null
) {
  onAudioStartCallback = onStart;
  onAudioEndCallback = onEnd;
}

export function useAudioPlayerBrowser() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const currentAudio = useRef<HTMLAudioElement | null>(null);

  const playSound = useCallback(async (filename: string) => {
    try {
      // Stop any currently playing audio
      if (currentAudio.current) {
        currentAudio.current.pause();
        currentAudio.current.currentTime = 0;
      }

      // Get audio blob from browser storage
      const audioBlob = await browserStorage.getAudioBlob(filename);
      if (!audioBlob) {
        console.error('Audio file not found:', filename);
        return;
      }

      // Create audio element
      const audio = new Audio();
      audio.volume = volume;
      
      // Create object URL for the blob
      const audioUrl = URL.createObjectURL(audioBlob);
      audio.src = audioUrl;
      
      // Set up event listeners
      audio.addEventListener('loadeddata', () => {
        setIsPlaying(true);
        // Notify voice recognition that audio is starting
        if (onAudioStartCallback) {
          onAudioStartCallback();
        }
        audio.play().catch(console.error);
      });

      audio.addEventListener('ended', () => {
        setIsPlaying(false);
        URL.revokeObjectURL(audioUrl);
        currentAudio.current = null;
        // Notify voice recognition that audio has ended
        if (onAudioEndCallback) {
          onAudioEndCallback();
        }
      });

      audio.addEventListener('error', (e) => {
        console.error('Audio playback error:', e);
        setIsPlaying(false);
        URL.revokeObjectURL(audioUrl);
        currentAudio.current = null;
        // Notify voice recognition that audio has ended (even on error)
        if (onAudioEndCallback) {
          onAudioEndCallback();
        }
      });

      currentAudio.current = audio;
    } catch (error) {
      console.error('Error playing sound:', error);
      setIsPlaying(false);
    }
  }, [volume]);

  const stopSound = useCallback(() => {
    if (currentAudio.current) {
      currentAudio.current.pause();
      currentAudio.current.currentTime = 0;
      setIsPlaying(false);
      // Notify voice recognition that audio has stopped
      if (onAudioEndCallback) {
        onAudioEndCallback();
      }
    }
  }, []);

  const changeVolume = useCallback((newVolume: number) => {
    setVolume(newVolume);
    if (currentAudio.current) {
      currentAudio.current.volume = newVolume;
    }
  }, []);

  return {
    isPlaying,
    volume,
    playSound,
    stopSound,
    changeVolume,
  };
}