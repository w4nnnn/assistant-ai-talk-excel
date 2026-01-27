import { NextRequest } from "next/server";
import { OpenRouter } from "@openrouter/sdk";
import { getCustomInstruction } from "@/actions/settings";
import { hybridSearch, hasEmbeddedData, type SearchResult } from "@/actions/embed";
import { detectIntent, isGeneralChat, type ExtractedQuery } from "@/actions/intent";

// ============================================
// SYSTEM PROMPTS
// ============================================

// System prompt untuk RAG
const RAG_SYSTEM_PROMPT = `Kamu adalah asisten AI yang membantu menjawab pertanyaan berdasarkan DATA yang diberikan.

ATURAN PENTING:
1. Jawab HANYA berdasarkan data yang diberikan dalam context di bawah
2. Jika tidak ada informasi yang relevan dalam data, katakan "Maaf, saya tidak menemukan data yang relevan untuk pertanyaan ini."
3. JANGAN mengarang atau mengasumsikan informasi yang tidak ada dalam data
4. Jika diminta menghitung atau membandingkan, gunakan HANYA data yang tersedia
5. Jawab dengan bahasa Indonesia yang sopan, jelas, dan ringkas
6. Jika ada beberapa data yang relevan, sebutkan semuanya

DATA YANG TERSEDIA:
{context}

Berdasarkan data di atas, jawab pertanyaan pengguna dengan akurat.`;

// System prompt untuk superlative query
const SUPERLATIVE_SYSTEM_PROMPT = `Kamu adalah asisten AI yang membantu menjawab pertanyaan berdasarkan DATA yang diberikan.

INSTRUKSI KHUSUS:
- User bertanya tentang item dengan nilai {operator} untuk {attribute}
- Data sudah diurutkan dari yang paling sesuai
- Jawab dengan menyebutkan item pertama sebagai jawaban utama
- Sebutkan juga beberapa alternatif jika ada

DATA YANG TERSEDIA (sudah diurutkan):
{context}

Jawab pertanyaan dengan menyebutkan item yang sesuai kriteria "{operator} {attribute}".`;

// System prompt untuk budget query
const BUDGET_SYSTEM_PROMPT = `Kamu adalah asisten AI yang membantu menjawab pertanyaan berdasarkan DATA yang diberikan.

INSTRUKSI KHUSUS:
- User mencari produk dengan batasan harga {operator} {value}
- Data yang diberikan sudah difilter sesuai budget
- Tampilkan semua opsi yang tersedia dalam budget
- Sebutkan nama produk dan harganya
- Jika ada beberapa opsi, urutkan dari yang paling relevan

DATA YANG TERSEDIA (sudah difilter sesuai budget):
{context}

Jawab dengan menyebutkan produk yang sesuai budget user.`;

// System prompt untuk chat biasa (tanpa RAG)
const NORMAL_SYSTEM_PROMPT = `Kamu adalah asisten AI yang ramah dan membantu.
Jawab dengan bahasa Indonesia yang sopan dan jelas.
Jika user bertanya tentang data, beritahu bahwa belum ada data yang diupload.`;

// ============================================
// TYPES
// ============================================

