import ollama from "ollama";
import { VECTOR_DIMENSIONS } from "./index";

const EMBED_MODEL = "nomic-embed-text";

/**
 * Generate embedding for a single text
 */
export async function generateEmbedding(text: string): Promise<number[]> {
    try {
        const response = await ollama.embed({
            model: EMBED_MODEL,
            input: text,
        });

        if (!response.embeddings || response.embeddings.length === 0) {
            throw new Error("No embedding returned from Ollama");
        }

        return response.embeddings[0];
    } catch (error) {
        console.error("[Embedding] Error generating embedding:", error);
        throw error;
    }
}

/**
 * Generate embeddings for multiple texts (batch)
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
        console.log(`[Embedding] Generating embeddings for ${texts.length} texts...`);

        const response = await ollama.embed({
            model: EMBED_MODEL,
            input: texts,
        });

        if (!response.embeddings || response.embeddings.length === 0) {
            throw new Error("No embeddings returned from Ollama");
        }

        console.log(`[Embedding] Generated ${response.embeddings.length} embeddings`);
        return response.embeddings;
    } catch (error) {
        console.error("[Embedding] Error generating embeddings:", error);
        throw error;
    }
}

/**
 * Classify columns into text and number columns
 * Text columns will be used for embedding, number columns for filtering
 */
export function classifyColumns(
    headers: string[],
    rows: Record<string, unknown>[]
): { textColumns: string[]; numberColumns: string[] } {
    const textColumns: string[] = [];
    const numberColumns: string[] = [];

    // Sample some rows to determine column types
    const sampleSize = Math.min(10, rows.length);
    const sampleRows = rows.slice(0, sampleSize);

    for (const header of headers) {
        let numericCount = 0;
        let textCount = 0;

        for (const row of sampleRows) {
            const value = row[header];

            if (value === null || value === undefined || value === "") {
                continue;
            }

            const strValue = String(value).trim();

            // Check if it's a number (including formatted numbers)
            const cleanedNumber = strValue.replace(/[,.\s]/g, "");
            if (!isNaN(Number(cleanedNumber)) && cleanedNumber !== "") {
                numericCount++;
            } else {
                textCount++;
            }
        }

        // If more than 70% of values are numeric, treat as number column
        if (numericCount > sampleSize * 0.7) {
            numberColumns.push(header);
        } else {
            textColumns.push(header);
        }
    }

    return { textColumns, numberColumns };
}

/**
 * Create embedding text from row data
 * Combines text columns into a single searchable string
 */
export function createEmbeddingText(
    row: Record<string, unknown>,
    textColumns: string[]
): string {
    const parts: string[] = [];

    for (const col of textColumns) {
        const value = row[col];
        if (value !== null && value !== undefined && value !== "") {
            parts.push(`${col}: ${value}`);
        }
    }

    return parts.join(". ");
}

/**
 * Validate embedding dimensions
 */
export function validateEmbedding(embedding: number[]): boolean {
    return Array.isArray(embedding) && embedding.length === VECTOR_DIMENSIONS;
}
