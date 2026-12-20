'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  History,
  Loader2,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AppRole, IntegrationStatus } from '@/types/zarnix';
import { formatArabicDate } from '@/lib/format';
import {
  AUDIT_ACTION_AR,
  downloadCsv,
  ROLE_META,
  type AdminAuditLog,
  type NotifyFn,
} from './admin-types';
import {
  AdminPageHeader,
  EmptyState,
  StatusBadge,
} from './admin-ui';

interface StaffRoleRow {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
  profiles?: { full_name?: string; phone?: string; email?: string } | null;
}

const RBAC_MATRIX: { cap: string; super_admin: boolean; admin: boolean; support: boolean; customer: boolean }[] = [
  { cap: 'إدارة المنتجات والتصنيفات والبنرات', super_admin: true, admin: true, support: false, customer: false },
  { cap: 'تعديل الطلبات والتسليمات والملفات', super_admin: true, admin: true, support: false, customer: false },
  { cap: 'تعديل أرصدة المحافظ يدوياً', super_admin: true, admin: true, support: false, customer: false },
  { cap: 'الرد على تذاكر الدعم الفني', super_admin: true, admin: true, support: true, customer: false },
  { cap: 'منح/سحب صلاحية admin و super_admin', super_admin: true, admin: false, support: false, customer: false },
  { cap: 'تعديل إعدادات المتجر والسياسات', super_admin: true, admin: true, support: false, customer: false },
];