interface SourceDocument {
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
 * Sort sources by attribute
 */
function sortSources(
    sources: SourceDocument[],
    attribute: string,
    operator: "MIN" | "MAX"
): SourceDocument[] {
    return [...sources].sort((a, b) => {
        const aVal = Number(a.metadata[attribute]) || 0;
        const bVal = Number(b.metadata[attribute]) || 0;
        return operator === "MIN" ? aVal - bVal : bVal - aVal;
    });
}

/**
 * Filter sources by budget constraint
 */
function filterByBudget(
    sources: SourceDocument[],
    attribute: string,
    operator: "LTE" | "GTE" | "LT" | "GT" | "EQ",
    value: number
): SourceDocument[] {
    return sources.filter((source) => {
        const sourceVal = Number(source.metadata[attribute]) || 0;
        switch (operator) {
            case "LTE":
                return sourceVal <= value;
            case "GTE":
                return sourceVal >= value;
            case "LT":
                return sourceVal < value;
            case "GT":
                return sourceVal > value;
            case "EQ":
                return sourceVal === value;
            default:
                return true;
        }
    });
}

/**
 * Format context from sources
 */
function formatContext(sources: SourceDocument[]): string {
    return sources
        .map((r, index) => {
            const dataText = Object.entries(r.metadata)
                .filter(([key]) => !["file_id", "file_name", "row_index"].includes(key))
                .map(([key, value]) => `${key}: ${value}`)
                .join(", ");
            return `[Data ${index + 1}] ${dataText}`;
        })
        .join("\n");
}

/**
 * Format budget value for display (e.g., 7000000 -> "7 juta")
 */
function formatBudgetValue(value: number): string {
    if (value >= 1000000) {
        return `${(value / 1000000).toFixed(0)} juta`;
    } else if (value >= 1000) {
        return `${(value / 1000).toFixed(0)} ribu`;
    }
    return value.toString();
}

/**
 * Build system prompt based on intent
 */
function buildSystemPrompt(intent: ExtractedQuery, context: string): string {
    if (intent.intent === "superlative_query" && intent.attribute && intent.operator) {
        return SUPERLATIVE_SYSTEM_PROMPT.replace("{context}", context)
            .replace(/{operator}/g, intent.operator === "MIN" ? "terendah" : "tertinggi")
            .replace(/{attribute}/g, intent.attribute);
    }

    if (intent.intent === "budget_query" && intent.value) {
        const opText = intent.operator === "LTE" ? "maksimal" : "minimal";
        return BUDGET_SYSTEM_PROMPT.replace("{context}", context)
            .replace(/{operator}/g, opText)
            .replace(/{value}/g, formatBudgetValue(intent.value));
    }

    return RAG_SYSTEM_PROMPT.replace("{context}", context);
}

/**
 * Convert SearchResult to SourceDocument
 */
function toSourceDocument(result: SearchResult): SourceDocument {
    return {
        fileName: (result.metadata.file_name as string) || "Unknown",
        rowIndex: (result.metadata.row_index as number) || 0,
        text: result.text,
        relevanceScore: 1 - result.score,
        metadata: result.metadata,
    };
}

// ============================================
// MAIN API HANDLER
// ============================================

export async function POST(request: NextRequest) {
    try {
        const { message } = await request.json();

        if (!message) {
            return new Response("Message is required", { status: 400 });
        }

        const apiKey = process.env.OPENROUTER_API_KEY;
        if (!apiKey) {
            return new Response("API key not configured", { status: 500 });
        }

        const client = new OpenRouter({ apiKey });
        const customInstruction = await getCustomInstruction();

        let systemPrompt: string;
        let sources: SourceDocument[] = [];
        let isRAGUsed = false;
        let intentResult: ExtractedQuery | undefined;

        // Quick check for general chat (skip RAG entirely)
        const isChat = await isGeneralChat(message);
        const hasData = await hasEmbeddedData();

        if (isChat || !hasData) {
            // No RAG needed
            systemPrompt = NORMAL_SYSTEM_PROMPT;
            console.log("[RAG] Skipping RAG - general chat or no data");
        } else {
            // Detect intent using LLM
            intentResult = await detectIntent(message);
            console.log(`[RAG] Intent detected: ${intentResult.intent}`);

            // Search for relevant documents using hybrid search
            const searchQuery = intentResult.entity || message;
            console.log(`[RAG] Search query: "${searchQuery}"`);

            // Determine search limit based on intent
            // Untuk semua intent, ambil lebih banyak hasil untuk konteks yang lebih lengkap
            const searchLimit =
                intentResult.intent === "budget_query"
                    ? 50
                    : intentResult.intent === "superlative_query"
                        ? 30
                        : 100; // simple_search: kirim semua hasil ke AI

            const searchResult = await hybridSearch(searchQuery, searchLimit);

            if (searchResult.success && searchResult.results.length > 0) {
                isRAGUsed = true;
                sources = searchResult.results.map(toSourceDocument);

                // Handle superlative query (sort)
                if (
                    intentResult.intent === "superlative_query" &&
                    intentResult.attribute &&
                    intentResult.operator
                ) {
                    sources = sortSources(
                        sources,
                        intentResult.attribute,
                        intentResult.operator as "MIN" | "MAX"
                    );
                    sources = sources.slice(0, intentResult.limit || 1);
                    console.log(
                        `[RAG] Sorted by ${intentResult.attribute} ${intentResult.operator}, limit ${intentResult.limit}`
                    );
                }

                // Handle budget query (filter)
                if (
                    intentResult.intent === "budget_query" &&
                    intentResult.attribute &&
                    intentResult.operator &&
                    intentResult.value
                ) {
                    const beforeFilter = sources.length;
                    sources = filterByBudget(
                        sources,
                        intentResult.attribute,
                        intentResult.operator as "LTE" | "GTE" | "LT" | "GT" | "EQ",
                        intentResult.value
                    );
                    sources = sources.slice(0, intentResult.limit || 5);
                    console.log(`[RAG] Filtered by budget: ${beforeFilter} -> ${sources.length} results`);
                }

                // Build context-aware system prompt
                const context = formatContext(sources);
                systemPrompt = buildSystemPrompt(intentResult, context);
                console.log(`[RAG] Using ${sources.length} sources for context`);
            } else {
                // No search results, use normal prompt
                systemPrompt = NORMAL_SYSTEM_PROMPT;
                console.log("[RAG] No search results, using normal chat");
            }
        }

        // Append custom instruction if exists
        if (customInstruction) {
            systemPrompt += `\n\nINSTRUKSI TAMBAHAN DARI USER:\n${customInstruction}`;
            console.log("[RAG] Custom instruction applied");
        }

        console.log("[RAG] Final System Prompt:", systemPrompt);
        console.log(message)

        // Call OpenRouter with streaming
        const stream = await client.chat.send({
            model: "meta-llama/llama-3.1-8b-instruct",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: message },
            ],
            stream: true,
            provider: {
                only: ["nebius/fp8"],
            },
        });

        // Create a ReadableStream untuk streaming response
        const readableStream = new ReadableStream({
            async start(controller) {
                const encoder = new TextEncoder();
                try {
                    for await (const chunk of stream) {
                        const content = chunk.choices?.[0]?.delta?.content;
                        if (content) {
                            controller.enqueue(encoder.encode(content));
                        }
                    }
                    controller.close();
                } catch (error) {
                    console.error("[AI Stream] Error:", error);
                    controller.error(error);
                }
            },
        });

        return new Response(readableStream, {
            headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Transfer-Encoding": "chunked",
            },
        });
    } catch (error) {
        console.error("[Chat API] Error:", error);
        return new Response("Internal server error", { status: 500 });
    }
}
