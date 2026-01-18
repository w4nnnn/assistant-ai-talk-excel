/**
 * Script untuk re-embed semua file yang sudah ada di database
 * Jalankan dengan: npx tsx scripts/reembed-all.ts
 */

import "dotenv/config";
import { db } from "../lib/db";
import { uploadedFiles } from "../lib/db/schema";
import { embedFileData } from "../actions/embed";

async function main() {
    console.log("=".repeat(50));
    console.log("RE-EMBED ALL FILES");
    console.log("=".repeat(50));
    console.log("");

    try {
        // Get all files from database
        const files = await db
            .select({
                id: uploadedFiles.id,
                originalName: uploadedFiles.originalName,
                rowCount: uploadedFiles.rowCount,
            })
            .from(uploadedFiles);

        if (files.length === 0) {
            console.log("❌ Tidak ada file yang ditemukan di database.");
            console.log("   Upload file terlebih dahulu melalui web interface.");
            process.exit(0);
        }

        console.log(`📁 Ditemukan ${files.length} file untuk di-embed:`);
        files.forEach((f, i) => {
            console.log(`   ${i + 1}. ${f.originalName} (${f.rowCount} rows)`);
        });
        console.log("");

        let successCount = 0;
        let failCount = 0;

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const progress = `[${i + 1}/${files.length}]`;

            console.log(`${progress} Memproses: ${file.originalName}...`);

            const result = await embedFileData(file.id);

            if (result.success) {
                successCount++;
                console.log(`   ✅ Berhasil embed ${result.embeddedCount} rows`);
                if (result.textColumns && result.textColumns.length > 0) {
                    console.log(`   📝 Text columns: ${result.textColumns.join(", ")}`);
                }
                if (result.numberColumns && result.numberColumns.length > 0) {
                    console.log(`   🔢 Number columns: ${result.numberColumns.join(", ")}`);
                }
            } else {
                failCount++;
                console.log(`   ❌ Gagal: ${result.error}`);
            }
            console.log("");
        }

        console.log("=".repeat(50));
        console.log("HASIL:");
        console.log(`   ✅ Berhasil: ${successCount} file`);
        console.log(`   ❌ Gagal: ${failCount} file`);
        console.log("=".repeat(50));

        process.exit(failCount > 0 ? 1 : 0);
    } catch (error) {
        console.error("❌ Error:", error);
        process.exit(1);
    }
}

main();
