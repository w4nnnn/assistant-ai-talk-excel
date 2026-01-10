"use client";

import * as React from "react";
import { Bot, Clock7, Smile, User, Zap } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SourcesPanel } from "./sources-panel";
import { MarkdownRenderer } from "./markdown-renderer";
import type { ChatMessage } from "./types";

interface ChatMessagesProps {
    messages: ChatMessage[];
    scrollRef: React.RefObject<HTMLDivElement | null>;
}

export function ChatMessages({ messages, scrollRef }: ChatMessagesProps) {
    return (
        <CardContent className="flex-1 overflow-hidden p-0">
            <ScrollArea className="h-full p-4">
                <div className="flex flex-col gap-4">
                    {messages.map((message, index) => (
                        <div
                            key={index}
                            className={`flex gap-3 ${message.role === "user" ? "flex-row-reverse" : "flex-row"
                                }`}
                        >
                            <Avatar className={`w-8 h-8 border-2 shadow-md ${message.role === "user"
                                ? "bg-primary border-primary/30"
                                : "bg-white border-primary/20"
                                }`}>
                                <AvatarFallback className={
                                    message.role === "user"
                                        ? "bg-primary text-white"
                                        : "bg-white text-primary"
                                }>
                                    {message.role === "user" ? <User className="w-4 h-4" /> : <Smile className="w-4 h-4" />}
                                </AvatarFallback>
                            </Avatar>

                            <div className={`flex flex-col max-w-[80%] ${message.role === "user" ? "items-end" : "items-start"
                                }`}>
                                <div
                                    className={`relative px-4 py-3 rounded-2xl shadow-md ${message.role === "user"
                                        ? "bg-primary text-white rounded-tr-sm shadow-primary/20"
                                        : "bg-white text-gray-700 border border-primary/10 rounded-tl-sm shadow-primary/5"
                                        }`}
                                >
                                    {message.role === "assistant" ? (
                                        message.content ? (
                                            <MarkdownRenderer content={message.content} />
                                        ) : (
                                            // Typing animation when content is empty (streaming)
                                            <div className="flex items-center gap-1">
                                                <span className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                                <span className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                                <span className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                            </div>
                                        )
                                    ) : (
                                        <span className="text-sm">{message.content}</span>
                                    )}
                                </div>

                                {/* Timestamp & Response Time */}
                                <div className={`flex items-center gap-2 mt-1 text-[10px] text-gray-400 ${message.role === "user" ? "flex-row-reverse" : "flex-row"
                                    }`}>
                                    {message.createdAt && (
                                        <Badge
                                            variant="outline"
                                            className="text-[10px] text-primary bg-primary/5 border-primary/20 px-1.5 py-0 flex items-center gap-1"
                                        >
                                            <Clock7 className="w-3 h-3" />
                                            {new Date(message.createdAt).toLocaleDateString("id-ID", {
                                                weekday: "short",
                                                day: "numeric",
                                                month: "short",
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            })}
                                        </Badge>
                                    )}
                                    {message.role === "assistant" && message.responseTime !== undefined && (
                                        <Badge
                                            variant="outline"
                                            className="text-[10px] border-primary/20 text-primary bg-primary/5 px-1.5 py-0"
                                        >
                                            <Zap className="h-2 w-2 mr-0.5" />
                                            {message.responseTime.toFixed(1)}s
                                        </Badge>
                                    )}
                                </div>

                                {/* Sources */}
                                {message.role === "assistant" && message.isRAGUsed && message.sources && message.sources.length > 0 && (
                                    <div className="mt-1">
                                        <SourcesPanel sources={message.sources} />
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}

                    <div ref={scrollRef} />
                </div>
            </ScrollArea>
        </CardContent>
    );
}
