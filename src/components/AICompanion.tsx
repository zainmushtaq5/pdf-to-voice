import React, { useState, useEffect, useRef } from 'react';
import { Book, Message } from '../types';
import { Sparkles, HelpCircle, FileText, Send, RefreshCw, AlertCircle } from 'lucide-react';

interface AICompanionProps {
  book: Book;
  activeChapterId: string;
  activeParagraphIndex: number;
  highlightedWord: string;
  highlightedParagraphContext: string;
  onClearHighlight: () => void;
}

export default function AICompanion({
  book,
  activeChapterId,
  activeParagraphIndex,
  highlightedWord,
  highlightedParagraphContext,
  onClearHighlight,
}: AICompanionProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'explain' | 'chat'>('summary');
  
  // Summary State Variables
  const [summary, setSummary] = useState('');
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  // Explanation State Variables
  const [explanation, setExplanation] = useState('');
  const [isExplainLoading, setIsExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState('');

  // Conversation/Chat State Variables
  const [chatMessages, setChatMessages] = useState<Message[]>([]);
  const [inputVal, setInputVal] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const currentChapter = book.chapters.find((ch) => ch.id === activeChapterId) || book.chapters[0];
  
  // Extract paragraphs
  const paragraphs = React.useMemo(() => {
    if (!currentChapter) return [];
    return currentChapter.content
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [currentChapter]);

  const activeParagraphContent = paragraphs[activeParagraphIndex] || '';

  // Scroll to bottom of Chat Log
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatLoading]);

  // Handle active highlighting trigger
  useEffect(() => {
    if (highlightedWord) {
      setActiveTab('explain');
      triggerContextExplanation(highlightedWord, highlightedParagraphContext);
    }
  }, [highlightedWord, highlightedParagraphContext]);

  // Dynamic Summary Fetcher
  const fetchChapterSummary = async (forceRetry = false) => {
    if (!currentChapter?.content) return;
    if (summary && !forceRetry) return; // cache results

    setIsSummaryLoading(true);
    setSummaryError('');
    try {
      const response = await fetch('/api/summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: currentChapter.content,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to retrieve outline overview.');
      setSummary(data.summary);
    } catch (err: any) {
      console.error(err);
      setSummaryError(err.message || 'Error occurred loading AI overview.');
    } finally {
      setIsSummaryLoading(false);
    }
  };

  useEffect(() => {
    // Auto-load summary on transition
    setSummary('');
    if (activeTab === 'summary') {
      fetchChapterSummary();
    }
  }, [activeChapterId, activeTab]);

  // Contextual term explainer API trigger
  const triggerContextExplanation = async (text: string, context: string) => {
    setIsExplainLoading(true);
    setExplainError('');
    try {
      const response = await fetch('/api/explain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          context: context || activeParagraphContent,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to analyze selected region.');
      setExplanation(data.explanation);
    } catch (err: any) {
      console.error(err);
      setExplainError(err.message || 'Failed connecting to AI analyst.');
    } finally {
      setIsExplainLoading(false);
    }
  };

  // Conversation sender
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: inputVal.trim(),
      timestamp: Date.now(),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setInputVal('');
    setIsChatLoading(true);
    setChatError('');

    // Context from current book segment
    const contextSegment = `Active Chapter: "${currentChapter?.title || 'Segment'}"\nActive block is: "${activeParagraphContent}"\n\nFull segment text:\n${currentChapter?.content?.substring(0, 5000) || ''}`;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [...chatMessages, userMsg],
          bookContext: contextSegment,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Companion connection interrupted.');

      const aiMsg: Message = {
        id: `msg-${Date.now() + 1}`,
        sender: 'ai',
        text: data.response,
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      console.error(err);
      setChatError(err.message || 'Server timeout. Check network status.');
    } finally {
      setIsChatLoading(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-2xl shadow-sm flex flex-col h-[520px] overflow-hidden">
      
      {/* Header Tabs Navigation */}
      <div className="flex border-b border-stone-200 bg-stone-50/50">
        <button
          id="tab-summary"
          onClick={() => setActiveTab('summary')}
          className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider text-center border-b-2 transition-all ${
            activeTab === 'summary'
              ? 'border-amber-700 text-amber-900 bg-white'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            <span>Chapter Summary</span>
          </div>
        </button>

        <button
          id="tab-explain"
          onClick={() => {
            setActiveTab('explain');
            if (highlightedWord) {
              triggerContextExplanation(highlightedWord, highlightedParagraphContext);
            }
          }}
          className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider text-center border-b-2 transition-all ${
            activeTab === 'explain'
              ? 'border-amber-700 text-amber-900 bg-white'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '6s' }} />
            <span>AI Dict / Explain</span>
          </div>
        </button>

        <button
          id="tab-chat"
          onClick={() => setActiveTab('chat')}
          className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider text-center border-b-2 transition-all ${
            activeTab === 'chat'
              ? 'border-amber-700 text-amber-900 bg-white'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Q&A Chat</span>
          </div>
        </button>
      </div>

      {/* Main Tab Content Panel */}
      <div className="flex-1 p-5 overflow-y-auto bg-white text-stone-800">
        
        {/* TAB 1: Core automated overview generator */}
        {activeTab === 'summary' && (
          <div className="space-y-4 text-left">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-stone-950 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-amber-700" />
                <span>Section Synthesis</span>
              </h4>
              <button
                id="refresh-summary"
                onClick={() => fetchChapterSummary(true)}
                disabled={isSummaryLoading}
                className="text-stone-500 hover:text-amber-800 transition-colors p-1 rounded-lg hover:bg-stone-100 disabled:opacity-40"
                title="Regenerate summary content"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSummaryLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {isSummaryLoading ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <RefreshCw className="w-6 h-6 text-amber-700 animate-spin mb-3" />
                <p className="text-xs text-stone-500 font-medium">Drafting outline cards via Gemini...</p>
              </div>
            ) : summaryError ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-800 text-xs">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Retrieval halted</p>
                  <p className="opacity-90 mt-0.5">{summaryError}</p>
                </div>
              </div>
            ) : summary ? (
              <div className="prose prose-sm text-stone-700 text-xs leading-relaxed space-y-4 font-sans pr-2">
                <div className="whitespace-pre-line p-4 bg-amber-50/45 border border-amber-500/10 rounded-xl shadow-inner italic text-stone-800">
                  {summary}
                </div>
              </div>
            ) : (
              <div className="text-center py-12 text-stone-400 italic text-xs">
                Select an active book story to process summaries.
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Explain overlay highlights */}
        {activeTab === 'explain' && (
          <div className="space-y-4 text-left">
            <h4 className="text-sm font-bold text-stone-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-700" />
              <span>Contextual Encyclopedia Analyser</span>
            </h4>

            {highlightedWord ? (
              <div className="space-y-3">
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl relative">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-0.5">Highlighted Passage</span>
                  <p className="text-xs font-serif italic text-stone-800">"{highlightedWord}"</p>
                  <button
                    onClick={onClearHighlight}
                    className="absolute top-2 right-2 text-[10px] text-amber-700 hover:underline font-semibold"
                  >
                    Clear selection
                  </button>
                </div>

                {isExplainLoading ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <RefreshCw className="w-6 h-6 text-amber-700 animate-spin mb-3" />
                    <p className="text-xs text-stone-500">Connecting definition database...</p>
                  </div>
                ) : explainError ? (
                  <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-600">
                    {explainError}
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50/40 border border-amber-500/10 rounded-xl text-stone-850 text-xs leading-relaxed font-sans whitespace-pre-wrap">
                    {explanation}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-16 border-2 border-dashed border-stone-200 rounded-xl p-4">
                <HelpCircle className="w-6 h-6 text-stone-300 mx-auto mb-2" />
                <p className="text-xs font-semibold text-stone-600">No content selected</p>
                <p className="text-[10px] text-stone-400 mt-1 max-w-[200px] mx-auto leading-relaxed">
                  Double-tap, click, or sweep highlight any term in the book to fetch instant contextual encyclopedia reports!
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Interactive dialogue terminal */}
        {activeTab === 'chat' && (
          <div className="flex flex-col h-full text-left justify-between min-h-[350px]">
            <div className="flex-1 space-y-3 overflow-y-auto mb-4 pr-1">
              <div className="p-3 bg-stone-50 border border-stone-100 rounded-xl text-[11px] leading-relaxed text-stone-500">
                💬 Chat with your reading assistant tutor! Our AI knows the plot, paragraphs, characters, and contexts of your books. Ask anything.
              </div>

              {chatMessages.length === 0 && (
                <div className="text-center py-12 text-stone-300 text-xs italic">
                  No dialog messages yet... Try: "Translate this chapter," or "Explain who the main protagonist is."
                </div>
              )}

              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[85%] rounded-2xl px-4 py-2.5 text-xs tracking-tight ${
                    msg.sender === 'user'
                      ? 'bg-amber-700 text-white ml-auto rounded-tr-none'
                      : 'bg-stone-100 text-stone-850 mr-auto rounded-tl-none border border-stone-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                </div>
              ))}

              {isChatLoading && (
                <div className="bg-stone-100 text-stone-500 mr-auto rounded-2xl rounded-tl-none px-4 py-2.5 text-xs border border-stone-200 max-w-[85%] flex items-center gap-2 animate-pulse">
                  <RefreshCw className="w-3 h-3 animate-spin text-stone-600" />
                  <span>Thinking about plot details...</span>
                </div>
              )}

              {chatError && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-[11px] text-red-700">
                  {chatError}
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Form input station */}
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input
                id="input-chat-query"
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="Ask about pages, metaphors..."
                className="flex-1 px-4 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-amber-500 text-stone-850"
              />
              <button
                type="submit"
                id="send-chat"
                className="p-2.5 bg-amber-700 text-white rounded-xl hover:bg-amber-800 transition-colors shadow-sm flex items-center justify-center shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

      </div>

    </div>
  );
}
