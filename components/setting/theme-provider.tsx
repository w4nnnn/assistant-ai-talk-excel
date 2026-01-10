"use client";

import * as React from "react";
import { type ColorTheme, COLOR_THEMES } from "@/lib/db/schema";
import { updateColorTheme } from "@/actions/settings";

interface ColorThemeContextType {
    colorTheme: ColorTheme;
    setColorTheme: (theme: ColorTheme, shouldSave?: boolean) => Promise<void>;
    saveThemeToDb: () => Promise<void>;
    themes: readonly ColorTheme[];
}

const ColorThemeContext = React.createContext<ColorThemeContextType | undefined>(undefined);

interface ColorThemeProviderProps {
    children: React.ReactNode;
    initialTheme: ColorTheme;
}

export function ColorThemeProvider({ children, initialTheme }: ColorThemeProviderProps) {
    const [colorTheme, setColorThemeState] = React.useState<ColorTheme>(initialTheme);

    const setColorTheme = React.useCallback(async (theme: ColorTheme, shouldSave: boolean = true) => {
        // Update UI immediately (Preview)
        setColorThemeState(theme);

        // Update in database only if requested
        if (shouldSave) {
            await updateColorTheme(theme);
        }
    }, []);

    const saveThemeToDb = React.useCallback(async () => {
        await updateColorTheme(colorTheme);
    }, [colorTheme]);

    // Apply theme class to html element
    React.useEffect(() => {
        const html = document.documentElement;

        // Remove all theme classes
        COLOR_THEMES.forEach((t) => {
            html.classList.remove(`theme-${t}`);
        });

        // Add current theme class
        html.classList.add(`theme-${colorTheme}`);
    }, [colorTheme]);

    return (
        <ColorThemeContext.Provider value={{ colorTheme, setColorTheme, saveThemeToDb, themes: COLOR_THEMES }}>
            {children}
        </ColorThemeContext.Provider>
    );
}

export function useColorTheme() {
    const context = React.useContext(ColorThemeContext);
    if (!context) {
        throw new Error("useColorTheme must be used within ColorThemeProvider");
    }
    return context;
}
