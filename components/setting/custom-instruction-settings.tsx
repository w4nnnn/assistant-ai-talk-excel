"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { MessageSquare, Save, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { getCustomInstruction, updateCustomInstruction } from "@/actions/settings";

export function CustomInstructionSettings() {
    const [instruction, setInstruction] = React.useState("");
    const [isLoading, setIsLoading] = React.useState(true);
    const [isSaving, setIsSaving] = React.useState(false);

    // Load custom instruction on mount
    React.useEffect(() => {
        async function load() {
            try {
                const result = await getCustomInstruction();
                setInstruction(result);
            } catch (error) {
                console.error("Failed to load custom instruction:", error);
            } finally {
                setIsLoading(false);
            }
        }
        load();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const result = await updateCustomInstruction(instruction);
            if (result.success) {
                toast.success(result.message);
            } else {
                toast.error(result.message);
            }
        } catch (error) {
            toast.error("Gagal menyimpan custom instruction");
        } finally {
            setIsSaving(false);
        }
    };

    const handleReset = () => {
        setInstruction("");
    };

    if (isLoading) {
        return (
            <Card className="border-primary/20 bg-white/70 backdrop-blur-xl shadow-xl shadow-primary/5">
                <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="border-primary/20 bg-white/70 backdrop-blur-xl shadow-xl shadow-primary/5">
            <CardHeader>
                <CardTitle className="text-gray-800 flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-primary" />
                    Custom Instruction
                </CardTitle>
                <CardDescription className="text-gray-500">
                    Atur instruksi khusus untuk AI. Instruksi ini akan selalu digunakan saat AI merespons.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="instruction" className="text-gray-700">
                        Instruksi untuk AI
                    </Label>
                    <Textarea
                        id="instruction"
                        placeholder="Contoh: Jawab dengan bahasa formal. Gunakan bullet points untuk daftar. Sertakan emoji yang relevan."
                        value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        rows={5}
                        className="resize-none border-primary/20 focus:border-primary"
                    />
                    <p className="text-xs text-gray-400">
                        Instruksi ini akan ditambahkan ke setiap percakapan dengan AI
                    </p>
                </div>

                <div className="flex gap-2">
                    <Button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="bg-primary hover:bg-primary/90"
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Menyimpan...
                            </>
                        ) : (
                            <>
                                <Save className="h-4 w-4 mr-2" />
                                Simpan
                            </>
                        )}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={handleReset}
                        disabled={isSaving || !instruction}
                        className="border-gray-200 text-gray-600 hover:bg-gray-50"
                    >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Reset
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
