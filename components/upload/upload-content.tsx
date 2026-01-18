"use client";

import { useState, useEffect } from "react";
import { parseFile, saveToDatabase, getUploadedFiles, deleteFile, getExcelSheets } from "@/actions/upload";
import { embedFileData } from "@/actions/embed";
import { toast } from "sonner";
import { Upload } from "lucide-react";

import {
    UploadDropzone,
    SheetSelectorDialog,
    DataPreviewDialog,
    FilesList,
    type ParsedData,
    type SheetInfo,
    type UploadedFileInfo,
    type SaveProgress,
} from "@/components/upload";

export function UploadContent() {
    // State
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [parsedData, setParsedData] = useState<ParsedData | null>(null);
    const [uploadedFiles, setUploadedFiles] = useState<UploadedFileInfo[]>([]);
    const [previewLimit, setPreviewLimit] = useState(10);
    const [isDragging, setIsDragging] = useState(false);
    const [saveProgress, setSaveProgress] = useState<SaveProgress>({ step: 'idle', message: '' });

    // State untuk sheet selection (Excel files)
    const [availableSheets, setAvailableSheets] = useState<SheetInfo[]>([]);
    const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [showSheetSelector, setShowSheetSelector] = useState(false);
    const [activePreviewSheet, setActivePreviewSheet] = useState<string>('');

    // Load uploaded files on mount
    useEffect(() => {
        let isMounted = true;

        async function fetchFiles() {
            const result = await getUploadedFiles();
            if (result.success && isMounted) {
                setUploadedFiles(result.files as UploadedFileInfo[]);
            }
        }

        fetchFiles();

        return () => {
            isMounted = false;
        };
    }, []);

    async function loadUploadedFiles() {
        const result = await getUploadedFiles();
        if (result.success) {
            setUploadedFiles(result.files as UploadedFileInfo[]);
        }
    }

    // ============================================
    // FILE HANDLING
    // ============================================

    async function handleFileSelect(file: File) {
        setIsLoading(true);
        setParsedData(null);
        setShowSheetSelector(false);
        setAvailableSheets([]);
        setSelectedSheets([]);

        const extension = file.name.split(".").pop()?.toLowerCase();

        // Check if it's an Excel file
        if (extension === "xlsx" || extension === "xls") {
            const formData = new FormData();
            formData.append("file", file);

            // Get list of sheets
            const sheetsResult = await getExcelSheets(formData);

            if (sheetsResult.success && sheetsResult.sheets.length > 1) {
                // Multiple sheets - show selector
                setAvailableSheets(sheetsResult.sheets);
                setSelectedSheets([sheetsResult.sheets[0].name]);
                setPendingFile(file);
                setShowSheetSelector(true);
                setIsLoading(false);
                toast.info(`File memiliki ${sheetsResult.sheets.length} sheet. Pilih sheet yang ingin diupload.`);
                return;
            } else if (sheetsResult.success && sheetsResult.sheets.length === 1) {
                // Single sheet - parse directly
                await parseAndPreview(file, [sheetsResult.sheets[0].name]);
                return;
            }
        }

        // CSV or fallback - parse directly
        await parseAndPreview(file);
    }

    async function parseAndPreview(file: File, sheetNames?: string[], activeSheet?: string) {
        setIsLoading(true);

        const formData = new FormData();
        formData.append("file", file);

        const sheetToPreview = activeSheet || sheetNames?.[0];
        const result = await parseFile(formData, sheetToPreview);

        if (result.success && result.data) {
            setParsedData(result.data);
            setActivePreviewSheet(sheetToPreview || '');

            if (!activeSheet) {
                // Hanya tampilkan toast saat pertama kali, bukan saat ganti sheet
                if (sheetNames && sheetNames.length > 1) {
                    toast.success(`Preview sheet "${sheetToPreview}". Total ${sheetNames.length} sheet akan diupload.`);
                } else {
                    toast.success(result.message);
                }
            }
        } else {
            toast.error(result.message);
        }

        setIsLoading(false);
        setShowSheetSelector(false);
    }

    async function handleChangePreviewSheet(sheetName: string) {
        if (pendingFile && sheetName !== activePreviewSheet) {
            setPreviewLimit(10); // Reset preview limit
            await parseAndPreview(pendingFile, selectedSheets, sheetName);
        }
    }

    // ============================================
    // SHEET SELECTION
    // ============================================

    function handleSheetConfirm() {
        if (pendingFile && selectedSheets.length > 0) {
            parseAndPreview(pendingFile, selectedSheets);
        }
    }

    function toggleSheetSelection(sheetName: string) {
        setSelectedSheets(prev => {
            if (prev.includes(sheetName)) {
                const newSelection = prev.filter(s => s !== sheetName);
                return newSelection.length > 0 ? newSelection : prev;
            } else {
                return [...prev, sheetName];
            }
        });
    }

    function toggleSelectAll() {
        if (selectedSheets.length === availableSheets.length) {
            setSelectedSheets([availableSheets[0].name]);
        } else {
            setSelectedSheets(availableSheets.map(s => s.name));
        }
    }

    function handleSheetCancel() {
        setShowSheetSelector(false);
        setPendingFile(null);
        setAvailableSheets([]);
        setSelectedSheets([]);
    }

    // ============================================
    // DRAG & DROP
    // ============================================

    function handleDragOver(e: React.DragEvent) {
        e.preventDefault();
        setIsDragging(true);
    }

    function handleDragLeave(e: React.DragEvent) {
        e.preventDefault();
        setIsDragging(false);
    }

    function handleDrop(e: React.DragEvent) {
        e.preventDefault();
        setIsDragging(false);

        const file = e.dataTransfer.files?.[0];
        if (file) {
            handleFileSelect(file);
        }
    }

    // ============================================
    // SAVE
    // ============================================

    async function handleSave() {
        if (!parsedData) return;

        setIsSaving(true);

        const sheetsToSave = pendingFile && selectedSheets.length > 1
            ? selectedSheets
            : [parsedData.sheetName].filter(Boolean);

        let totalRows = 0;
        let savedCount = 0;
        const savedFileIds: number[] = [];

        // Step 1: Save all files to database
        for (let i = 0; i < (sheetsToSave.length || 1); i++) {
            const sheetName = sheetsToSave[i];
            let dataToSave = parsedData;

            if (sheetsToSave.length > 1 && pendingFile && sheetName) {
                setSaveProgress({
                    step: 'saving',
                    message: `Menyimpan sheet "${sheetName}" (${i + 1}/${sheetsToSave.length})...`
                });

                const formData = new FormData();
                formData.append("file", pendingFile);
                const parseResult = await parseFile(formData, sheetName);

                if (!parseResult.success || !parseResult.data) {
                    toast.error(`Gagal memproses sheet "${sheetName}"`);
                    continue;
                }
                dataToSave = parseResult.data;
            } else {
                setSaveProgress({ step: 'saving', message: 'Menyimpan data ke database...' });
            }

            const saveResult = await saveToDatabase(dataToSave);

            if (!saveResult.success || !saveResult.id) {
                setSaveProgress({ step: 'error', message: saveResult.message });
                toast.error(saveResult.message);
                continue;
            }

            savedCount++;
            totalRows += dataToSave.rowCount;
            savedFileIds.push(saveResult.id);
        }

        if (savedCount === 0) {
            setSaveProgress({ step: 'error', message: 'Tidak ada data yang berhasil disimpan' });
            setIsSaving(false);
            return;
        }

        // Step 2: Embed all saved files
        let embeddedCount = 0;
        let lastTextColumns: string[] = [];
        let lastNumberColumns: string[] = [];

        for (let i = 0; i < savedFileIds.length; i++) {
            const fileId = savedFileIds[i];
            
            setSaveProgress({
                step: 'embedding',
                message: savedFileIds.length > 1
                    ? `Menganalisis & membuat embedding (${i + 1}/${savedFileIds.length})...`
                    : 'Menganalisis kolom & membuat embedding...',
            });

            const embedResult = await embedFileData(fileId);

            if (embedResult.success) {
                embeddedCount++;
                if (embedResult.textColumns) lastTextColumns = embedResult.textColumns;
                if (embedResult.numberColumns) lastNumberColumns = embedResult.numberColumns;
            } else {
                console.error(`[Embed] Failed for file ${fileId}:`, embedResult.error);
                toast.error(`Gagal embedding: ${embedResult.message}`);
            }
        }

        // Step 3: Show final result
        setSaveProgress({
            step: 'done',
            message: sheetsToSave.length > 1
                ? `Berhasil! ${savedCount} sheet, ${totalRows} baris disimpan & di-embed`
                : `Berhasil! ${totalRows} baris disimpan & di-embed`,
            textColumns: lastTextColumns,
            numberColumns: lastNumberColumns,
        });

        toast.success(
            sheetsToSave.length > 1
                ? `${savedCount} sheet berhasil disimpan dan di-embed!`
                : 'Data berhasil disimpan dan di-embed!'
        );

        setTimeout(() => {
            setParsedData(null);
            setPendingFile(null);
            setSelectedSheets([]);
            setSaveProgress({ step: 'idle', message: '' });
        }, 2000);

        await loadUploadedFiles();
        setIsSaving(false);
    }

    function handleCancel() {
        setParsedData(null);
        setPendingFile(null);
        setSelectedSheets([]);
        setSaveProgress({ step: 'idle', message: '' });
    }

    // ============================================
    // DELETE
    // ============================================

    async function handleDelete(id: number) {
        try {
            const result = await deleteFile(id);

            if (result.success) {
                toast.success(result.message);
                await loadUploadedFiles();
            } else {
                toast.error(result.message);
            }
        } catch (error) {
            console.error("[Delete] Error:", error);
            toast.error("Gagal menghapus file");
        }
    }

    // ============================================
    // RENDER
    // ============================================

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center gap-3">
                <div className="p-2.5 bg-primary/10 rounded-xl">
                    <Upload className="h-6 w-6 text-primary" />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Upload Data</h1>
                    <p className="text-sm text-gray-500">Upload dan kelola file data untuk RAG</p>
                </div>
            </div>

            {/* Upload Dropzone */}
            <UploadDropzone
                isLoading={isLoading}
                isDragging={isDragging}
                onFileSelect={handleFileSelect}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
            />

            {/* Sheet Selector Dialog */}
            <SheetSelectorDialog
                open={showSheetSelector && availableSheets.length > 0}
                onOpenChange={(open) => {
                    if (!open) handleSheetCancel();
                }}
                availableSheets={availableSheets}
                selectedSheets={selectedSheets}
                isLoading={isLoading}
                onToggleSheet={toggleSheetSelection}
                onToggleAll={toggleSelectAll}
                onConfirm={handleSheetConfirm}
            />

            {/* Data Preview Dialog */}
            {parsedData && (
                <DataPreviewDialog
                    open={true}
                    onOpenChange={(open) => {
                        if (!open) handleCancel();
                    }}
                    data={parsedData}
                    previewLimit={previewLimit}
                    saveProgress={saveProgress}
                    isSaving={isSaving}
                    isLoading={isLoading}
                    onShowMore={() => setPreviewLimit((prev) => prev + 50)}
                    onSave={handleSave}
                    // Sheet tabs props
                    selectedSheets={selectedSheets}
                    activeSheet={activePreviewSheet}
                    onChangeSheet={handleChangePreviewSheet}
                />
            )}

            {/* Files List */}
            <FilesList
                files={uploadedFiles}
                onDelete={handleDelete}
            />
        </div>
    );
}
