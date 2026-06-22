export interface Chapter {
  id: string;
  title: string;
  content: string;
  startCharIndex: number;
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  fullContent: string;
  chapters: Chapter[];
  fileType: 'txt' | 'pdf' | 'epub' | 'pasted';
  addedAt: number;
}

export interface PlaybackState {
  currentBookId: string | null;
  currentChapterId: string | null;
  isPlaying: boolean;
  rate: number; // speed e.g. 1.0, 1.25, 1.5
  pitch: number; // pitch 0.5 to 2.0
  voiceURI: string | null;
  currentCharIndex: number; // progress within chapter content
}

export interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: number;
}
