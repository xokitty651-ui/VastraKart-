import React, { useEffect, useState, useRef } from 'react';
import { Send, MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { DynamicTranslateText } from './DynamicTranslateText';
import type { OrderMessage } from '../types';

interface OrderChatBoxProps {
  orderId: number;
  orderCode: string;
}

export function OrderChatBox({ orderId, orderCode }: OrderChatBoxProps) {
  const { t } = useTranslation();
  const { user, apiFetch, subscribeOrderMessages, pushToast } = useAuth();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ messages: OrderMessage[] }>(`/api/orders/${orderId}/messages`)
      .then((res) => {
        if (active) setMessages(res.messages || []);
      })
      .catch(() => {});

    const unsub = subscribeOrderMessages((payload) => {
      if (payload.orderId !== orderId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === payload.message.id)) return prev;
        return [...prev, payload.message];
      });
    });

    return () => {
      active = false;
      unsub();
    };
  }, [orderId, apiFetch, subscribeOrderMessages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await apiFetch<{ message: OrderMessage }>(`/api/orders/${orderId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      setDraft('');
    } catch (err) {
      pushToast(t('chat.failed'), err instanceof Error ? err.message : t('chat.failed'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--vk-ink)] inline-flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
          {t('chat.subtitle', { code: orderCode })}
        </span>
      </div>

      <div
        ref={scrollRef}
        className="max-h-52 overflow-y-auto space-y-2.5 pr-1"
      >
        {messages.length === 0 ? (
          <p className="text-xs text-[var(--vk-muted)] py-3 text-center">
            {t('chat.empty')}
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div
                key={m.id}
                className={`p-3 rounded-md text-xs max-w-[85%] ${
                  mine
                    ? 'ml-auto bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                    : 'mr-auto bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-ink)]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 mb-1">
                  <span className="font-semibold">
                    {m.sender_name} ({m.sender_role})
                  </span>
                  <span className="font-mono tabular-nums">
                    {new Date(m.created_at).toLocaleTimeString(undefined, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                {mine ? (
                  <p className="leading-relaxed">{m.message}</p>
                ) : (
                  <DynamicTranslateText text={m.message} compact className="leading-relaxed" />
                )}
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSend} className="flex gap-2 pt-1">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t('chat.placeholder')}
          className="flex-1 px-3 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Send className="w-3 h-3" />
          {sending ? t('chat.sending') : t('chat.send')}
        </button>
      </form>
    </div>
  );
}
