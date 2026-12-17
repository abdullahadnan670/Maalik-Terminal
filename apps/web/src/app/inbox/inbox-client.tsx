"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type ConversationSummary = {
  id: string;
  property: { id: string; title: string | null } | null;
  counterparty: { id: string; name: string | null };
  blockedByUserId: string | null;
  lastMessage: { id: string; body: string; createdAt: string } | null;
  unreadCount: number;
};

type MessageItem = {
  id: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  sender?: { id: string; name: string | null; avatarUrl: string | null };
};

function getInitials(name?: string | null): string {
  const source = (name || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatMessageTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-PK", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Karachi",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function InboxClient() {
  const t = useTranslations("inbox");
  const nav = useTranslations("nav");
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialPropertyId = searchParams.get("propertyId");
  const initialServiceRequestId = searchParams.get("serviceRequestId");
  const initialProviderUserId = searchParams.get("providerUserId");

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function poll() {
      try {
        const response = await authenticatedFetch(getApiUrl("/conversations"));
        if (!response.ok) throw new Error("Failed to load conversations");
        const data = (await response.json()) as { items: ConversationSummary[] };
        if (!cancelled) {
          setConversations(data.items);
          setFailed(false);
          setSelectedId((current) =>
            current || initialPropertyId || initialServiceRequestId
              ? current
              : (data.items[0]?.id ?? null),
          );
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void poll();
    const timer = setInterval(() => {
      void poll();
    }, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [initialPropertyId, initialServiceRequestId, reloadKey, user]);

  useEffect(() => {
    if (!user || !selectedId) return;
    let cancelled = false;

    async function fetchMessages() {
      try {
        const response = await authenticatedFetch(
          getApiUrl(`/conversations/${selectedId}/messages`),
        );
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as {
          currentUserId?: string;
          items: MessageItem[];
        };
        if (!cancelled) {
          if (data.currentUserId) setCurrentUserId(data.currentUserId);
          setMessages(data.items);
        }
        await authenticatedFetch(getApiUrl(`/conversations/${selectedId}/read`), {
          method: "POST",
        });
      } catch {
        // Polling retries on next tick.
      }
    }

    void fetchMessages();
    const timer = setInterval(() => {
      void fetchMessages();
    }, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [reloadKey, selectedId, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length]);

  const selected = conversations.find((item) => item.id === selectedId) ?? null;

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setSendError(null);
    setNotice(null);
    try {
      if (selectedId) {
        const response = await authenticatedFetch(
          getApiUrl(`/conversations/${selectedId}/messages`),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ body }),
          },
        );
        if (!response.ok) throw new Error("Send failed");
        const created = (await response.json()) as MessageItem;
        setMessages((current) => [...current, created]);
      } else if (initialPropertyId || initialServiceRequestId) {
        const response = await authenticatedFetch(getApiUrl("/conversations"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(initialPropertyId ? { propertyId: initialPropertyId } : {}),
            ...(initialServiceRequestId ? { serviceRequestId: initialServiceRequestId } : {}),
            ...(initialProviderUserId ? { providerUserId: initialProviderUserId } : {}),
            message: body,
          }),
        });
        if (!response.ok) throw new Error("Start inquiry failed");
        const data = (await response.json()) as { conversationId: string };
        setSelectedId(data.conversationId);
        setReloadKey((k) => k + 1);
      }
      setDraft("");
    } catch {
      setSendError(t("sendFailed"));
    } finally {
      setSending(false);
    }
  }

  async function toggleBlock() {
    if (!selected) return;
    const nextBlocked = !selected.blockedByUserId;
    const response = await authenticatedFetch(getApiUrl(`/conversations/${selected.id}/block`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blocked: nextBlocked }),
    });
    if (response.ok) {
      setReloadKey((k) => k + 1);
    }
  }

  async function reportConversation() {
    if (!selected) return;
    const response = await authenticatedFetch(getApiUrl("/reports"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "conversation",
        targetId: selected.id,
        reason: "Abusive or spam messages",
      }),
    });
    if (response.ok) setNotice(t("reported"));
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-body">{t("signInPrompt")}</p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href={`/sign-in?returnTo=${encodeURIComponent(initialPropertyId ? `/inbox?propertyId=${initialPropertyId}` : "/inbox")}`}
        >
          {nav("signIn")}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-body">{t("description")}</p>
      </header>

      {loading ? (
        <p className="text-muted" role="status">
          {t("loading")}
        </p>
      ) : failed ? (
        <p className="text-red-700" role="alert">
          {t("loadFailed")}
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Conversation list sidebar */}
          <aside className="flex max-h-[600px] flex-col gap-1.5 overflow-y-auto rounded-2xl border border-line bg-white p-3 shadow-xs">
            {conversations.length === 0 ? (
              <p className="p-4 text-center text-sm text-muted">{t("empty")}</p>
            ) : (
              conversations.map((item) => {
                const active = item.id === selectedId;
                const name = item.counterparty.name ?? item.property?.title ?? t("title");
                return (
                  <button
                    className={`flex items-start gap-3 rounded-xl border p-3 text-start transition ${
                      active ? "border-brand bg-brand-soft" : "border-transparent hover:bg-surface"
                    }`}
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    type="button"
                  >
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        active ? "bg-brand text-white" : "bg-surface text-ink"
                      }`}
                    >
                      {getInitials(name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-ink">{name}</span>
                        {item.unreadCount > 0 && (
                          <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
                            {item.unreadCount}
                          </span>
                        )}
                      </div>
                      {item.property?.title && (
                        <p className="truncate text-xs font-medium text-brand">
                          {item.property.title}
                        </p>
                      )}
                      {item.lastMessage && (
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {item.lastMessage.body}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Active conversation thread */}
          <div className="flex h-[600px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xs">
            {selected || initialPropertyId || initialServiceRequestId ? (
              <>
                {selected ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/50 px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">
                        {getInitials(selected.counterparty.name)}
                      </span>
                      <div>
                        <h2 className="font-semibold text-ink">
                          {selected.counterparty.name ?? t("title")}
                        </h2>
                        {selected.property && (
                          <Link
                            className="text-xs font-medium text-brand hover:underline"
                            href={`/properties/${selected.property.id}`}
                          >
                            {selected.property.title ?? t("viewListing")}
                          </Link>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        className="min-h-9 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-surface"
                        onClick={() => void toggleBlock()}
                        type="button"
                      >
                        {selected.blockedByUserId ? t("unblock") : t("block")}
                      </button>
                      <button
                        className="min-h-9 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                        onClick={() => void reportConversation()}
                        type="button"
                      >
                        {t("reportConversation")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="border-b border-line bg-surface/50 px-5 py-3.5">
                    <h2 className="font-semibold text-ink">{t("newInquiryTitle")}</h2>
                  </div>
                )}

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
                  {messages.map((msg) => {
                    const isMe = currentUserId
                      ? msg.senderUserId === currentUserId
                      : selected
                        ? msg.senderUserId !== selected.counterparty.id
                        : false;
                    const senderName = isMe
                      ? t("you")
                      : (msg.sender?.name ?? selected?.counterparty.name ?? t("title"));
                    const timeLabel = formatMessageTime(msg.createdAt);

                    return (
                      <div
                        className={`flex max-w-[80%] items-end gap-2 ${
                          isMe ? "self-end flex-row-reverse" : "self-start"
                        }`}
                        key={msg.id}
                      >
                        {!isMe && (
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface text-[11px] font-bold text-ink">
                            {getInitials(senderName)}
                          </span>
                        )}
                        <div className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                          <span className="mb-1 px-1 text-[11px] font-medium text-muted">
                            {senderName}
                            {timeLabel ? ` · ${timeLabel}` : ""}
                          </span>
                          <div
                            className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                              isMe
                                ? "rounded-ee-sm bg-brand text-white"
                                : "rounded-es-sm border border-line bg-surface text-ink"
                            }`}
                          >
                            <p className="whitespace-pre-line">{msg.body}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {selected?.blockedByUserId && (
                    <p className="text-center text-sm text-red-700" role="alert">
                      {t("blockedNotice")}
                    </p>
                  )}
                  {notice && (
                    <p className="text-center text-sm text-verified" role="status">
                      {notice}
                    </p>
                  )}
                  {sendError && (
                    <p className="text-center text-sm text-red-700" role="alert">
                      {sendError}
                    </p>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  className="flex items-center gap-2 border-t border-line bg-surface/30 p-3.5"
                  onSubmit={(event) => void handleSend(event)}
                >
                  <input
                    className="min-h-11 flex-1 rounded-full border border-line bg-white px-4 text-sm focus:border-brand focus:outline-none"
                    disabled={Boolean(selected?.blockedByUserId) || sending}
                    maxLength={2000}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={t("messagePlaceholder")}
                    value={draft}
                  />
                  <button
                    className="min-h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-50"
                    disabled={Boolean(selected?.blockedByUserId) || sending || !draft.trim()}
                    type="submit"
                  >
                    {sending ? t("sending") : t("send")}
                  </button>
                </form>
              </>
            ) : (
              <p className="m-auto text-sm text-muted">{t("selectConversation")}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
