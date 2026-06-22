import React, { useState, useEffect, useRef } from 'react';
import { Book, PlaybackState } from './types';
import BookUpload from './components/BookUpload';
import ReaderView from './components/ReaderView';
import AudioControls from './components/AudioControls';
import AICompanion from './components/AICompanion';
import { BookOpen, FolderOpen, PanelLeftClose, Settings2, Sparkles, LogOut, ChevronRight, Sliders, Moon, Sun, ChevronLeft } from 'lucide-react';

export default function App() {
  // Books & Navigation lists
  const [loadedBooks, setLoadedBooks] = useState<Book[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState<number>(0);

  // Audio Playback states
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [rate, setRate] = useState<number>(1.0);
  const [pitch, setPitch] = useState<number>(1.0);
  const [currentVoiceURI, setCurrentVoiceURI] = useState<string | null>(null);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);

  // High-Fidelity Human Narrator configurations
  const [useHighFidelityNarrator, setUseHighFidelityNarrator] = useState<boolean>(true);
  const [premiumVoice, setPremiumVoice] = useState<string>('Aoede');
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadCacheRef = useRef<Map<string, string>>(new Map());

  // AI Companion interaction states (Highlights)
  const [highlightedWord, setHighlightedWord] = useState<string>('');
  const [highlightedParagraphContext, setHighlightedParagraphContext] = useState<string>('');

  // Reader GUI configurations (Warm default presets)
  const [theme, setTheme] = useState<'sepia' | 'paper' | 'midnight' | 'forest'>('sepia');
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg' | 'xl' | '2xl'>('base');
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans' | 'mono'>('serif');
  const [showPreferencesMenu, setShowPreferencesMenu] = useState<boolean>(false);
  const [showCatalog, setShowCatalog] = useState<boolean>(false);

  // Ref tracking current spoken utterance to prevent stale loops
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Load books Cache from localStorage on startup
  useEffect(() => {
    const saved = localStorage.getItem('voice_books_registry');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Book[];
        setLoadedBooks(parsed);
        if (parsed.length > 0) {
          // auto-set the last modified one
          const sorted = [...parsed].sort((a, b) => b.addedAt - a.addedAt);
          loadBookSession(sorted[0]);
        }
      } catch (e) {
        console.error('Failed to parse cached local registry', e);
      }
    }
  }, []);

  // Persist books to localStorage when altered
  const saveBooksRegistry = (booksList: Book[]) => {
    setLoadedBooks(booksList);
    localStorage.setItem('voice_books_registry', JSON.stringify(booksList));
  };

  const loadBookSession = (book: Book) => {
    setSelectedBook(book);
    
    // Retrieve progress pointers
    const savedProgress = localStorage.getItem(`read_progress_${book.id}`);
    if (savedProgress) {
      try {
        const { chId, pIdx } = JSON.parse(savedProgress);
        // check if chapter exists in book
        if (book.chapters.some(ch => ch.id === chId)) {
          setActiveChapterId(chId);
          setActiveParagraphIndex(pIdx);
          return;
        }
      } catch (e) {
        console.error(e);
      }
    }

    // Default to first indices
    if (book.chapters.length > 0) {
      setActiveChapterId(book.chapters[0].id);
      setActiveParagraphIndex(0);
    } else {
      setActiveChapterId(null);
      setActiveParagraphIndex(0);
    }
  };

  // Track progress saving in effects
  useEffect(() => {
    if (selectedBook && activeChapterId !== null) {
      localStorage.setItem(
        `read_progress_${selectedBook.id}`,
        JSON.stringify({ chId: activeChapterId, pIdx: activeParagraphIndex })
      );
    }
  }, [selectedBook, activeChapterId, activeParagraphIndex]);

  // Hook into browser Speech synthesis voices asynchronously
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    
    const updateVoicePointer = () => {
      const voices = synth.getVoices();
      if (currentVoiceURI) {
        const voice = voices.find(v => v.voiceURI === currentVoiceURI);
        if (voice) setSelectedVoice(voice);
      } else {
        // Fallback to highest quality local language voice for proper pronunciation
        const preferred = voices.find(v => v.lang.startsWith('ur')) || 
                          voices.find(v => v.lang.startsWith('hi')) || 
                          voices.find(v => v.lang.startsWith('ar')) ||
                          voices.find(v => v.lang.startsWith('en')) || 
                          voices[0] || null;
        if (preferred) {
          setCurrentVoiceURI(preferred.voiceURI);
          setSelectedVoice(preferred);
        }
      }
    };

    updateVoicePointer();
    if (synth.onvoiceschanged !== undefined) {
      synth.onvoiceschanged = updateVoicePointer;
    }
  }, [currentVoiceURI]);

  // Get current sentence block tokens inside chapter contents dynamically
  const paragraphs = React.useMemo(() => {
    if (!selectedBook || !activeChapterId) return [];
    const chapter = selectedBook.chapters.find(ch => ch.id === activeChapterId) || selectedBook.chapters[0];
    if (!chapter) return [];
    
    const rawParagraphs = chapter.content
      .split(/\n\s*\n+/)
      .map(p => p.trim())
      .filter(Boolean);

    // Merge short paragraphs together to keep the narrative voice continuous, warm/natural, 
    // and prevent hitting API rate limits. Target density: ~800 to 1500 characters per reading block.
    const merged: string[] = [];
    let currentBlock = "";

    for (const p of rawParagraphs) {
      if (!currentBlock) {
        currentBlock = p;
      } else {
        const cleanBlockCurrent = currentBlock.replace(/<[^>]*>/g, '');
        if (cleanBlockCurrent.length < 3500) {
          currentBlock += "\n\n" + p;
        } else {
          merged.push(currentBlock);
          currentBlock = p;
        }
      }
    }
    if (currentBlock) {
      merged.push(currentBlock);
    }
    return merged;
  }, [selectedBook, activeChapterId]);

  // Background Preloader for the subsequent paragraph (Paragraph idx + 1)
  useEffect(() => {
    if (!selectedBook || !activeChapterId || !useHighFidelityNarrator || !isPlaying) return;
    
    // Check if there is a next paragraph to pre-synthesize
    const nextIdx = activeParagraphIndex + 1;
    if (nextIdx >= paragraphs.length) return;
    
    const nextText = paragraphs[nextIdx];
    if (!nextText) return;

    // Clean text representations of HTML entities
    const cleanNextText = nextText
      .replace(/<[^>]*>/g, '') // remove tags
      .replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'")
      .replace(/&ldquo;/g, '"')
      .replace(/&rdquo;/g, '"')
      .trim();

    if (!cleanNextText) return;

    const isUrdu = /[\u0600-\u06FF]/.test(cleanNextText);
    const cacheKey = `${activeChapterId}_${nextIdx}_${premiumVoice}`;
    
    // If already preloaded, skip!
    if (preloadCacheRef.current.has(cacheKey)) return;

    // Start background prefetch
    const payload = {
      text: cleanNextText,
      lang: isUrdu ? 'ur' : 'en',
      voice: premiumVoice
    };

    console.log(`[Preloader] Prefetching next audio chunk ${nextIdx}...`);
    fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!res.ok) return;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        preloadCacheRef.current.set(cacheKey, url);
        console.log(`[Preloader Success] Cached audio chunk index ${nextIdx}`);
      })
      .catch(err => {
        console.warn('Preloader prefetch failed:', err);
      });
  }, [activeParagraphIndex, activeChapterId, useHighFidelityNarrator, isPlaying, paragraphs, premiumVoice]);

  // Handle active speech trigger controller
  useEffect(() => {
    // 1. Terminate native synthesis
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    
    // 2. Terminate previous custom audio stream
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }

    if (!isPlaying || paragraphs.length === 0) return;

    const speechText = paragraphs[activeParagraphIndex];
    if (!speechText) {
      setIsPlaying(false);
      return;
    }

    // Clean text representations of HTML entities
    const cleanText = speechText
      .replace(/<[^>]*>/g, '') // remove tags
      .replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'")
      .replace(/&ldquo;/g, '"')
      .replace(/&rdquo;/g, '"')
      .trim();

    const isUrdu = /[\u0600-\u06FF]/.test(cleanText);

    // Common next chapter/paragraph pointer step trigger logic
    const navigateNext = () => {
      if (activeParagraphIndex < paragraphs.length - 1) {
        setActiveParagraphIndex(prev => prev + 1);
      } else {
        const currentChapterIndex = selectedBook!.chapters.findIndex(c => c.id === activeChapterId);
        if (currentChapterIndex < selectedBook!.chapters.length - 1) {
          const nextCh = selectedBook!.chapters[currentChapterIndex + 1];
          setActiveChapterId(nextCh.id);
          setActiveParagraphIndex(0);
        } else {
          setIsPlaying(false);
        }
      }
    };

    let active = true;

    function speakNative() {
      if (!active) return;
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utteranceRef.current = utterance;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.onend = () => {
        if (active) navigateNext();
      };
      utterance.onerror = () => {
        if (active) setIsPlaying(false);
      };
      synth.speak(utterance);
    }

    if (useHighFidelityNarrator) {
      setTtsError(null);
      const cacheKey = `${activeChapterId}_${activeParagraphIndex}_${premiumVoice}`;
      const cachedUrl = preloadCacheRef.current.get(cacheKey);

      if (cachedUrl) {
        // Cached chunk hit: Instant play with zero latency!
        console.log(`[Cache Hit] Playing index ${activeParagraphIndex} instantly`);
        setIsSynthesizing(false);
        const audio = new Audio(cachedUrl);
        audioRef.current = audio;
        audio.playbackRate = rate;

        audio.onended = () => {
          if (active) {
            navigateNext();
          }
        };

        audio.onerror = (e) => {
          console.error('Cached Audio playback error:', e);
          if (active) {
            setTtsError("Audio playback error. Resetting to backup voice.");
            speakNative();
          }
        };

        audio.play().catch(err => {
          console.warn('Cached play aborted:', err);
          if (active) {
            speakNative();
          }
        });
      } else {
        // Cache miss: Generate audio in foreground
        setIsSynthesizing(true);
        const payload = {
          text: cleanText,
          lang: isUrdu ? 'ur' : 'en',
          voice: premiumVoice
        };

        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(async res => {
            if (!active) return;
            if (!res.ok) {
              const errBody = await res.json().catch(() => ({}));
              throw new Error(errBody.error || `HTTP ${res.status}`);
            }
            const blob = await res.blob();
            if (!active) return;

            const url = URL.createObjectURL(blob);
            preloadCacheRef.current.set(cacheKey, url); // Save for rewind transitions
            
            const audio = new Audio(url);
            audioRef.current = audio;
            audio.playbackRate = rate;
            setIsSynthesizing(false);

            audio.onended = () => {
              if (active) {
                navigateNext();
              }
            };

            audio.onerror = (e) => {
              console.error('Narrator audio loading failed:', e);
              if (active) {
                setTtsError("Audio stream play error. Defaulting to System narrator.");
                setIsSynthesizing(false);
                speakNative();
              }
            };

            audio.play().catch(err => {
              console.warn('Audio play blocked or aborted:', err);
              if (active) {
                speakNative();
              }
            });
          })
          .catch(err => {
            console.error('High-Fidelity narration fetch error:', err);
            if (active) {
              setIsSynthesizing(false);
              setTtsError("Failed to fetch custom human narration stream. Using standard reader.");
              speakNative();
            }
          });
      }

      return () => {
        active = false;
        setIsSynthesizing(false);
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = '';
          audioRef.current = null;
        }
      };
    } else {
      // Offline system speaker mode
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utteranceRef.current = utterance;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.onend = navigateNext;
      utterance.onerror = () => setIsPlaying(false);

      synth.speak(utterance);

      return () => {
        synth.cancel();
      };
    }
  }, [activeParagraphIndex, activeChapterId, isPlaying, selectedVoice, rate, pitch, paragraphs, useHighFidelityNarrator]);

  // Play controls
  const handlePlayToggle = () => {
    setIsPlaying(!isPlaying);
  };

  const handleSkipForward = () => {
    if (activeParagraphIndex < paragraphs.length - 1) {
      setActiveParagraphIndex(prev => prev + 1);
    } else {
      // jump chapter
      const nextIdx = selectedBook!.chapters.findIndex(c => c.id === activeChapterId) + 1;
      if (nextIdx < selectedBook!.chapters.length) {
        setActiveChapterId(selectedBook!.chapters[nextIdx].id);
        setActiveParagraphIndex(0);
      }
    }
  };

  const handleSkipBackward = () => {
    if (activeParagraphIndex > 0) {
      setActiveParagraphIndex(prev => prev - 1);
    } else {
      // jump back chapter
      const prevIdx = selectedBook!.chapters.findIndex(c => c.id === activeChapterId) - 1;
      if (prevIdx >= 0) {
        setActiveChapterId(selectedBook!.chapters[prevIdx].id);
        const prevCh = selectedBook!.chapters[prevIdx];
        const prevChParagraphs = prevCh.content.split(/\n\s*\n+/).map(p => p.trim()).filter(Boolean);
        setActiveParagraphIndex(Math.max(0, prevChParagraphs.length - 1));
      }
    }
  };

  const handleVoiceChange = (voiceURI: string) => {
    setCurrentVoiceURI(voiceURI);
    const synth = window.speechSynthesis;
    const voice = synth.getVoices().find(v => v.voiceURI === voiceURI);
    if (voice) {
      setSelectedVoice(voice);
    }
  };

  // Upload callback: registers book in list & sets state
  const handleBookLoaded = (newBook: Book) => {
    const updated = [newBook, ...loadedBooks.filter(b => b.id !== newBook.id)];
    saveBooksRegistry(updated);
    loadBookSession(newBook);
    setShowCatalog(false);
  };

  const handleRemoveBook = (bookId: string) => {
    const updated = loadedBooks.filter(b => b.id !== bookId);
    saveBooksRegistry(updated);
    if (selectedBook?.id === bookId) {
      if (updated.length > 0) {
        loadBookSession(updated[0]);
      } else {
        setSelectedBook(null);
        setActiveChapterId(null);
        setActiveParagraphIndex(0);
      }
    }
  };

  // Highlight actions
  const handleExplainTextSelection = (wordText: string, contextText: string) => {
    setHighlightedWord(wordText);
    setHighlightedParagraphContext(contextText);
  };

  const pbPercent = paragraphs.length > 0 ? (activeParagraphIndex / paragraphs.length) * 100 : 0;

  // Toggle app global preview theme classes
  const appBgClasses = {
    sepia: 'bg-[#f4e6cf]',
    paper: 'bg-stone-100',
    midnight: 'bg-zinc-950',
    forest: 'bg-[#0f1b14]'
  };

  return (
    <div className={`min-h-screen flex flex-col transition-all duration-300 ${appBgClasses[theme]}`}>
      
      {/* Mobile-friendly Header bar */}
      <header className="px-4 py-3 bg-white border-b border-stone-200/95 shadow-sm sticky top-0 z-35 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-amber-700" />
          <span className="font-extrabold text-sm sm:text-base tracking-tight text-stone-900 font-sans">
            AI Voice Book Reader
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="toggle-catalog-visibility"
            onClick={() => setShowCatalog(!showCatalog)}
            className="p-2 sm:px-3.5 sm:py-2 text-xs bg-stone-900 text-stone-50 border border-stone-800 rounded-xl font-semibold hover:bg-stone-800 transition-all flex items-center gap-1.5 shadow-sm"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">My Library</span>
          </button>

          <button
            id="toggle-pfs-visibility"
            onClick={() => setShowPreferencesMenu(!showPreferencesMenu)}
            title="E-Reader Preferences"
            className={`p-2 rounded-xl border transition-all ${
              showPreferencesMenu 
                ? 'bg-amber-50 border-amber-300 text-amber-800' 
                : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Core Body */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 md:py-8 flex flex-col lg:flex-row gap-6">
        
        {/* Left Side: Catalog of books or upload if no active book */}
        {showCatalog ? (
          <div className="w-full max-w-2xl mx-auto bg-white border border-stone-200 rounded-2xl p-6 shadow-md animate-scaleUp">
            <div className="flex items-center justify-between mb-4 border-b border-stone-100 pb-3">
              <h3 className="text-base font-bold text-stone-900">Book Registry Hub</h3>
              <button
                onClick={() => setShowCatalog(false)}
                className="text-xs text-stone-500 hover:text-stone-800 font-semibold"
              >
                Close Catalog
              </button>
            </div>

            {/* Upload form always available at catalog */}
            <BookUpload onBookLoaded={handleBookLoaded} />

            {loadedBooks.length > 0 && (
              <div className="mt-8 pt-4 border-t border-stone-100 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">Pasted & Uploaded Story Books</h4>
                <div className="divide-y divide-stone-100">
                  {loadedBooks.map((b) => (
                    <div key={b.id} className="py-3 flex items-center justify-between gap-2">
                      <button
                        onClick={() => {
                          loadBookSession(b);
                          setShowCatalog(false);
                        }}
                        className="flex-1 text-left hover:text-amber-800 transition-colors"
                      >
                        <h5 className="font-semibold text-xs text-stone-900">{b.title}</h5>
                        <p className="text-[10px] text-stone-500 mt-0.5">
                          {b.chapters.length} Chapters / Parts &bull; {b.fileType.toUpperCase()}
                        </p>
                      </button>

                      <button
                        onClick={() => handleRemoveBook(b.id)}
                        className="p-1 px-2.5 bg-red-50 text-red-700 font-semibold text-[10px] rounded-lg border border-red-200 hover:bg-red-100 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : !selectedBook ? (
          <div className="w-full flex justify-center py-6">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm w-full max-w-2xl">
              <BookUpload onBookLoaded={handleBookLoaded} />
            </div>
          </div>
        ) : (
          /* Reader & Companion Dual Panel Layout */
          <div className="flex-1 flex flex-col lg:flex-row gap-6">
            
            {/* Column 1: Config rails + Book reader content */}
            <div className="flex-1 space-y-4">
              
              {/* E-Reader formatting options bar */}
              {showPreferencesMenu && (
                <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-sm text-left grid grid-cols-1 sm:grid-cols-3 gap-4 animate-slideDown">
                  
                  {/* Visual theme options */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-stone-600 block">Palette Scheme</span>
                    <div className="flex items-center gap-1.5">
                      {(['sepia', 'paper', 'midnight', 'forest'] as const).map((t) => (
                        <button
                          key={t}
                          onClick={() => setTheme(t)}
                          className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all ${
                            t === 'sepia' ? 'bg-[#faf0df]' : t === 'paper' ? 'bg-[#faf9f6]' : t === 'midnight' ? 'bg-[#18181b]' : 'bg-[#14231b]'
                          } ${theme === t ? 'ring-2 ring-amber-700 scale-105' : 'border-stone-300'}`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Font Sizing */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-stone-600 block">Font Sizing</span>
                    <div className="flex items-center gap-1">
                      {(['sm', 'base', 'lg', 'xl'] as const).map((size) => (
                        <button
                          key={size}
                          onClick={() => setFontSize(size)}
                          className={`px-2.5 py-1 text-xs border rounded-lg hover:bg-stone-50 transition-colors uppercase font-mono ${
                            fontSize === size 
                              ? 'bg-stone-900 text-stone-50 border-stone-800' 
                              : 'bg-white text-stone-700 border-stone-200'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Fonts family selection */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-stone-600 block">Font Family</span>
                    <div className="flex items-center gap-1">
                      {(['serif', 'sans'] as const).map((font) => (
                        <button
                          key={font}
                          onClick={() => setFontFamily(font)}
                          className={`px-3 py-1 text-xs border rounded-lg hover:bg-stone-50 transition-colors capitalize ${
                            fontFamily === font 
                              ? 'bg-stone-900 text-stone-50 border-stone-800' 
                              : 'bg-white text-stone-700 border-stone-200'
                          }`}
                        >
                          {font}
                        </button>
                      ))}
                    </div>
                  </div>

                </div>
              )}

              {/* Dynamic Chapter outline navigation bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-300/40 pb-3">
                <div className="flex items-center gap-2.5">
                  <button
                    id="back-to-uploader"
                    onClick={() => {
                      setIsPlaying(false);
                      if (typeof window !== 'undefined' && window.speechSynthesis) {
                        window.speechSynthesis.cancel();
                      }
                      if (audioRef.current) {
                        audioRef.current.pause();
                        audioRef.current.src = '';
                      }
                      setSelectedBook(null);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-500/10 border border-amber-500/20 rounded-xl hover:bg-amber-500/20 active:scale-95 transition-all shadow-sm"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Upload New Book</span>
                  </button>

                  <div className="h-4 w-[1px] bg-stone-300 shrink-0" />

                  <span className="font-semibold text-stone-700 text-xs">
                    Reading: <strong className="text-stone-900 font-extrabold truncate max-w-[200px] sm:max-w-xs inline-block align-middle">{selectedBook.title}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-stone-500 hidden md:inline">Current Chapter:</span>
                  <select
                    id="select-active-chapter"
                    value={activeChapterId || ''}
                    onChange={(e) => {
                      setActiveChapterId(e.target.value);
                      setActiveParagraphIndex(0);
                    }}
                    className="text-xs py-1.5 px-3 border border-stone-200 rounded-xl bg-white text-stone-850 font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500 shadow-sm"
                  >
                    {selectedBook.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Central E-book visual workspace */}
              <ReaderView
                book={selectedBook}
                activeChapterId={activeChapterId || selectedBook.chapters[0]?.id}
                activeParagraphIndex={activeParagraphIndex}
                onParagraphSelect={(idx) => {
                  setActiveParagraphIndex(idx);
                }}
                onExplainRequest={handleExplainTextSelection}
                theme={theme}
                fontSize={fontSize}
                fontFamily={fontFamily}
              />
            </div>

            {/* Column 2: Side AI Companion (Tabs summary, dictionary definitions, book dialog) */}
            <div className="w-full lg:w-[350px] shrink-0">
              <AICompanion
                book={selectedBook}
                activeChapterId={activeChapterId || selectedBook.chapters[0]?.id}
                activeParagraphIndex={activeParagraphIndex}
                highlightedWord={highlightedWord}
                highlightedParagraphContext={highlightedParagraphContext}
                onClearHighlight={() => {
                  setHighlightedWord('');
                  setHighlightedParagraphContext('');
                }}
              />
            </div>

          </div>
        )}

      </main>

      {/* Floating Sticky Media Bar at bottom of screen when book loaded */}
      {selectedBook && activeChapterId !== null && (
        <AudioControls
          isPlaying={isPlaying}
          rate={rate}
          pitch={pitch}
          currentVoiceURI={currentVoiceURI}
          selectedVoice={selectedVoice}
          onPlayToggle={handlePlayToggle}
          onRateChange={setRate}
          onPitchChange={setPitch}
          onVoiceChange={handleVoiceChange}
          onSkipForward={handleSkipForward}
          onSkipBackward={handleSkipBackward}
          currentProgressPercent={pbPercent}
          useHighFidelityNarrator={useHighFidelityNarrator}
          onHighFidelityToggle={setUseHighFidelityNarrator}
          isSynthesizing={isSynthesizing}
          ttsError={ttsError}
          premiumVoice={premiumVoice}
          onPremiumVoiceChange={setPremiumVoice}
        />
      )}

    </div>
  );
}
