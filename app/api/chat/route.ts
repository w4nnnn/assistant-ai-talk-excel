import { NextRequest } from "next/server";
import { OpenRouter } from "@openrouter/sdk";
import { getAllUploadedData, hasUploadedData } from "@/actions/upload";
import { getCustomInstruction } from "@/actions/settings";

const SYSTEM_PROMPT_WITH_DATA = `Kamu adalah asisten AI yang membantu menjawab pertanyaan berdasarkan DATA yang diberikan.

ATURAN PENTING:
1. Jawab berdasarkan data yang diberikan dalam context di bawah
2. Jika tidak ada informasi yang relevan dalam data, katakan "Maaf, saya tidak menemukan data yang relevan untuk pertanyaan ini."
3. JANGAN mengarang atau mengasumsikan informasi yang tidak ada dalam data
4. Jika diminta menghitung atau membandingkan, gunakan HANYA data yang tersedia
5. Jawab dengan bahasa Indonesia yang sopan, jelas, dan ringkas
6. Jika ada beberapa data yang relevan, sebutkan semuanya

DATA YANG TERSEDIA:
{context}

Berdasarkan data di atas, jawab pertanyaan pengguna dengan akurat.`;

const SYSTEM_PROMPT_NO_DATA = `Kamu adalah asisten AI yang ramah dan membantu.
Jawab dengan bahasa Indonesia yang sopan dan jelas.
Jika user bertanya tentang data, beritahu bahwa belum ada data yang diupload.`;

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

        // Check if there's uploaded data
        const hasData = await hasUploadedData();
        const customInstruction = await getCustomInstruction();
        let systemPrompt: string;

        if (hasData) {
            const dataContext = await getAllUploadedData();
            systemPrompt = SYSTEM_PROMPT_WITH_DATA.replace("{context}", dataContext);
            console.log("[AI Stream] Using full context with uploaded data");
        } else {
            systemPrompt = SYSTEM_PROMPT_NO_DATA;
            console.log("[AI Stream] No data available, using normal chat");
        }

        // Append custom instruction if exists
        if (customInstruction) {
            systemPrompt += `\n\nINSTRUKSI TAMBAHAN DARI USER:\n${customInstruction}`;
            console.log("[AI Stream] Custom instruction applied");
        }

        // Call OpenRouter with stream: true
        const stream = await client.chat.send({
            model: "google/gemini-2.0-flash-001",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: message },
            ],
            stream: true,
            provider: {
                only: ["google-ai-studio"]
            }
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
