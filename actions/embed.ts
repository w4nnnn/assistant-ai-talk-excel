"use server";

import Fuse, { type FuseResult } from "fuse.js";
import { getLanceDB, VECTOR_TABLE_NAME } from "@/lib/lancedb";
import {
    generateEmbeddings,
    generateEmbedding,
    classifyColumns,
    createEmbeddingText,
} from "@/lib/lancedb/embeddings";
import { db } from "@/lib/db";
import { uploadedFiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

// ============================================
// TYPES
// ============================================

export type EmbedResult = {
    success: boolean;
    message: string;
    embeddedCount?: number;
    textColumns?: string[];
    numberColumns?: string[];
    error?: string;
};

// Type untuk dokumen di LanceDB
type DocumentRecord = {
    id: string;
    file_id: number;
    row_index: number;
    text: string;
    vector: number[];
    metadata: string; // JSON string
    [key: string]: unknown; // Index signature for LanceDB compatibility
};

// Type untuk hasil search
export type SearchResult = {
    id: string;
    text: string;
    score: number;
    metadata: Record<string, unknown>;
    source: "vector" | "fuzzy" | "hybrid";
};

// Type untuk raw hasil dari LanceDB
type LanceDBRow = {
    id: string;
    text: string;
    metadata: string;
    _distance: number;
    file_id: number;
    row_index: number;
    vector: number[];
};

// Type untuk searchable data dalam fuzzy search
type SearchableData = {
    id: string;
    text: string;
    metadata: Record<string, unknown>;
    searchText: string;
};

// ============================================
// EMBED FILE DATA
// ============================================

/**
 * Embed data dari file yang sudah diupload ke LanceDB
 */
export async function embedFileData(fileId: number): Promise<EmbedResult> {
    try {
        console.log(`[Embed] Starting embedding for file_id: ${fileId}`);

        // 1. Ambil data file dari SQLite
        const file = await db
            .select()
            .from(uploadedFiles)
            .where(eq(uploadedFiles.id, fileId))
            .limit(1);

        if (file.length === 0) {
            return {
                success: false,
                message: "File tidak ditemukan",
                error: "FILE_NOT_FOUND",
            };
        }

        const { headers, data: rows, originalName } = file[0];

        if (!rows || rows.length === 0) {
            return {
                success: false,
                message: "File tidak memiliki data",
                error: "NO_DATA",
            };
        }

        // 2. Klasifikasi kolom (teks vs angka)
        const { textColumns, numberColumns } = classifyColumns(
            headers as string[],
            rows as Record<string, unknown>[]
        );

        if (textColumns.length === 0) {
            return {
                success: false,
                message: "Tidak ada kolom teks yang bisa di-embed",
                textColumns: [],
                numberColumns,
                error: "NO_TEXT_COLUMNS",
            };
        }

        console.log(`[Embed] File: ${originalName}`);
        console.log(`[Embed] Text columns: ${textColumns.join(", ")}`);
        console.log(`[Embed] Number columns: ${numberColumns.join(", ")}`);

        // 3. Buat teks untuk embedding
        const textsToEmbed: string[] = [];
        const rowsData = rows as Record<string, unknown>[];

        for (const row of rowsData) {
            const text = createEmbeddingText(row, textColumns);
            textsToEmbed.push(text);
        }

        // 4. Generate embeddings (batch)
        console.log(`[Embed] Generating embeddings for ${textsToEmbed.length} rows...`);
        const embeddings = await generateEmbeddings(textsToEmbed);
        console.log(`[Embed] Generated ${embeddings.length} embeddings`);

        // 5. Siapkan data untuk LanceDB
        const documents: DocumentRecord[] = rowsData.map((row, index) => {
            // Buat metadata dari semua kolom
            const metadata: Record<string, unknown> = {
                file_id: fileId,
                file_name: originalName,
            };

            // Tambahkan semua kolom ke metadata
            for (const col of headers as string[]) {
                metadata[col] = row[col];
            }

            return {
                id: `${fileId}_${index}`,
                file_id: fileId,
                row_index: index,
                text: textsToEmbed[index],
                vector: embeddings[index],
                metadata: JSON.stringify(metadata),
            };
        });

        // 6. Simpan ke LanceDB
        const lanceDb = await getLanceDB();

        // Cek apakah tabel sudah ada
        const tableNames = await lanceDb.tableNames();

        if (tableNames.includes(VECTOR_TABLE_NAME)) {
            // Hapus data lama untuk file ini dan tambah yang baru
            const table = await lanceDb.openTable(VECTOR_TABLE_NAME);

            // Hapus existing data untuk file ini
            await table.delete(`file_id = ${fileId}`);

            // Tambah data baru
            await table.add(documents);
            console.log(`[Embed] Added ${documents.length} documents to existing table`);
        } else {
            // Buat tabel baru
            await lanceDb.createTable(VECTOR_TABLE_NAME, documents);
            console.log(`[Embed] Created new table with ${documents.length} documents`);
        }

        return {
            success: true,
            message: `Berhasil embed ${documents.length} baris data`,
            embeddedCount: documents.length,
            textColumns,
            numberColumns,
        };
    } catch (error) {
        console.error("[Embed] Error:", error);
        return {
            success: false,
            message: "Gagal melakukan embedding",
            error: error instanceof Error ? error.message : "UNKNOWN_ERROR",
        };
    }
}

// ============================================
// SEARCH FUNCTIONS
// ============================================

/**
 * Pencarian semantic di LanceDB
 */
export async function searchSimilar(
    query: string,
    limit: number = 5,
    fileId?: number
): Promise<{
    success: boolean;
    results: Array<{
        text: string;
        score: number;
        metadata: Record<string, unknown>;
    }>;
    error?: string;
}> {
    try {
        const lanceDb = await getLanceDB();
        const tableNames = await lanceDb.tableNames();

        if (!tableNames.includes(VECTOR_TABLE_NAME)) {
            return {
                success: false,
                results: [],
                error: "Belum ada data yang di-embed",
            };
        }

        // Generate embedding untuk query
        const queryVector = await generateEmbedding(query);

        const table = await lanceDb.openTable(VECTOR_TABLE_NAME);

        // Buat query
        let searchQuery = table.vectorSearch(queryVector).limit(limit);

        // Filter by file_id jika ada
        if (fileId !== undefined) {
            searchQuery = searchQuery.where(`file_id = ${fileId}`);
        }

        const results = await searchQuery.toArray();

        return {
            success: true,
            results: results.map((r: LanceDBRow) => ({
                text: r.text as string,
                score: r._distance as number,
                metadata: JSON.parse(r.metadata as string),
            })),
        };
    } catch (error) {
        console.error("[Search] Error:", error);
        return {
            success: false,
            results: [],
            error: error instanceof Error ? error.message : "UNKNOWN_ERROR",
        };
    }
}

/**
 * Hybrid Search - Kombinasi Vector Search + Fuzzy Search + Exact Match
 * Lebih toleran terhadap typo dan variasi penulisan
 * Dengan filter relevansi untuk menghindari hasil yang tidak relevan
 */
export async function hybridSearch(
    query: string,
    limit: number = 5,
    fileId?: number
): Promise<{
    success: boolean;
    results: SearchResult[];
    error?: string;
}> {
    try {
        console.log(`[Hybrid Search] Query: "${query}"`);

        const queryLower = query.toLowerCase().trim();

        const lanceDb = await getLanceDB();
        const tableNames = await lanceDb.tableNames();

        if (!tableNames.includes(VECTOR_TABLE_NAME)) {
            return {
                success: false,
                results: [],
                error: "Belum ada data yang di-embed",
            };
        }

        const table = await lanceDb.openTable(VECTOR_TABLE_NAME);

        // 1. VECTOR SEARCH (Semantic)
        const queryVector = await generateEmbedding(query);

        // Ambil lebih banyak untuk filtering
        let vectorQuery = table.vectorSearch(queryVector).limit(limit * 4);
        if (fileId !== undefined) {
            vectorQuery = vectorQuery.where(`file_id = ${fileId}`);
        }

        const vectorResults = await vectorQuery.toArray();
        console.log(`[Hybrid Search] Vector results (raw): ${vectorResults.length}`);

        // 2. FUZZY SEARCH (Keyword + Typo tolerance)
        // Ambil semua data untuk fuzzy search dan exact match
        let allDataQuery = table.query().limit(1000);
        if (fileId !== undefined) {
            allDataQuery = allDataQuery.where(`file_id = ${fileId}`);
        }
        const allData = await allDataQuery.toArray();

        // Konversi ke format yang bisa di-search
        const searchableData: SearchableData[] = allData.map((row: LanceDBRow) => {
            const metadata = JSON.parse(row.metadata as string);
            return {
                id: row.id as string,
                text: row.text as string,
                metadata,
                // Gabungkan text dari semua field untuk fuzzy search
                searchText: Object.values(metadata)
                    .filter((v): v is string | number => typeof v === "string" || typeof v === "number")
                    .map(v => String(v))
                    .join(" "),
            };
        });

        // 2a. EXACT/SUBSTRING MATCH (Prioritas tertinggi)
        const exactMatches: Array<{ data: SearchableData; matchType: "exact" | "substring" }> = [];

        for (const data of searchableData) {
            const textLower = data.text.toLowerCase();
            const searchTextLower = data.searchText.toLowerCase();

            // Cek exact word match
            const words = searchTextLower.split(/\s+/);
            const hasExactWord = words.some(word => word === queryLower);

            if (hasExactWord) {
                exactMatches.push({ data, matchType: "exact" });
                console.log(`[Hybrid Search] Exact match: ${data.id}`);
            } else if (textLower.includes(queryLower) || searchTextLower.includes(queryLower)) {
                exactMatches.push({ data, matchType: "substring" });
                console.log(`[Hybrid Search] Substring match: ${data.id}`);
            }
        }
        console.log(`[Hybrid Search] Exact/Substring matches: ${exactMatches.length}`);

        // 2b. Setup Fuse.js dengan konfigurasi fuzzy yang lebih toleran
        const fuse = new Fuse(searchableData, {
            keys: [
                { name: "text", weight: 0.5 },
                { name: "searchText", weight: 0.5 },
            ],
            threshold: 0.3, // Lebih strict: 0 = exact match, 1 = match anything
            distance: 50, // Kurangi toleransi jarak
            includeScore: true,
            minMatchCharLength: 2,
            ignoreLocation: true, // Cari di seluruh string, tidak hanya di awal
        });

        const fuzzyResults = fuse.search(query);
        console.log(`[Hybrid Search] Fuzzy results: ${fuzzyResults.length}`);

        // 3. COMBINE & DEDUPLICATE dengan prioritas:
        // 1. Exact match (score tertinggi)
        // 2. Substring match
        // 3. Fuzzy match dengan score bagus
        // 4. Vector match HANYA jika juga ada di fuzzy/exact
        const combined = new Map<string, SearchResult & { hybridScore: number }>();

        // Exact matches dengan score tertinggi (1.0)
        exactMatches.forEach((item, index) => {
            const { data, matchType } = item;
            const baseScore = matchType === "exact" ? 1.0 : 0.9;
            const positionBonus = (1 - index / Math.max(exactMatches.length, 1)) * 0.05;

            combined.set(data.id, {
                id: data.id,
                text: data.text,
                score: 0, // distance 0 = best
                metadata: data.metadata,
                source: "hybrid",
                hybridScore: baseScore + positionBonus,
            });
        });

        // Fuzzy results dengan filter score (tanpa limit)
        const filteredFuzzyResults = fuzzyResults.filter(r => (r.score || 1) < 0.5);
        filteredFuzzyResults.forEach((r: FuseResult<SearchableData>, index: number) => {
            const id = r.item.id;
            const fuzzyScore = (1 - (r.score || 0)) * 0.7;
            const totalFuzzy = Math.max(filteredFuzzyResults.length, 1);
            const positionBonus = (1 - index / totalFuzzy) * 0.05;

            const existing = combined.get(id);
            if (existing) {
                // Boost jika sudah ada dari exact match
                existing.hybridScore = Math.max(existing.hybridScore, fuzzyScore + positionBonus);
            } else {
                combined.set(id, {
                    id,
                    text: r.item.text,
                    score: r.score || 0,
                    metadata: r.item.metadata,
                    source: "fuzzy",
                    hybridScore: fuzzyScore + positionBonus,
                });
            }
        });

        // Vector results - HANYA BOOST hasil yang sudah ada, atau tambahkan dengan score rendah
        // Filter berdasarkan distance threshold (lower = more similar)
        const VECTOR_DISTANCE_THRESHOLD = 0.8; // Hanya terima jika distance < 0.8

        vectorResults
            .filter((r: LanceDBRow) => (r._distance as number) < VECTOR_DISTANCE_THRESHOLD)
            .forEach((r: LanceDBRow, index: number) => {
                const id = r.id as string;
                const distance = r._distance as number;
                // Vector score: 0.3 max contribution
                const vectorScore = (1 - distance) * 0.3;
                const positionBonus = (1 - index / (limit * 4)) * 0.02;

                const existing = combined.get(id);
                if (existing) {
                    // Boost score jika juga ditemukan di vector search
                    existing.hybridScore += vectorScore * 0.1;
                    console.log(`[Hybrid Search] Vector boost: ${id}`);
                } else {
                    // ADD: Masukkan hasil vector search jika belum ada
                    // Parse metadata
                    let metadata = {};
                    try {
                        metadata = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
                    } catch (e) {
                        console.error("[Hybrid Search] Metadata parse error", e);
                    }

                    combined.set(id, {
                        id,
                        text: r.text as string,
                        score: distance, // raw distance
                        metadata: metadata as Record<string, unknown>,
                        source: "vector",
                        hybridScore: vectorScore + positionBonus, // Vector matches have lower base score than exact matches
                    });
                }
            });

        console.log(`[Hybrid Search] Combined results: ${combined.size}`);

        // 4. SORT (tanpa limit - kirim semua hasil yang relevan ke AI)
        const sortedResults = Array.from(combined.values())
            .sort((a, b) => b.hybridScore - a.hybridScore)
            .map(({ hybridScore, ...rest }) => ({
                ...rest,
                score: 1 - hybridScore, // Konversi kembali ke distance-like score
            }));

        console.log(`[Hybrid Search] Final results: ${sortedResults.length}`);

        // Jika tidak ada hasil yang relevan
        if (sortedResults.length === 0) {
            console.log(`[Hybrid Search] No relevant results found for query: "${query}"`);
        }

        return {
            success: true,
            results: sortedResults,
        };
    } catch (error) {
        console.error("[Hybrid Search] Error:", error);
        return {
            success: false,
            results: [],
            error: error instanceof Error ? error.message : "UNKNOWN_ERROR",
        };
    }
}

// ============================================
// DELETE EMBEDDINGS
// ============================================

/**
 * Hapus embeddings untuk file tertentu
 */
export async function deleteFileEmbeddings(fileId: number): Promise<{
    success: boolean;
    message: string;
    deletedCount?: number;
}> {
    try {
        console.log(`[Delete Embeddings] Menghapus embeddings untuk file_id: ${fileId}`);

        const lanceDb = await getLanceDB();
        const tableNames = await lanceDb.tableNames();

        if (!tableNames.includes(VECTOR_TABLE_NAME)) {
            console.log("[Delete Embeddings] Tabel tidak ditemukan, tidak ada yang dihapus");
            return { success: true, message: "Tidak ada data embedding", deletedCount: 0 };
        }

        const table = await lanceDb.openTable(VECTOR_TABLE_NAME);

        // Hitung jumlah data sebelum delete
        const beforeCount = await table.countRows();
        console.log(`[Delete Embeddings] Total rows sebelum delete: ${beforeCount}`);

        // Hapus data dengan filter file_id
        await table.delete(`file_id = ${fileId}`);

        // Hitung jumlah data setelah delete
        const afterCount = await table.countRows();
        console.log(`[Delete Embeddings] Total rows setelah delete: ${afterCount}`);

        const deletedCount = beforeCount - afterCount;
        console.log(`[Delete Embeddings] Berhasil menghapus ${deletedCount} embeddings`);

        return {
            success: true,
            message: `Berhasil menghapus ${deletedCount} embeddings`,
            deletedCount,
        };
    } catch (error) {
        console.error("[Delete Embeddings] Error:", error);
        return {
            success: false,
            message: error instanceof Error ? error.message : "UNKNOWN_ERROR",
        };
    }
}

// ============================================
// CHECK EMBEDDED DATA
// ============================================

/**
 * Check apakah ada data yang sudah di-embed
 */
export async function hasEmbeddedData(): Promise<boolean> {
    try {
        const result = await searchSimilar("test", 1);
        return result.success && result.results.length > 0;
    } catch {
        return false;
    }
}
