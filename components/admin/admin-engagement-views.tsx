'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { formatArabicDate } from '@/lib/format';
import type { NotifyFn } from './admin-types';
import {
  AdminPageHeader,
  ConfirmModal,
  EmptyState,
  StatusBadge,
} from './admin-ui';

interface AdminReview {
  id: string;
  rating: number;
  comment_ar: string;
  is_visible: boolean;
  is_verified_purchase?: boolean;
  created_at: string;
  products?: { title_ar?: string } | null;
  profiles?: { full_name?: string } | null;
}

interface AdminTicket {
  id: string;
  ticket_number: string;
  subject_ar: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority?: string;
  created_at: string;
  profiles?: { full_name?: string; phone?: string } | null;
  support_messages?: { id: string; message_body: string; is_staff_reply: boolean; created_at: string }[];
}

export function AdminReviewsSupportView({
  accessToken,
  isStaffReady,
  onNotify,
}: {
  accessToken: string | null;
  isStaffReady: boolean;
  onNotify: NotifyFn;
}) {
  const [subTab, setSubTab] = useState<'tickets' | 'reviews'>('tickets');
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [ticketFilter, setTicketFilter] = useState('all');
  const [delReview, setDelReview] = useState<AdminReview | null>(null);

  const load = useCallback(async () => {
    if (!isStaffReady || !accessToken) return;
    const res = await fetch('/api/admin/reviews-support', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = (await res.json()) as { reviews?: AdminReview[]; tickets?: AdminTicket[] };
    setReviews(data.reviews ?? []);
    setTickets(data.tickets ?? []);
  }, [accessToken, isStaffReady]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const filteredTickets =
    ticketFilter === 'all' ? tickets : tickets.filter((t) => t.status === ticketFilter);

  const deleteReview = async () => {
    if (!delReview || !accessToken) return;
    await fetch(`/api/admin/reviews-support?review_id=${encodeURIComponent(delReview.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    onNotify('تم حذف التقييم نهائياً', 'success');
    setDelReview(null);
    await load();
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="التقييمات ومركز الدعم الفني"
        subtitle="الرد على تذاكر العملاء وإدارة حالاتها مع إشعارات فورية، وإشراف كامل على التقييمات الموثقة."
      />

      {!isStaffReady ? (
        <EmptyState icon={MessageSquare} title="بانتظار ربط قاعدة البيانات" description="سجّل دخول فريق الدعم أو الإدارة بعد ربط Supabase." />
      ) : (
        <>
          <div className="flex gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 w-fit">
            <button
              type="button"
              onClick={() => setSubTab('tickets')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                subTab === 'tickets' ? 'bg-[#702BE8] text-white' : 'text-slate-600'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>تذاكر الدعم ({tickets.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('reviews')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                subTab === 'reviews' ? 'bg-[#702BE8] text-white' : 'text-slate-600'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              <span>التقييمات ({reviews.length})</span>
            </button>
          </div>

          {subTab === 'tickets' && (
            <div className="space-y-3">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'all', label: 'الكل' },
                  { id: 'open', label: 'مفتوحة' },
                  { id: 'in_progress', label: 'قيد المتابعة' },
                  { id: 'resolved', label: 'محلولة' },
                  { id: 'closed', label: 'مغلقة' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTicketFilter(f.id)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                      ticketFilter === f.id ? 'bg-[#17183F] text-white' : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {filteredTickets.length === 0 ? (
                <EmptyState icon={MessageSquare} title="لا توجد تذاكر دعم في هذه الحالة" />
              ) : (
                filteredTickets.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-black text-[#17183F]">#{t.ticket_number} — {t.subject_ar}</p>
                        <p className="text-[11px] text-slate-500">
                          {t.profiles?.full_name || 'عميل'} · <span dir="ltr">{t.profiles?.phone || '—'}</span> · {formatArabicDate(t.created_at)}
                        </p>
                      </div>
                      <select
                        value={t.status}
                        onChange={async (e) => {
                          if (!accessToken) return;
                          await fetch('/api/admin/reviews-support', {
                            method: 'PATCH',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${accessToken}`,
                            },
                            body: JSON.stringify({ kind: 'ticket_status', ticket_id: t.id, status: e.target.value }),
                          });
                          onNotify('تم تحديث حالة التذكرة', 'success');
                          await load();
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <option value="open">مفتوحة</option>
                        <option value="in_progress">قيد المتابعة</option>
                        <option value="resolved">محلولة</option>
                        <option value="closed">مغلقة</option>
                      </select>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto rounded-xl bg-slate-50 p-2.5">
                      {(t.support_messages ?? []).map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl px-3 py-2 ${
                            m.is_staff_reply ? 'bg-[#F3EDFF] text-[#4C1D95]' : 'bg-white border border-slate-200 text-slate-700'
                          }`}
                        >
                          <p className="font-semibold">{m.message_body}</p>
                          <p className="mt-0.5 text-[10px] opacity-70">{m.is_staff_reply ? 'فريق الدعم' : 'العميل'} · {formatArabicDate(m.created_at)}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyText[t.id] ?? ''}
                        onChange={(e) => setReplyText((p) => ({ ...p, [t.id]: e.target.value }))}
                        placeholder="اكتب رد فريق الدعم..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-[#702BE8]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const body = replyText[t.id]?.trim();
                          if (!body || !accessToken) return;
                          await fetch('/api/admin/reviews-support', {
                            method: 'PATCH',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${accessToken}`,
                            },
                            body: JSON.stringify({
                              kind: 'ticket_reply',
                              ticket_id: t.id,
                              message_body: body,
                              status: 'in_progress',
                            }),
                          });
                          setReplyText((p) => ({ ...p, [t.id]: '' }));
                          onNotify('تم إرسال الرد وإشعار العميل', 'success');
                          await load();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#702BE8] px-4 py-2 font-bold text-white"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>إرسال</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === 'reviews' &&
            (reviews.length === 0 ? (
              <EmptyState icon={Star} title="لا توجد تقييمات مرسلة بعد" />
            ) : (
              <div className="space-y-2.5">
                {reviews.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-[#17183F]">{r.products?.title_ar}</span>
                        <StatusBadge tone="amber">{r.rating} / 5</StatusBadge>
                        <StatusBadge tone={r.is_visible ? 'green' : 'slate'}>
                          {r.is_visible ? 'ظاهر' : 'مخفي'}
                        </StatusBadge>
                      </div>
                      <p className="mt-1.5 text-slate-600">{r.comment_ar}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {r.profiles?.full_name || 'عميل'} · {formatArabicDate(r.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!accessToken) return;
                          await fetch('/api/admin/reviews-support', {
                            method: 'PATCH',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${accessToken}`,
                            },
                            body: JSON.stringify({
                              kind: 'review_visibility',
                              review_id: r.id,
                              is_visible: !r.is_visible,
                            }),
                          });
                          onNotify(r.is_visible ? 'تم إخفاء التقييم' : 'تم إظهار التقييم', 'success');
                          await load();
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-bold"
                      >
                        {r.is_visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{r.is_visible ? 'إخفاء' : 'إظهار'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDelReview(r)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </>
      )}

      <ConfirmModal
        open={Boolean(delReview)}
        title="حذف التقييم؟"
        description="سيتم حذف هذا التقييم نهائياً وإعادة حساب متوسط تقييم المنتج تلقائياً."
        confirmLabel="حذف"
        onConfirm={() => void deleteReview()}
        onCancel={() => setDelReview(null)}
      />
    </div>
  );
}

interface NotificationLog {
  id: string;
  title_ar: string;
  body_ar: string;
  category: string;
  is_read: boolean;
  created_at: string;
  profiles?: { full_name?: string; phone?: string } | null;
}

export function AdminNotificationsView({
  accessToken,
  isStaffReady,
  onNotify,
}: {
  accessToken: string | null;
  isStaffReady: boolean;
  onNotify: NotifyFn;
}) {
  const [items, setItems] = useState<NotificationLog[]>([]);
  const [mode, setMode] = useState<'all' | 'single'>('all');
  const [userId, setUserId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<
    'general' | 'promo' | 'order' | 'wallet' | 'security' | 'support'
  >('promo');
  const [sendPush, setSendPush] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!isStaffReady || !accessToken) return;
    const res = await fetch('/api/admin/notifications', {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'ZarnixStore',
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const data = (await res.json()) as { items?: NotificationLog[] };
    setItems(data.items ?? []);
  }, [accessToken, isStaffReady]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSending(true);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'ZarnixStore',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          target_mode: mode,
          ...(mode === 'single' ? { user_id: userId.trim() } : {}),
          title_ar: title,
          body_ar: body,
          category,
          send_push: sendPush,
        }),
      });
      const data = (await res.json()) as {
        count?: number;
        push?: { sent?: number };
        error?: string;
      };
      if (!res.ok) {
        onNotify(data.error || 'تعذر إرسال الإشعار', 'error');
        return;
      }
      const pushNote = sendPush && data.push?.sent ? ` (ووصل Web Push إلى ${data.push.sent} جهاز)` : '';
      onNotify(`تم إرسال الإشعار الفوري إلى ${data.count ?? 1} عميل${pushNote}`, 'success');
      setTitle('');
      setBody('');
      await load();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="بث الإشعارات الفورية"
        subtitle="أرسل إشعاراً مباشراً لعميل محدد أو بثاً جماعياً لكل العملاء النشطين عبر Supabase Realtime."
      />

      {!isStaffReady ? (
        <EmptyState icon={Bell} title="بانتظار ربط قاعدة البيانات" description="سجّل دخول المدير لإرسال إشعارات فورية للعملاء." />
      ) : (
        <>
          <form onSubmit={handleSend} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'all' | 'single')}
                className="rounded-xl border border-slate-200 px-3 py-2 font-bold"
              >
                <option value="all">جميع العملاء النشطين</option>
                <option value="single">عميل محدد (UUID)</option>
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="rounded-xl border border-slate-200 px-3 py-2 font-bold"
              >
                <option value="promo">عرض / تسويق</option>
                <option value="general">إشعار عام</option>
                <option value="order">طلب</option>
                <option value="wallet">محفظة</option>
                <option value="security">تنبيه أمان</option>
                <option value="support">دعم فني</option>
              </select>
              {mode === 'single' && (
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="User UUID"
                  className="rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              )}
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان الإشعار..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold"
            />
            <textarea
              rows={2}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="نص الإشعار الذي سيصل للعميل..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
                className="h-4 w-4 rounded accent-[#702BE8]"
              />
              <span>إرسال إشعار فوري للخارج (Web Push) لأجهزة العملاء المفعّلة</span>
            </label>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#702BE8] px-5 py-2.5 font-extrabold text-white"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>إرسال الإشعار الآن</span>
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-100 px-4 py-3 text-sm font-black text-[#17183F]">
              سجل آخر الإشعارات المرسلة ({items.length})
            </div>
            {items.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">لا توجد إشعارات مرسلة بعد.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {items.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-2 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#17183F]">{n.title_ar}</p>
                      <p className="text-slate-600 mt-0.5">{n.body_ar}</p>
                      <p className="text-[10px] text-slate-400 mt-1">
                        إلى: {n.profiles?.full_name || n.profiles?.phone || 'عميل'} · {n.is_read ? 'مقروء' : 'غير مقروء'}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-400">{formatArabicDate(n.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