export function AdminRolesView({
  accessToken,
  isStaffReady,
  onNotify,
}: {
  accessToken: string | null;
  isStaffReady: boolean;
  onNotify: NotifyFn;
}) {
  const [items, setItems] = useState<StaffRoleRow[]>([]);
  const [targetUserId, setTargetUserId] = useState('');
  const [role, setRole] = useState<AppRole>('support');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!isStaffReady || !accessToken) return;
    const res = await fetch('/api/admin/roles', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: StaffRoleRow[] };
    setItems(data.items ?? []);
  }, [accessToken, isStaffReady]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ user_id: targetUserId.trim(), role }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || 'تعذر منح الصلاحية', 'error');
        return;
      }
      onNotify('تم منح الصلاحية وتوثيقها في سجل التدقيق', 'success');
      setTargetUserId('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!accessToken) return;
    const res = await fetch(`/api/admin/roles?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      onNotify(data.error || 'تعذرت إزالة الصلاحية', 'error');
      return;
    }
    onNotify('تمت إزالة الصلاحية', 'success');
    await load();
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="الأدوار والصلاحيات (RBAC)"
        subtitle="إدارة فريق العمل وضبط حدود الوصول المحمية على مستوى الخادم وRLS."
      />

      {/* Permission Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
        <div className="border-b border-slate-100 px-4 py-3 text-sm font-black text-[#17183F]">
          مصفوفة الصلاحيات الأمنية
        </div>
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2.5">الصلاحية</th>
              <th className="px-3 py-2.5 text-center">super_admin</th>
              <th className="px-3 py-2.5 text-center">admin</th>
              <th className="px-3 py-2.5 text-center">support</th>
              <th className="px-3 py-2.5 text-center">customer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {RBAC_MATRIX.map((row) => (
              <tr key={row.cap}>
                <td className="px-4 py-2.5 font-bold text-[#17183F]">{row.cap}</td>
                {(['super_admin', 'admin', 'support', 'customer'] as const).map((r) => (
                  <td key={r} className="px-3 py-2.5 text-center font-black">
                    {row[r] ? <span className="text-emerald-600">✓</span> : <span className="text-slate-300">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!isStaffReady ? (
        <EmptyState icon={ShieldCheck} title="بانتظار ربط Supabase" description="سجّل دخول super_admin لإدارة أدوار الفريق." />
      ) : (
        <>
          <form onSubmit={handleAssign} className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap gap-2.5 text-xs">
            <input
              type="text"
              required
              dir="ltr"
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              placeholder="User UUID (من قسم المستخدمين)"
              className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-2 font-mono"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AppRole)}
              className="rounded-xl border border-slate-200 px-3 py-2 font-bold"
            >
              <option value="support">دعم فني (support)</option>
              <option value="admin">مدير (admin)</option>
              <option value="super_admin">مدير عام (super_admin)</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#702BE8] px-4 py-2 font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>منح الصلاحية</span>
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3">المستخدم</th>
                  <th className="px-4 py-3">الهاتف</th>
                  <th className="px-4 py-3">الدور</th>
                  <th className="px-4 py-3 text-left">إزالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const meta = ROLE_META[item.role] ?? ROLE_META.customer;
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5 font-bold text-[#17183F]">{item.profiles?.full_name || '—'}</td>
                      <td className="px-4 py-2.5 tabular-nums" dir="ltr">{item.profiles?.phone || '—'}</td>
                      <td className="px-4 py-2.5"><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></td>
                      <td className="px-4 py-2.5 text-left">
                        <button
                          type="button"
                          onClick={() => void handleRevoke(item.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminAuditView({
  accessToken,
  isStaffReady,
}: {
  accessToken: string | null;
  isStaffReady: boolean;
}) {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [tableFilter, setTableFilter] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isStaffReady || !accessToken) return;
    const params = new URLSearchParams();
    if (tableFilter !== 'all') params.set('table', tableFilter);
    const res = await fetch(`/api/admin/settings?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = (await res.json()) as { auditLogs?: AdminAuditLog[] };
    setLogs(data.auditLogs ?? []);
  }, [accessToken, isStaffReady, tableFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title={`سجل التدقيق الأمني (${logs.length})`}
        subtitle="سجل غير قابل للتعديل يوثّق كل عملية إدارية ومالية مع الفاعل والسبب والتفاصيل."
        actions={
          logs.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'zarnix-audit-log.csv',
                  ['العملية', 'الجدول', 'المعرّف', 'الفاعل', 'السبب', 'التاريخ'],
                  logs.map((l) => [l.action, l.target_table, l.target_id ?? '', l.profiles?.full_name ?? '', l.reason ?? '', l.created_at])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>تصدير CSV</span>
            </button>
          )
        }
      />

      {!isStaffReady ? (
        <EmptyState icon={History} title="بانتظار ربط قاعدة البيانات" description="سيظهر سجل التدقيق الكامل فور ربط Supabase." />
      ) : (
        <>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {['all', 'products', 'orders', 'profiles', 'wallet_ledger', 'coupons', 'banners', 'user_roles', 'app_settings'].map((tbl) => (
              <button
                key={tbl}
                type="button"
                onClick={() => setTableFilter(tbl)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                  tableFilter === tbl ? 'bg-[#702BE8] text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {tbl === 'all' ? 'الكل' : tbl}
              </button>
            ))}
          </div>
          {logs.length === 0 ? (
            <EmptyState icon={History} title="لا توجد عمليات مطابقة" />
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-xs">
              {logs.map((l) => (
                <div key={l.id} className="p-3.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => (prev === l.id ? null : l.id))}
                    className="flex w-full items-center justify-between gap-2 text-right"
                  >
                    <div className="min-w-0">
                      <span className="font-black text-[#17183F]">{AUDIT_ACTION_AR[l.action] ?? l.action}</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="font-mono text-[11px] text-[#5B21B6]">{l.target_table}</span>
                      {l.reason && <p className="text-slate-500 mt-0.5">{l.reason}</p>}
                    </div>
                    <div className="shrink-0 text-left">
                      <p className="font-bold text-slate-600">{l.profiles?.full_name || 'إدارة'}</p>
                      <p className="text-[10px] text-slate-400">{formatArabicDate(l.created_at)}</p>
                    </div>
                  </button>
                  {expanded === l.id && (l.before_state || l.after_state) ? (
                    <pre
                      dir="ltr"
                      className="max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-[10px] text-emerald-300"
                    >
                      {JSON.stringify({ before: l.before_state, after: l.after_state }, null, 2)}
                    </pre>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function AdminSettingsView({
  accessToken,
  isStaffReady,
  status,
  onNotify,
}: {
  accessToken: string | null;
  isStaffReady: boolean;
  status: IntegrationStatus;
  onNotify: NotifyFn;
}) {
  const [storeName, setStoreName] = useState('MIZA - ميزا شوب');
  const [tagline, setTagline] = useState('كل ما تحتاجه في عالم التطبيقات والويب');
  const [supportEmail, setSupportEmail] = useState('support@zarnixstore.ly');
  const [supportPhone, setSupportPhone] = useState('+218');
  const [topupMin, setTopupMin] = useState('10');
  const [topupMax, setTopupMax] = useState('5000');
  const [mypayNotice, setMypayNotice] = useState('تتم عمليات شحن المحفظة تلقائياً بعد تأكيد بوابة MyPay.');
  const [privacyPolicy, setPrivacyPolicy] = useState('');
  const [termsPolicy, setTermsPolicy] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isStaffReady || !accessToken) return;
    let cancelled = false;
    fetch('/api/admin/settings', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => r.json())
      .then((data: { settings?: Array<{ key: string; value: Record<string, unknown> }> }) => {
        if (cancelled) return;
        const sp = data.settings?.find((s) => s.key === 'store_public')?.value;
        if (sp) {
          if (typeof sp.name === 'string') setStoreName(sp.name);
          if (typeof sp.tagline_ar === 'string') setTagline(sp.tagline_ar);
          if (typeof sp.support_email === 'string') setSupportEmail(sp.support_email);
          if (typeof sp.support_phone === 'string') setSupportPhone(sp.support_phone);
        }
        const pp = data.settings?.find((s) => s.key === 'payments_public')?.value;
        if (pp) {
          if (typeof pp.topup_min_lyd === 'number') setTopupMin(String(pp.topup_min_lyd));
          if (typeof pp.topup_max_lyd === 'number') setTopupMax(String(pp.topup_max_lyd));
          if (typeof pp.mypay_notice_ar === 'string') setMypayNotice(pp.mypay_notice_ar);
        }
        const pol = data.settings?.find((s) => s.key === 'policies_public')?.value;
        if (pol) {
          if (typeof pol.privacy_ar === 'string') setPrivacyPolicy(pol.privacy_ar);
          if (typeof pol.terms_ar === 'string') setTermsPolicy(pol.terms_ar);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [accessToken, isStaffReady]);

  const saveKey = async (key: 'store_public' | 'payments_public' | 'policies_public', value: Record<string, unknown>) => {
    if (!isStaffReady || !accessToken) {
      onNotify('حفظ الإعدادات يتطلب ربط Supabase وتسجيل دخول المدير.', 'error');
      return;
    }
    setSavingKey(key);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ key, value }),
      });
      if (!res.ok) {
        onNotify('تعذر حفظ الإعدادات', 'error');
        return;
      }
      onNotify('تم حفظ الإعدادات وتوثيقها في سجل التدقيق', 'success');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="إعدادات المتجر والتكاملات"
        subtitle="مراقبة جاهزية Supabase و Resala و MyPay، وتخصيص بيانات المتجر والسياسات وحدود الشحن."
      />

      {/* Integration Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { name: 'Supabase PostgreSQL & Auth', ok: status.supabaseConfigured, desc: 'قاعدة البيانات والمصادقة والتخزين' },
          { name: 'Resala Send SMS Hook', ok: status.resalaConfigured, desc: 'رسائل التحقق OTP الرسمية' },
          { name: 'MyPay Gateway & Webhook', ok: status.mypayConfigured, desc: `${status.enabledPaymentMethods.length} وسائل دفع مفعلة` },
        ].map((srv) => (
          <div key={srv.name} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Settings className="h-4 w-4 text-[#702BE8]" />
              <StatusBadge tone={srv.ok ? 'green' : 'amber'}>{srv.ok ? 'متصل' : 'بانتظار المفاتيح'}</StatusBadge>
            </div>
            <p className="text-sm font-black text-[#17183F]">{srv.name}</p>
            <p className="text-[11px] text-slate-500">{srv.desc}</p>
          </div>
        ))}
      </div>

      {/* Store General Settings */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
        <h2 className="text-sm font-black text-[#17183F]">بيانات المتجر العامة</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block font-bold text-slate-600">
            اسم المتجر
            <input type="text" value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
          </label>
          <label className="block font-bold text-slate-600">
            الشعار الفرعي
            <input type="text" value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
          </label>
          <label className="block font-bold text-slate-600">
            بريد الدعم
            <input type="email" dir="ltr" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
          </label>
          <label className="block font-bold text-slate-600">
            رقم الدعم
            <input type="text" dir="ltr" value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
          </label>
        </div>
        <button
          type="button"
          disabled={savingKey === 'store_public'}
          onClick={() => void saveKey('store_public', { name: storeName, tagline_ar: tagline, support_email: supportEmail, support_phone: supportPhone })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#702BE8] px-5 py-2 font-extrabold text-white"
        >
          {savingKey === 'store_public' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>حفظ بيانات المتجر</span>
        </button>
      </div>

      {/* Payments Public Limits */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
        <h2 className="text-sm font-black text-[#17183F]">إعدادات شحن المحفظة (الظاهرة للعملاء)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block font-bold text-slate-600">
            الحد الأدنى للشحن (LYD)
            <input type="number" value={topupMin} onChange={(e) => setTopupMin(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums" />
          </label>
          <label className="block font-bold text-slate-600">
            الحد الأقصى للشحن (LYD)
            <input type="number" value={topupMax} onChange={(e) => setTopupMax(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums" />
          </label>
        </div>
        <label className="block font-bold text-slate-600">
          ملاحظة الدفع للعميل
          <input type="text" value={mypayNotice} onChange={(e) => setMypayNotice(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
        </label>
        <button
          type="button"
          disabled={savingKey === 'payments_public'}
          onClick={() => void saveKey('payments_public', { topup_min_lyd: Number(topupMin), topup_max_lyd: Number(topupMax), mypay_notice_ar: mypayNotice })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#702BE8] px-5 py-2 font-extrabold text-white"
        >
          {savingKey === 'payments_public' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>حفظ إعدادات الدفع</span>
        </button>
      </div>

      {/* Policies */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
        <h2 className="text-sm font-black text-[#17183F]">السياسات والشروط القانونية</h2>
        <label className="block font-bold text-slate-600">
          سياسة الخصوصية
          <textarea rows={3} value={privacyPolicy} onChange={(e) => setPrivacyPolicy(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
        </label>
        <label className="block font-bold text-slate-600">
          الشروط وضوابط التسليم والملكية
          <textarea rows={3} value={termsPolicy} onChange={(e) => setTermsPolicy(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
        </label>
        <button
          type="button"
          disabled={savingKey === 'policies_public'}
          onClick={() => void saveKey('policies_public', { privacy_ar: privacyPolicy, terms_ar: termsPolicy })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#702BE8] px-5 py-2 font-extrabold text-white"
        >
          {savingKey === 'policies_public' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>حفظ السياسات</span>
        </button>
      </div>
    </div>
  );
}
