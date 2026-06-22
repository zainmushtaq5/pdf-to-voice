import React, { useState, useEffect } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, Globe, SlidersHorizontal, ChevronUp, Sparkles } from 'lucide-react';

interface VoiceOption {
  name: string;
  lang: string;
  voiceURI: string;
}

interface AudioControlsProps {
  isPlaying: boolean;
  rate: number;
  pitch: number;
  currentVoiceURI: string | null;
  selectedVoice: SpeechSynthesisVoice | null;
  onPlayToggle: () => void;
  onRateChange: (rate: number) => void;
  onPitchChange: (pitch: number) => void;
  onVoiceChange: (voiceURI: string) => void;
  onSkipForward: () => void;
  onSkipBackward: () => void;
  currentProgressPercent: number;
  useHighFidelityNarrator: boolean;
  onHighFidelityToggle: (enabled: boolean) => void;
  isSynthesizing: boolean;
  ttsError: string | null;
  premiumVoice: string;
  onPremiumVoiceChange: (voice: string) => void;
}

export default function AudioControls({
  isPlaying,
  rate,
  pitch,
  currentVoiceURI,
  selectedVoice,
  onPlayToggle,
  onRateChange,
  onPitchChange,
  onVoiceChange,
  onSkipForward,
  onSkipBackward,
  currentProgressPercent,
  useHighFidelityNarrator,
  onHighFidelityToggle,
  isSynthesizing,
  ttsError,
  premiumVoice,
  onPremiumVoiceChange,
}: AudioControlsProps) {
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [showConfig, setShowConfig] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const synth = window.speechSynthesis;
    
    // Voices load asynchronously in some browsers
    const loadVoices = () => {
      let voices = synth.getVoices();
      // Filter primarily for English or clean speaking voices but keep all for localized users
      voices = voices.sort((a, b) => {
        // Boost English voices to the top for convenience
        const aEng = a.lang.startsWith('en');
        const bEng = b.lang.startsWith('en');
        if (aEng && !bEng) return -1;
        if (!aEng && bEng) return 1;
        return a.name.localeCompare(b.name);
      });
      setAvailableVoices(voices);
    };

    loadVoices();
    if (synth.onvoiceschanged !== undefined) {
      synth.onvoiceschanged = loadVoices;
    }
  }, []);

  return (
    <div className="w-full bg-white border-t border-stone-200 shadow-xl pb-6 pt-3 px-4 sm:px-6 sticky bottom-0 z-40 transition-all duration-300">
      
      {/* Progress Track */}
      <div className="w-full bg-stone-100 h-1 rounded-full mb-3 overflow-hidden relative">
        <div 
          className="bg-amber-700 h-full transition-all duration-300 rounded-full"
          style={{ width: `${Math.min(100, Math.max(0, currentProgressPercent))}%` }}
        />
      </div>

      <div className="max-w-3xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Quick Voice Overview & Config Toggle */}
        <div className="flex items-center justify-between w-full md:w-auto gap-3">
          <div className="flex flex-col text-left">
            <span className="text-[10px] uppercase font-bold tracking-wider text-stone-400">Speaker Persona</span>
            <span className="text-xs font-semibold text-stone-700 flex items-center gap-1">
              {isSynthesizing ? (
                <span className="w-3.5 h-3.5 border-2 border-amber-700 border-t-transparent rounded-full animate-spin shrink-0" />
              ) : (
                <Sparkles className="w-3 h-3 text-amber-600 shrink-0" />
              )}
              <span className="truncate max-w-[170px]">
                {isSynthesizing 
                  ? 'Synthesizing voice stream...' 
                  : useHighFidelityNarrator 
                    ? 'Broadcaster Human-Like AI' 
                    : (selectedVoice ? selectedVoice.name : 'System Narrator')}
              </span>
            </span>
          </div>
          
          <button
            id="toggle-audio-config"
            onClick={() => setShowConfig(!showConfig)}
            className={`p-2 rounded-xl border transition-all text-xs flex items-center gap-1 ${
              showConfig 
                ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold' 
                : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Voice Options</span>
          </button>
        </div>

        {/* Playback Primary Controller */}
        <div className="flex items-center gap-4">
          <button
            id="prev-track"
            onClick={onSkipBackward}
            title="Read Previous Paragraph"
            className="p-3 bg-stone-50 border border-stone-200 hover:bg-stone-100 rounded-full text-stone-700 transition-colors shadow-sm"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          <button
            id="toggle-play-state"
            onClick={onPlayToggle}
            className="p-4 bg-amber-700 hover:bg-amber-800 text-white rounded-full transition-all transform hover:scale-105 shadow-md flex items-center justify-center"
            title={isPlaying ? 'Pause Narration' : 'Start Narration'}
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-white" />
            ) : (
              <Play className="w-6 h-6 fill-white ml-0.5" />
            )}
          </button>

          <button
            id="next-track"
            onClick={onSkipForward}
            title="Skip to Next Paragraph"
            className="p-3 bg-stone-50 border border-stone-200 hover:bg-stone-100 rounded-full text-stone-700 transition-colors shadow-sm"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

        {/* Right Indicators: Speed badge */}
        <div className="hidden md:flex items-center gap-3">
          <div className="text-right flex flex-col">
            <span className="text-[10px] uppercase font-bold tracking-wider text-stone-400">Pace Rate</span>
            <span className="text-xs font-semibold text-stone-700">{rate}x Speed</span>
          </div>
        </div>

      </div>

      {/* Slide-out Speech Configurations */}
      {showConfig && (
        <div className="max-w-3xl mx-auto mt-4 pt-4 border-t border-stone-100 space-y-4 animate-fadeIn text-left">
          
          {/* Main Toggle for High Fidelity Custom Narrator */}
          <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-left">
              <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Broadcaster Human-Like AI Neural Narrator</span>
              </h4>
              <p className="text-[10px] sm:text-xs text-stone-500 leading-normal max-w-xl">
                Highly recommended for Urdu native texts and premium performance. Completely eliminates mechanical computer synthesizer sounds.
              </p>
            </div>
            
            <button
              id="toggle-hifi-voice"
              onClick={() => onHighFidelityToggle(!useHighFidelityNarrator)}
              className={`px-4 py-1.5 text-xs font-bold rounded-xl transition-all shadow-sm shrink-0 ${
                useHighFidelityNarrator
                  ? 'bg-amber-700 text-white hover:bg-amber-800'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-250 border border-stone-250'
              }`}
            >
              {useHighFidelityNarrator ? 'ON (Real Human)' : 'OFF (Robotic OS)'}
            </button>
          </div>

          {ttsError && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-xl text-xs font-medium">
              ⚠️ {ttsError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Voice selector */}
            <div className="space-y-1.5 text-left opacity-90 transition-opacity">
              {useHighFidelityNarrator ? (
                <>
                  <span className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                    <span>Premium AI Voice Assistant Speaker</span>
                  </span>
                  <select
                    id="select-premium-voice"
                    value={premiumVoice}
                    onChange={(e) => onPremiumVoiceChange(e.target.value)}
                    className="w-full text-xs bg-amber-50/40 border border-amber-200 rounded-xl px-3 py-2 text-stone-850 focus:outline-none focus:ring-1 focus:ring-amber-500 font-semibold"
                  >
                    <option value="Aoede">Aoede ✦ (Female - Melodic & Warm)</option>
                    <option value="Puck">Puck ✦ (Male - Energetic & Natural)</option>
                    <option value="Charon">Charon ✦ (Male - Relaxed Conversation)</option>
                    <option value="Kore">Kore ✦ (Female - Clear & Professional)</option>
                    <option value="Fenrir">Fenrir ✦ (Male - Deep & Slow)</option>
                  </select>
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold text-stone-700 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-stone-500" />
                    <span>System Fallback Voice (Offline reader)</span>
                  </span>
                  <select
                    id="select-speech-voice"
                    value={currentVoiceURI || ''}
                    onChange={(e) => onVoiceChange(e.target.value)}
                    className="w-full text-xs bg-stone-50 border border-stone-300 rounded-xl px-3 py-2 text-stone-850 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    {availableVoices.length === 0 ? (
                      <option value="">Default OS Narrator</option>
                    ) : (
                      availableVoices.map((voice) => (
                        <option key={voice.voiceURI} value={voice.voiceURI}>
                          {voice.name} ({voice.lang})
                        </option>
                      ))
                    )}
                  </select>
                </>
              )}
            </div>

            {/* Sizing & pitch controls */}
            <div className="grid grid-cols-2 gap-4">
              {/* Speed slider */}
              <div className="space-y-1.5 text-left">
                <span className="text-xs font-semibold text-stone-700 flex items-center justify-between">
                  <span>Speed Pace</span>
                  <span className="text-amber-700 font-bold">{rate}x</span>
                </span>
                <input
                  id="range-speed"
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={rate}
                  onChange={(e) => onRateChange(parseFloat(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              {/* Pitch slider */}
              <div className="space-y-1.5 text-left">
                <span className="text-xs font-semibold text-stone-700 flex items-center justify-between">
                  <span>Vocal Pitch (System Only)</span>
                  <span className="text-amber-700 font-bold">{pitch}x</span>
                </span>
                <input
                  id="range-pitch"
                  disabled={useHighFidelityNarrator}
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.1"
                  value={pitch}
                  onChange={(e) => onPitchChange(parseFloat(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer disabled:opacity-50"
                />
              </div>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}

function SparklesIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.813 15.904L9 21L8.188 15.904L3 15L8.188 14.096L9 9L9.813 14.096L15 15L9.813 15.904Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.071 4.929L18.5 8.5L17.929 4.929L14.357 4.357L17.929 3.786L18.5 0.214L19.071 3.786L22.643 4.357L19.071 4.929Z"
      />
    </svg>
  );
}
