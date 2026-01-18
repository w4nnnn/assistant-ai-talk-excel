import { connect, type Connection } from "@lancedb/lancedb";
import path from "path";

export const VECTOR_TABLE_NAME = "document_vectors";
export const VECTOR_DIMENSIONS = 768; // nomic-embed-text dimensions

// Singleton connection
let lanceDbConnection: Connection | null = null;

/**
 * Get or create LanceDB connection
 */
export async function getLanceDB(): Promise<Connection> {
    if (lanceDbConnection) {
        return lanceDbConnection;
    }

    const dbPath = path.join(process.cwd(), "data", "lancedb");
    console.log(`[LanceDB] Connecting to: ${dbPath}`);

    lanceDbConnection = await connect(dbPath);
    console.log("[LanceDB] Connected successfully");

    return lanceDbConnection;
}

/**
 * Check if vector table exists
 */
export async function hasVectorTable(): Promise<boolean> {
    try {
        const db = await getLanceDB();
        const tables = await db.tableNames();
        return tables.includes(VECTOR_TABLE_NAME);
    } catch {
        return false;
    }
}

/**
 * Get total document count in vector table
 */
export async function getVectorCount(): Promise<number> {
    try {
        const db = await getLanceDB();
        const tables = await db.tableNames();
        
        if (!tables.includes(VECTOR_TABLE_NAME)) {
            return 0;
        }

        const table = await db.openTable(VECTOR_TABLE_NAME);
        return await table.countRows();
    } catch {
        return 0;
    }
}
