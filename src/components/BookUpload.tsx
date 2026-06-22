import React, { useState, useRef } from 'react';
import { Upload, FileText, Clipboard, Sparkles, BookOpen, AlertCircle, RefreshCw, Zap, X, Check } from 'lucide-react';
import { Book, Chapter } from '../types';

interface BookUploadProps {
  onBookLoaded: (book: Book) => void;
}

// Built-in classic audiobooks for instant demonstration
const SAMPLE_CLASSICS = [
  {
    title: "Alice's Adventures in Wonderland",
    author: "Lewis Carroll",
    fileType: 'pasted' as const,
    fullContent: `CHAPTER I. Down the Rabit-Hole

Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, "and what is the use of a book," thought Alice "without pictures or conversations?"

So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.

There was nothing so VERY remarkable in that; nor did Alice think it so VERY much out of the way to hear the Rabbit say to itself, "Oh dear! Oh dear! I shall be late!" (when she thought it over afterwards, it occurred to her that she ought to have wondered at this, but at the time it all seemed quite natural); but when the Rabbit actually TOOK A WATCH OUT OF ITS WAISTCOAT-POCKET, and looked at it, and then hurried on, Alice started to her feet, for it flashed across her mind that she had never before seen a rabbit with either a waistcoat-pocket, or a watch to take out of it, and burning with curiosity, she ran across the field after it, and fortunately was just in time to see it pop down a large rabbit-hole under the hedge.

In another moment down went Alice after it, never once considering how in the world she was to get out again.

The rabbit-hole went straight on like a tunnel for some way, and then dipped suddenly down, so suddenly that Alice had not a moment to think about stopping herself before she found herself falling down a very deep well.

Either the well was very deep, or she fell very slowly, for she had plenty of time as she fell to look about her and to wonder what was going to happen next. First, she tried to look down and make out what she was coming to, but it was too dark to see anything; then she looked at the sides of the well, and noticed that they were filled with cupboards and book-shelves; here and there she saw maps and pictures hung upon pegs. She took down a jar from one of the shelves as she passed; it was labelled "ORANGE MARMALADE", but to her great disappointment it was empty: she did not like to drop the jar for fear of killing somebody, so managed to put it into one of the cupboards as she fell past it.`
  },
  {
    title: "The Velveteen Rabbit (Excerpt)",
    author: "Margery Williams",
    fileType: 'pasted' as const,
    fullContent: `There was once a velveteen rabbit, and in the beginning he was really splendid. He was fat and bunchy, as a rabbit should be; his coat was spotted with brown and white, he had real thread whiskers, and his ears were lined with pink sateen. On Christmas morning, when he sat wedged in the top of the Boy\\'s stocking, with a sprig of holly between his paws, the effect was charming.

There were other toys in the stocking, tree-decorations, and oranges, and a toy engine, and chocolate almonds; but the Rabbit was quite the best of all. For at least two hours the Boy loved him, and then Relations came to dine, and there was a great rustling of tissue paper and unwrapping of parcels, and in the excitement of looking at all the new presents the Velveteen Rabbit was quite forgotten.

For a long time he lived in the toy cupboard or on the nursery floor, and no one thought very much about him. He was naturally shy, and being only made of velveteen, some of the more expensive toys quite snubbed him. The mechanical toys were very superior, and looked down upon every one else; they were full of modern ideas, and pretended they were real. The Rabbit could not claim to be model of anything, for he did not know that real rabbits existed; he thought they were all stuffed with sawdust like himself, and he understood that sawdust was quite out-of-date and should never be mentioned in modern circles.`
  },
  {
    title: "Sherlock Holmes: A Scandal in Bohemia",
    author: "Arthur Conan Doyle",
    fileType: 'pasted' as const,
    fullContent: `To Sherlock Holmes she is always the woman. I have seldom heard him mention her under any other name. In his eyes she eclipses and predominates the whole of her sex. It was not that he felt any emotion akin to love for Irene Adler. All emotions, and that one particularly, were abhorrent to his cold, precise but admirably balanced mind. He was, I take it, the most perfect reasoning and observing machine that the world has seen, but as a lover he would have placed himself in a false position.

He never spoke of the softer passions, save with a gibe and a sneer. They were admirable things for the observer—excellent for drawing the veil from men\\'s motives and actions. But for the trained reasoner to admit such intrusions into his own delicate and finely adjusted temperament was to introduce a distracting factor which might throw a doubt upon all his mental results. Grit in a sensitive instrument, or a crack in one of his own high-power lenses, would not be more disturbing than a strong emotion in a nature such as his.

And yet there was but one woman to him, and that woman was the late Irene Adler, of Irene Adler, of dubious and questionable memory.`
  }
];

