import React, { useState, useEffect, useRef } from 'react';
import { Book, Chapter } from '../types';
import { Sparkles, MessageSquare, BookOpen, Scaling, FileText, Type } from 'lucide-react';

interface ReaderViewProps {
  book: Book;
  activeChapterId: string;
  activeParagraphIndex: number;
  onParagraphSelect: (index: number) => void;
  onExplainRequest: (selectedText: string, paragraphContext: string) => void;
  theme: 'sepia' | 'paper' | 'midnight' | 'forest';
  fontSize: 'sm' | 'base' | 'lg' | 'xl' | '2xl';
  fontFamily: 'serif' | 'sans' | 'mono';
}

export default function ReaderView({
  book,
  activeChapterId,
  activeParagraphIndex,
  onParagraphSelect,
  onExplainRequest,
  theme,
  fontSize,
  fontFamily,
}: ReaderViewProps) {
  const currentChapter = book.chapters.find((ch) => ch.id === activeChapterId) || book.chapters[0];
  const containerRef = useRef<HTMLDivElement>(null);
  const paragraphRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [selectedText, setSelectedText] = useState('');
  const [activeExplainContext, setActiveExplainContext] = useState('');
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);

  // Split chapter content into logical paragraphs
  const paragraphs = React.useMemo(() => {
    if (!currentChapter) return [];
    const rawParagraphs = currentChapter.content
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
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
  }, [currentChapter]);

  // Sync paragraph refs array size of active contents
  useEffect(() => {
    paragraphRefs.current = paragraphRefs.current.slice(0, paragraphs.length);
  }, [paragraphs]);

  // Auto scroll current spoken paragraph into center of screen
  useEffect(() => {
    const activeEl = paragraphRefs.current[activeParagraphIndex];
    if (activeEl) {
      activeEl.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeParagraphIndex]);

  // Detect user highlighted text context for floating context actions
  const handleTextSelection = () => {
    const selection = window.getSelection();
    if (!selection) return;

    const text = selection.toString().trim();
    if (text.length > 1 && text.length < 500) {
      setSelectedText(text);

      // Locate paragraph containing the selection for contextual query proxying
      let context = '';
      if (paragraphs[activeParagraphIndex]) {
        context = paragraphs[activeParagraphIndex];
      } else {
        context = paragraphs.find(p => p.includes(text)) || '';
      }
      setActiveExplainContext(context);

      // Position action bubble near cursor or selection
      try {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        setCoords({
          x: rect.left + window.scrollX + rect.width / 2,
          y: rect.top + window.scrollY - 44,
        });
      } catch (e) {
        setCoords(null);
      }
    } else {
      setSelectedText('');
      setCoords(null);
    }
  };

  useEffect(() => {
    document.addEventListener('selectionchange', handleTextSelection);
    return () => {
      document.removeEventListener('selectionchange', handleTextSelection);
    };
  }, [paragraphs, activeParagraphIndex]);

  // Clear context bubble when tapping anywhere
  const handleCloseExplanationTrigger = () => {
    setSelectedText('');
    setCoords(null);
  };

  // Theme styling mapper
  const themeClasses = {
    sepia: 'bg-[#faf0df] text-[#4d321d] border-[#ebdcb9]',
    paper: 'bg-[#faf9f6] text-stone-900 border-stone-200',
    midnight: 'bg-[#18181b] text-zinc-100 border-[#27272a]',
    forest: 'bg-[#14231b] text-[#f2fcf6] border-[#1c3025]'
  };

  const activeParagraphThemeClasses = {
    sepia: 'bg-amber-100/60 ring-l-4 ring-amber-700 text-[#301804]',
    paper: 'bg-amber-50 ring-l-4 ring-amber-600 text-stone-950',
    midnight: 'bg-amber-950/40 ring-l-4 ring-amber-500 text-amber-50',
    forest: 'bg-emerald-950/55 ring-l-4 ring-emerald-500 text-emerald-50'
  };

  const fontSizes = {
    sm: 'text-sm sm:text-base leading-relaxed',
    base: 'text-base sm:text-lg leading-relaxed',
    lg: 'text-lg sm:text-xl leading-relaxed',
    xl: 'text-xl sm:text-2xl leading-relaxed',
    '2xl': 'text-2xl sm:text-3xl leading-relaxed'
  };

  const fontFamilies = {
    serif: 'font-serif tracking-normal font-normal',
    sans: 'font-sans tracking-tight font-medium',
    mono: 'font-mono tracking-normal text-sm font-normal'
  };

  return (
    <div 
      ref={containerRef}
      onClick={handleCloseExplanationTrigger}
      className={`w-full min-h-[50vh] rounded-2xl border p-6 sm:p-10 transition-all duration-300 shadow-sm relative ${themeClasses[theme]}`}
    >
      {/* Dynamic Floating Action Bubble for AI dictionary explanation */}
      {coords && selectedText && (
        <div 
          style={{ 
            position: 'absolute', 
            left: `${Math.max(10, Math.min(coords.x - 70, (containerRef.current?.offsetWidth || 500) - 160))}px`, 
            top: `${Math.max(10, coords.y - (containerRef.current?.offsetTop || 0))}px` 
          }}
          className="z-50 flex items-center gap-1.5 bg-stone-900 text-stone-100 rounded-full px-3.5 py-1.5 shadow-xl animate-scaleUp text-xs font-semibold select-none cursor-pointer hover:bg-amber-800 transition-colors"
          onClick={(e) => {
            e.stopPropagation();
            onExplainRequest(selectedText, activeExplainContext);
            setSelectedText('');
            setCoords(null);
          }}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" />
          <span>Explain highlighting</span>
        </div>
      )}

      {/* Book Metadata Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-250 pb-4 mb-6 opacity-80 text-xs font-semibold">
        <div className="flex items-center gap-1.5">
          <FileText className="w-4 h-4" />
          <span className="truncate max-w-[150px]">{book.title}</span>
        </div>
        <div className="flex items-center gap-1.5 bg-amber-700/10 text-amber-900 dark:text-amber-200 px-2 py-0.5 rounded-full">
          <BookOpen className="w-3.5 h-3.5" />
          <span>{currentChapter?.title || 'Segment'}</span>
        </div>
      </div>

      {paragraphs.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-stone-500 italic text-sm">This chapter segment is empty.</p>
        </div>
      ) : (
        <div className={`space-y-6 ${fontSizes[fontSize]} ${fontFamilies[fontFamily]}`}>
          {paragraphs.map((para, idx) => {
            const isWordListening = idx === activeParagraphIndex;
            const isUrdu = /[\u0600-\u06FF]/.test(para);
            return (
              <div
                key={idx}
                ref={(el) => {
                  paragraphRefs.current[idx] = el;
                }}
                onClick={(e) => {
                  e.stopPropagation(); // Avoid clearing text highlight immediately
                  onParagraphSelect(idx);
                }}
                dir={isUrdu ? 'rtl' : 'ltr'}
                className={`p-3.5 rounded-lg border border-transparent transition-all duration-300 cursor-pointer ${
                  isUrdu 
                    ? 'font-urdu text-right text-lg sm:text-xl md:text-2xl leading-[2.5]' 
                    : ''
                } ${
                  isWordListening 
                    ? `${activeParagraphThemeClasses[theme]} transform lg:translate-x-1 shadow-sm font-semibold` 
                    : 'hover:bg-amber-50/10 hover:border-amber-500/10'
                }`}
                dangerouslySetInnerHTML={{
                  __html: para
                }}
              />
            );
          })}
        </div>
      )}

      {/* Footer Instructions Helper */}
      <div className="mt-12 pt-6 border-t border-stone-250 opacity-60 text-center text-[11px] leading-relaxed">
        <p>💡 Tip: Tap any paragraph or sentence block to point the voice reader there.</p>
        <p className="mt-0.5">Highlight or double-click any word/phrase to ask the AI Companion for instant contextual definitions!</p>
      </div>

    </div>
  );
}
