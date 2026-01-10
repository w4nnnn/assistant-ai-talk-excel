"use server";

import { hasUploadedData } from "./upload";

// ============================================
// TYPES
// ============================================

export interface Message {
    role: "system" | "user" | "assistant";
    content: string;
}

export interface SourceDocument {
    fileName: string;
    rowIndex: number;
    text: string;
    relevanceScore: number;
    metadata: Record<string, unknown>;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Check apakah ada data yang tersedia untuk chat
 */
export async function hasDataForChat(): Promise<boolean> {
    return hasUploadedData();
}