export default function BookUpload({ onBookLoaded }: BookUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [isPasting, setIsPasting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Multimodal Scanned Book Page states
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [isVisualScannerOpen, setIsVisualScannerOpen] = useState(false);
  const scannerInputRef = useRef<HTMLInputElement>(null);

  // Premium PDF Voice Scanning States
  const [pendingPdf, setPendingPdf] = useState<{ file: File; pdfDoc: any; numPages: number } | null>(null);
  const [isPdfOcrScanning, setIsPdfOcrScanning] = useState(false);
  const [ocrProgressIndex, setOcrProgressIndex] = useState(1);
  const [ocrStatusText, setOcrStatusText] = useState('');
  const [partialOcrResult, setPartialOcrResult] = useState('');
  const abortOcrRef = useRef(false);

  // Calligraphic OCR request with resilient retry capabilities and dynamic throttling
  const fetchOcrWithRetry = async (
    base64Data: string,
    mimeType: string,
    customStatusSetters?: { setStatusText: (txt: string) => void },
    maxAttempts = 4
  ): Promise<string> => {
    let attempt = 1;
    let baseDelay = 1500; // starts at 1.5 seconds

    while (attempt <= maxAttempts) {
      if (abortOcrRef.current) {
        throw new Error('Operation cancelled by the user.');
      }

      try {
        const response = await fetch('/api/ocr', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            imageData: base64Data,
            mimeType: mimeType || 'image/jpeg'
          })
        });

        if (!response.ok) {
          const errBody = await response.json().catch(() => ({}));
          throw new Error(errBody.error || `Visual API reported error status ${response.status}`);
        }

        const data = await response.json();
        
        // Acknowledge if API returns a warning notice cleanly
        if (data.text && data.text.includes('Notice: Gemini API key is missing')) {
          return data.text;
        }

        return data.text || '';
      } catch (err: any) {
        console.warn(`[OCR Engine] Attempt ${attempt} failed with error:`, err.message);
        
        if (attempt === maxAttempts) {
          throw err;
        }

        const isRateLimit = err.message?.toLowerCase().includes('demand') ||
                            err.message?.toLowerCase().includes('limit') ||
                            err.message?.toLowerCase().includes('429') ||
                            err.message?.toLowerCase().includes('exhausted');

        // Calculate custom sleep wait with exponential backoff and localized random jitter
        const jitter = Math.floor(Math.random() * 400); 
        const sleepDuration = isRateLimit ? (baseDelay * 2.5) + jitter : baseDelay + jitter;

        const statusMessage = `Server busy (Attempt ${attempt}/${maxAttempts}). Cooloff waiting ${Math.round(sleepDuration / 1000)}s...`;
        if (customStatusSetters) {
          customStatusSetters.setStatusText(statusMessage);
        } else {
          setScanStatus(statusMessage);
        }

        await new Promise(resolve => setTimeout(resolve, sleepDuration));

        attempt++;
        baseDelay *= 2; 
      }
    }
    throw new Error('OCR Visual pipeline failed to complete after multiple attempts.');
  };

  const handleOcrScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Invalid file type! Please provide a photographed page scan, screenshot, or image file of the novel.');
      return;
    }

    setIsScanning(true);
    setScanStatus('Reading image bytes and prepping transcription pipeline...');

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawResult = reader.result as string;
        const commaIndex = rawResult.indexOf(',');
        const base64Data = rawResult.substring(commaIndex + 1);

        setScanStatus('Analyzing Nastaliq script and transcribing Urdu text... Please wait...');

        // Perform transcription with high resiliency
        const transcribedText = await fetchOcrWithRetry(base64Data, file.type, undefined, 4);

        if (transcribedText) {
          // Append the transcribed Urdu to pasted text
          setPastedText(prev => prev ? prev + '\n\n' + transcribedText : transcribedText);
          setPasteTitle(prev => prev || file.name.replace(/\.[^/.]+$/, ""));
          setIsPasting(true); // Open paste editor
          setScanStatus('');
        } else {
          throw new Error('Visual page analysis returned empty text.');
        }
      } catch (err: any) {
        console.error('Visual page scanner error:', err);
        setErrorMsg(err.message || 'Calligraphy Visual OCR failed. Deploy your GEMINI_API_KEY in Secrets.');
      } finally {
        setIsScanning(false);
      }
    };

    reader.onerror = () => {
      setErrorMsg('Failed to parse selected image file.');
      setIsScanning(false);
    };

    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    setErrorMsg('');

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await processFile(files[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const files = e.target.files;
    if (files && files.length > 0) {
      await processFile(files[0]);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  // Automated Chapter Dividers
  const splitIntoChapters = (text: string): Chapter[] => {
    // Try to split on common headings, e.g., "CHAPTER I", "Chapter 1", "ACT I", or double newlines
    const lines = text.split('\n');
    const chapters: Chapter[] = [];
    
    let currentTitle = 'Chapter 1: Opening';
    let currentLines: string[] = [];
    let startCharIndex = 0;
    let accumulatedLength = 0;

    const saveChapter = (nextTitle: string) => {
      if (currentLines.length > 0) {
        chapters.push({
          id: `ch-${chapters.length + 1}`,
          title: currentTitle,
          content: currentLines.join('\n').trim(),
          startCharIndex
        });
      }
      currentTitle = nextTitle;
      currentLines = [];
      startCharIndex = accumulatedLength;
    };

    const chapterRegex = /^(chapter|ch\.|part|section|book|act)\s+([0-9ivxlcdm]+|[一二三四五六七八九十]+|opening)/i;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (chapterRegex.test(line) && line.length < 100) {
        saveChapter(line);
      }
      currentLines.push(lines[i]);
      accumulatedLength += lines[i].length + 1; // +1 for the newline
    }

    // Save remainder
    if (currentLines.length > 0) {
      chapters.push({
        id: `ch-${chapters.length + 1}`,
        title: currentTitle,
        content: currentLines.join('\n').trim(),
        startCharIndex
      });
    }

    // fallback if couldn't split naturally
    if (chapters.length <= 1 && text.length > 5000) {
      const parts: Chapter[] = [];
      const segmentSize = 5000;
      const totalSegments = Math.ceil(text.length / segmentSize);
      for (let i = 0; i < totalSegments; i++) {
        const start = i * segmentSize;
        const end = Math.min(text.length, (i + 1) * segmentSize);
        parts.push({
          id: `ch-${i + 1}`,
          title: `Book Segment ${i + 1} of ${totalSegments}`,
          content: text.substring(start, end).trim(),
          startCharIndex: start
        });
      }
      return parts;
    }

    return chapters;
  };

  const lazyLoadPdfJs = (): Promise<any> => {
    return new Promise((resolve, reject) => {
      if ((window as any).pdfjsLib) {
        resolve((window as any).pdfjsLib);
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js';
      script.async = true;
      script.onload = () => {
        // Set up the worker source once loaded
        if ((window as any).pdfjsLib) {
          (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
          resolve((window as any).pdfjsLib);
        } else {
          reject(new Error('Loaded PDF.js successfully but window.pdfjsLib global namespace represents undefined.'));
        }
      };
      script.onerror = () => {
        reject(new Error('Network offline or CDN blocked. Failed to load PDF parse engine dynamically.'));
      };
      document.head.appendChild(script);
    });
  };

  // Multi-format File Processor
  const processFile = async (file: File) => {
    setIsLoading(true);
    setErrorMsg('');
    const extension = file.name.split('.').pop()?.toLowerCase();
    const titleWithoutExt = file.name.replace(/\.[^/.]+$/, "");

    try {
      if (extension === 'txt') {
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result as string || '');
          reader.onerror = () => reject(new Error('Failed to read file as plain text.'));
          reader.readAsText(file);
        });

        if (!text.trim()) throw new Error('Text file is empty.');

        const generatedChapters = splitIntoChapters(text);
        const book: Book = {
          id: `book-${Date.now()}`,
          title: titleWithoutExt,
          fullContent: text,
          fileType: 'txt',
          chapters: generatedChapters,
          addedAt: Date.now()
        };
        onBookLoaded(book);
      } 
      else if (extension === 'pdf') {
        const pdfEngine = await lazyLoadPdfJs();
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfEngine.getDocument({ data: arrayBuffer }).promise;
        
        setPendingPdf({
          file,
          pdfDoc: pdf,
          numPages: pdf.numPages
        });
      } 
      else {
        throw new Error('Unsupported file extension. Only .txt and .pdf files are supported for instant Speech parsing.');
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error loading document.');
    } finally {
      setIsLoading(false);
    }
  };

  const runStandardPdfExtraction = async (pending: { file: File; pdfDoc: any; numPages: number }) => {
    setIsLoading(true);
    setErrorMsg('');
    const titleWithoutExt = pending.file.name.replace(/\.[^/.]+$/, "");

    try {
      let extractedText = '';
      for (let i = 1; i <= Math.min(pending.numPages, 150); i++) {
        const page = await pending.pdfDoc.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(' ');
        extractedText += `\n\n--- Page ${i} ---\n\n` + pageText;
      }

      const totalChars = extractedText.replace(/Page \d+/g, '').trim().length;
      if (!extractedText.trim() || totalChars < 150) {
        throw new Error('This PDF has virtually no extractable text layer. This is extremely common for Urdu graphic novel screenshots or scanned digest books! Please run with "✨ AI calligraphic visual scanner" option to transcribe the images visually.');
      }

      const generatedChapters = splitIntoChapters(extractedText);
      const book: Book = {
        id: `book-${Date.now()}`,
        title: titleWithoutExt,
        fullContent: extractedText,
        fileType: 'pdf',
        chapters: generatedChapters,
        addedAt: Date.now()
      };
      onBookLoaded(book);
      setPendingPdf(null);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Standard electronic text extraction failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const runVisualPdfOcr = async (pending: { file: File; pdfDoc: any; numPages: number }) => {
    setIsLoading(true);
    setIsPdfOcrScanning(true);
    setOcrProgressIndex(1);
    setIsScanning(false); // reset single OCR scanner just in case
    setOcrStatusText('Initiating OCR rendering pipeline...');
    setPartialOcrResult('');
    setErrorMsg('');
    abortOcrRef.current = false;

    let accumulatedOcrText = '';
    const titleWithoutExt = pending.file.name.replace(/\.[^/.]+$/, "");

    try {
      for (let i = 1; i <= pending.numPages; i++) {
        if (abortOcrRef.current) {
          console.log('Premium OCR process aborted by reader user action.');
          break;
        }

        setOcrProgressIndex(i);
        setOcrStatusText(`Decompiling page ${i} to digital canvas resolution...`);

        // Load the page
        const page = await pending.pdfDoc.getPage(i);
        
        // Render onto layout dimensions with a 1.5 zoom scale for premium legibility
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser fails to initialize canvas 2D contexts.');
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: context,
          viewport: viewport
        };
        await page.render(renderContext).promise;

        // Convert page element to crisp JPEG data URL
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.85);
        const commaIdx = jpegUrl.indexOf(',');
        const base64Data = jpegUrl.substring(commaIdx + 1);

        setOcrStatusText(`Page ${i} of ${pending.numPages}: Scanning Urdu calligraphy Nastaliq characters...`);

        let parsedPageText = '';
        try {
          parsedPageText = await fetchOcrWithRetry(
            base64Data,
            'image/jpeg',
            { setStatusText: (txt: string) => setOcrStatusText(`Page ${i} of ${pending.numPages}: ${txt}`) },
            4
          );

          accumulatedOcrText += `\n\n--- Page ${i} ---\n\n` + parsedPageText;
          setPartialOcrResult(parsedPageText);
          setOcrStatusText(`Successfully transcribed Page ${i}!`);
        } catch (pageErr: any) {
          console.error(`Persistent OCR failure on page ${i}:`, pageErr);
          const fallbackWarning = `[Page ${i} Transcription Skipped: The AI model was experiencing temporary high demand rate limits. Select this section in the e-reader controls to retry action overlays on-the-fly.]`;
          accumulatedOcrText += `\n\n--- Page ${i} ---\n\n` + fallbackWarning;
          setPartialOcrResult(fallbackWarning);
          setOcrStatusText(`Page ${i} skipped due to temporary model limits.`);

          // Yield longer cooloff delay on structural faults
          await new Promise(resolve => setTimeout(resolve, 3000));
        }

        // Restful delay of 1.8s to prevent hitting rate-limits in normal sequence flow
        if (i < pending.numPages && !abortOcrRef.current) {
          await new Promise(resolve => setTimeout(resolve, 1800));
        }
      }

      // Finish or partially save transcribed chapters
      if (accumulatedOcrText.trim()) {
        const isPart = abortOcrRef.current;
        const generatedChapters = splitIntoChapters(accumulatedOcrText);
        const book: Book = {
          id: `book-${Date.now()}`,
          title: titleWithoutExt + (isPart ? ' (Partially Scanned)' : ''),
          fullContent: accumulatedOcrText,
          fileType: 'pdf',
          chapters: generatedChapters,
          addedAt: Date.now()
        };
        onBookLoaded(book);
        setPendingPdf(null);
      } else {
        throw new Error('Calligraphic AI visual scanner returned empty transcription.');
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Calligraphy OCR processing encountered an error.');
    } finally {
      setIsPdfOcrScanning(false);
      setIsLoading(false);
    }
  };

  const handlePasteSubmit = () => {
    if (!pastedText.trim()) return;
    setIsLoading(true);
    
    setTimeout(() => {
      const finalTitle = pasteTitle.trim() || `My Paste Book - ${new Date().toLocaleDateString()}`;
      const text = pastedText;
      const chs = splitIntoChapters(text);
      const book: Book = {
        id: `book-${Date.now()}`,
        title: finalTitle,
        fullContent: text,
        fileType: 'pasted',
        chapters: chs,
        addedAt: Date.now()
      };
      onBookLoaded(book);
      setIsPasting(false);
      setPastedText('');
      setPasteTitle('');
      setIsLoading(false);
    }, 500);
  };

  const loadClassicSample = (sample: typeof SAMPLE_CLASSICS[number]) => {
    setIsLoading(true);
    setTimeout(() => {
      const chs = splitIntoChapters(sample.fullContent);
      const book: Book = {
        id: `book-${sample.title.toLowerCase().replace(/\s+/g, '-')}`,
        title: sample.title,
        author: sample.author,
        fullContent: sample.fullContent,
        fileType: 'pasted',
        chapters: chs,
        addedAt: Date.now()
      };
      onBookLoaded(book);
      setIsLoading(false);
    }, 300);
  };

  return (
    <div id="drop-zone" className="w-full max-w-2xl mx-auto px-4 py-8">
      
      {/* Dynamic Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center p-3 bg-amber-100 rounded-full text-amber-800 mb-3 shadow-md">
          <BookOpen className="w-8 h-8 animate-pulse" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 font-sans">
          AI Voice Book Reader
        </h1>
        <p className="text-stone-600 mt-2 text-sm max-w-md mx-auto leading-relaxed">
          Upload any PDF or TXT story book. Our AI text-to-speech player will convert the pages to high-fidelity narration instantly!
        </p>
      </div>

      {isPdfOcrScanning ? (
        /* Progress screen showing premium page-by-page Nastaliq OCR stream */
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 text-center animate-fadeIn">
          <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
            <span className="absolute w-full h-full border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
            <Sparkles className="w-7 h-7 text-amber-700 animate-pulse" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl font-extrabold text-stone-900 font-sans uppercase">
              AI Calligraphy Scanning Active
            </h3>
            <p className="text-xs text-stone-500 max-w-md mx-auto leading-normal">
              Visualizing and transcribing Urdu Nastaliq page-by-page. Generating pristine text layers for high-fidelity narrations.
            </p>
          </div>

          {/* Progress bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-stone-700 px-1">
              <span>Page {ocrProgressIndex} of {pendingPdf?.numPages}</span>
              <span className="text-amber-800">{Math.round(((ocrProgressIndex - 1) / (pendingPdf?.numPages || 1)) * 100)}% Done</span>
            </div>
            
            <div className="w-full bg-stone-100 rounded-full h-3 overflow-hidden border border-stone-200 shadow-inner">
              <div 
                className="bg-gradient-to-r from-amber-600 to-orange-600 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.round(((ocrProgressIndex - 1) / (pendingPdf?.numPages || 1)) * 100)}%` }}
              />
            </div>
            
            <p className="text-xs text-amber-950 font-semibold italic mt-1 bg-amber-500/5 py-1.5 px-3 rounded-xl border border-amber-500/10 inline-block">
              ⚡ Status: {ocrStatusText}
            </p>
          </div>

          {/* Real-time transcription preview terminal */}
          {partialOcrResult && (
            <div className="bg-stone-900 rounded-xl p-4 text-left border border-stone-850 shadow-inner max-h-36 overflow-y-auto space-y-1">
              <div className="flex items-center justify-between border-b border-stone-800 pb-1.5 mb-2">
                <span className="text-[10px] uppercase font-bold tracking-widest text-stone-500 font-mono">Real-time Stream Terminal</span>
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />
              </div>
              <p className="font-sans text-right text-stone-300 text-sm leading-relaxed" dir="rtl">
                {partialOcrResult}
              </p>
            </div>
          )}

          {/* Buttons to control / stop early */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <button
              id="stop-and-read-ocr"
              onClick={() => {
                abortOcrRef.current = true;
                setOcrStatusText('Finishing up parsed chapters and spawning narrator workspace...');
              }}
              className="w-full sm:w-auto px-5 py-2.5 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-xl shadow-sm transition-all focus:outline-none flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Stop & Read Transcribed Pages</span>
            </button>

            <button
              id="cancel-ocr-scan"
              onClick={() => {
                abortOcrRef.current = true;
                setPendingPdf(null);
                setIsPdfOcrScanning(false);
              }}
              className="w-full sm:w-auto px-5 py-2.5 bg-stone-100 hover:bg-stone-250 text-stone-700 font-semibold text-xs rounded-xl shadow-sm transition-all border border-stone-250 cursor-pointer"
            >
              Cancel Scan
            </button>
          </div>
        </div>
      ) : pendingPdf ? (
        /* PDF Import choice deck panel */
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 text-left animate-fadeIn">
          <div className="flex items-start justify-between border-b border-stone-100 pb-4">
            <div className="space-y-1 text-left">
              <span className="text-[10px] uppercase tracking-wider font-bold text-stone-400">Selected Book Document</span>
              <h3 className="text-lg font-bold text-stone-900 leading-tight flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-700 shrink-0" />
                <span>{pendingPdf.file.name}</span>
              </h3>
              <p className="text-xs text-stone-500">
                Size: {(pendingPdf.file.size / (1024 * 1024)).toFixed(2)} MB • Total Book Length: <strong className="text-stone-700 font-extrabold">{pendingPdf.numPages} Pages</strong>
              </p>
            </div>

            <button
              id="dismiss-pending-pdf"
              onClick={() => {
                setPendingPdf(null);
                setErrorMsg('');
              }}
              className="p-1.5 bg-stone-100 rounded-lg hover:bg-stone-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 text-stone-500" />
            </button>
          </div>

          {/* Dynamic Error Message display within the choices flow */}
          {errorMsg && (
            <div className="flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 animate-fadeIn">
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-rose-600" />
              <div>
                <h4 className="font-extrabold text-[11px] uppercase tracking-wider text-rose-900">Scanning / Extraction Error</h4>
                <p className="text-xs text-rose-700 mt-1 leading-normal">{errorMsg}</p>
                <button
                  id="dismiss-deck-error"
                  onClick={() => setErrorMsg('')}
                  className="mt-2 text-[9px] font-extrabold text-rose-700 bg-rose-100 border border-rose-300/30 hover:bg-rose-200 px-2 py-0.5 rounded uppercase tracking-wider cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-stone-500">Choose Reading Mode Option:</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Option A: Fast Standard mode */}
              <div className="border border-stone-200 rounded-2xl p-5 hover:border-stone-300 transition-all flex flex-col justify-between gap-4 bg-stone-50/50">
                <div className="text-left space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-850">
                    <Zap className="w-4 h-4 text-amber-600" />
                    <span>⚡ Digital Speed Layer Reader</span>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-normal">
                    Flashes through the e-book to extract text immediately. This matches typed PDFs perfectly, but is completely blind to handwritten calligraphy, scanned novel layouts, or image screenshots.
                  </p>
                </div>
                <button
                  id="trigger-standard-import"
                  onClick={() => runStandardPdfExtraction(pendingPdf)}
                  className="w-full py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer"
                >
                  Import Text layer (1s)
                </button>
              </div>

              {/* Option B: Premium AI Visual OCR Scanner */}
              <div className="border-2 border-amber-500/30 bg-gradient-to-br from-amber-500/[0.04] to-amber-600/[0.01] rounded-2xl p-5 hover:border-amber-500/50 transition-all flex flex-col justify-between gap-4 relative overflow-hidden">
                <span className="absolute top-3 right-3 bg-amber-100 text-amber-900 text-[8px] font-extrabold tracking-widest px-2 py-0.5 rounded-full uppercase">
                  RECOMMENDED FOR URDU NOVELS
                </span>
                
                <div className="text-left space-y-1.5 max-w-lg">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                    <Sparkles className="w-4 h-4 text-amber-700 font-extrabold" />
                    <span>✨ Calligraphy AI Visual OCR Scanner</span>
                  </div>
                  <p className="text-[11px] text-stone-650 leading-relaxed">
                    Processes the entire book visual layout. High-quality decompilers convert each page of the PDF to scan Urdu Nasta'liq handwritten scripts, photo captures, and image PDFs cleanly. Perfect for reading online scanned digests!
                  </p>
                </div>
                <button
                  id="trigger-premium-ocr-import"
                  onClick={() => runVisualPdfOcr(pendingPdf)}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-700 to-orange-700 hover:from-amber-800 hover:to-orange-850 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Start AI Visual Scanner</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white border border-stone-200 rounded-2xl shadow-sm text-center">
          <RefreshCw className="w-10 h-10 text-amber-700 animate-spin mb-4" />
          <h3 className="text-lg font-semibold text-stone-800">Processing Your Book</h3>
          <p className="text-sm text-stone-500 mt-1 max-w-xs leading-relaxed">
            Parsing pages, extracting chapters, and prepping narration loops... Please wait.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Main Upload Zone */}
          <div
            id="drag-area"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={triggerFileInput}
            className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 shadow-sm ${
              isDragging
                ? 'border-amber-500 bg-amber-50/55 scale-[0.99] shadow-inner'
                : 'border-stone-300 bg-white hover:border-amber-400 hover:shadow-md'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".txt,.pdf"
              className="hidden"
            />
            
            <div className="p-4 bg-stone-100 rounded-full text-stone-600 mb-4 group-hover:bg-amber-100 group-hover:text-amber-700 transition-colors">
              <Upload className="w-6 h-6" />
            </div>
            
            <h3 className="text-lg font-semibold text-stone-800">
              Drag & Drop Your Book Here
            </h3>
            
            <p className="text-stone-500 text-xs mt-1 text-center max-w-sm">
              Supports <span className="font-semibold text-stone-700">Plain Text (.txt)</span> and <span className="font-semibold text-stone-700">PDF (.pdf)</span> files. PDF text extraction is processed locally inside your mobile browser.
            </p>

            <button
              id="select-file-button"
              className="mt-5 px-5 py-2.5 bg-stone-900 border border-stone-800 text-white rounded-xl text-sm font-medium hover:bg-stone-800 focus:outline-none shadow-sm transition-all"
            >
              Select Book File
            </button>
          </div>

          {/* Error Message Box */}
          {errorMsg && (
            <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800">
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-red-600" />
              <div>
                <h4 className="font-semibold text-sm">Parsing Failed</h4>
                <p className="text-xs text-red-700 mt-1">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Visual Novel Page Scanner (OCR Calligraphy) */}
          <div className="bg-gradient-to-br from-amber-700/5 to-orange-700/5 border border-amber-500/15 rounded-2xl p-6 shadow-sm relative text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-left">
                <h4 className="font-bold text-sm text-stone-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>📷 Visual Page Scanner / Calligraphy OCR</span>
                </h4>
                <p className="text-xs text-stone-500 max-w-lg leading-relaxed">
                  Upload screenshot, photographed page scan, or graphic picture. The AI visual parser analyzes Urdu Nastaliq text native script characters and outputs editable text below.
                </p>
              </div>

              <div className="flex flex-col items-start sm:items-end shrink-0">
                <button
                  id="trigger-ocr-scanner"
                  disabled={isScanning}
                  onClick={() => scannerInputRef.current?.click()}
                  className="px-4.5 py-2 bg-amber-700 text-white rounded-xl text-xs font-bold hover:bg-amber-800 disabled:opacity-40 transition-colors shadow-sm flex items-center gap-1.5"
                >
                  {isScanning ? (
                    <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Upload Page to Scan</span>
                </button>
                <input
                  type="file"
                  ref={scannerInputRef}
                  onChange={handleOcrScan}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>

            {isScanning && (
              <div className="mt-4 p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-3 animate-pulse">
                <RefreshCw className="w-5 h-5 text-amber-700 animate-spin shrink-0" />
                <div className="text-left">
                  <span className="text-xs font-bold text-stone-800 block">AI CALLIGRAPHY SCANNING...</span>
                  <p className="text-[11px] text-stone-600 mt-0.5">{scanStatus}</p>
                </div>
              </div>
            )}
          </div>

          {/* Paste Book Sector */}
          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
            <button
              id="expand-paste-section"
              onClick={() => setIsPasting(!isPasting)}
              className="w-full px-6 py-4 flex items-center justify-between text-left font-semibold text-stone-800 hover:bg-stone-50 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Clipboard className="w-4 h-4 text-stone-700" />
                <span>Text Paste Station</span>
              </div>
              <span className="text-xs text-amber-700 font-medium">
                {isPasting ? 'Cancel' : 'Open Paste Form'}
              </span>
            </button>

            {isPasting && (
              <div className="px-6 pb-6 pt-2 border-t border-stone-100 bg-stone-50/50 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1">
                    Book / Article Title
                  </label>
                  <input
                    type="text"
                    placeholder="Enter custom book title"
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    className="w-full px-4 py-2 bg-white border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-amber-500 text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1">
                    Pastable Story Text / Chapters
                  </label>
                  <textarea
                    rows={6}
                    placeholder="Paste full chapters, paragraphs, or story pages directly here..."
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    className="w-full px-4 py-2 bg-white border border-stone-300 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-amber-500 text-stone-800 resize-y font-serif"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    id="submit-pasted-text"
                    disabled={!pastedText.trim()}
                    onClick={handlePasteSubmit}
                    className="flex items-center gap-1.5 px-4 py-2 bg-amber-700 text-white rounded-xl text-xs font-medium hover:bg-amber-800 disabled:opacity-40 transition-colors shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Generate Narration Deck</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Built-in demonstration library / rapid start */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 pl-1 flex items-center gap-1">
              <span>🚀 Rapid Library Sandbox</span>
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {SAMPLE_CLASSICS.map((classic, idx) => (
                <button
                  key={idx}
                  id={`load-classic-${idx}`}
                  onClick={() => loadClassicSample(classic)}
                  className="bg-white border border-stone-200 rounded-xl p-4 text-left hover:border-amber-400 hover:shadow-sm focus:outline-none transition-all duration-200 flex flex-col justify-between group h-32"
                >
                  <div>
                    <h5 className="font-semibold text-xs text-stone-900 line-clamp-2 leading-snug group-hover:text-amber-800 transition-colors font-sans">
                      {classic.title}
                    </h5>
                    <p className="text-[10px] text-stone-500 mt-1 font-serif">
                      By {classic.author}
                    </p>
                  </div>
                  
                  <div className="flex items-center justify-between text-[10px] text-amber-800 font-semibold uppercase tracking-wider mt-3">
                    <span>Try Narration Voice</span>
                    <Sparkles className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </button>
              ))}
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
