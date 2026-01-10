import type { Message, SourceDocument } from "@/actions/ai";

// Extended message type dengan info tambahan untuk UI
export interface ChatMessage extends Message {
    sources?: SourceDocument[];
    isRAGUsed?: boolean;
    responseTime?: number; // dalam detik
    createdAt?: Date; // waktu pesan dibuat
}

// Re-export types dari actions untuk kemudahan import
export type { Message, SourceDocument };
