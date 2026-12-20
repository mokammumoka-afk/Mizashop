import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaff, writeAuditLog } from '@/lib/admin-auth';

const updateOrderSchema = z.object({
  order_id: z.string().uuid(),
  status: z.enum(['processing', 'preparing', 'ready_for_delivery', 'delivered', 'cancelled', 'refunded']).optional(),
  internal_notes: z.string().max(1000).nullable().optional(),
  item_update: z
    .object({
      order_item_id: z.string().uuid(),
      delivery_status: z.enum(['processing', 'preparing', 'ready_for_delivery', 'delivered', 'cancelled', 'refunded']),
      delivery_url: z.string().max(500).nullable().optional(),
      live_site_url: z.string().max(500).nullable().optional(),
      storage_file_path: z.string().max(500).nullable().optional(),
      hosting_started_at: z.string().nullable().optional(),
      hosting_expires_at: z.string().nullable().optional(),
      admin_access_notes: z.string().max(2000).nullable().optional(),
    })
    .optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin', 'admin', 'support']);
  if (auth instanceof NextResponse) return auth;

  const statusFilter = req.nextUrl.searchParams.get('status')?.trim() ?? '';
  const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';

  let query = auth.supabase
    .from('orders')
    .select('*, profiles(full_name, phone, email), order_items(*)')
    .order('created_at', { ascending: false })
    .limit(150);

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }
  if (q) {
    query = query.ilike('order_number', `%${q}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const parsed = updateOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'بيانات تحديث الطلب غير صالحة.' }, { status: 400 });

  const { order_id, status, internal_notes, item_update } = parsed.data;
  const { data: orderRow } = await auth.supabase.from('orders').select('user_id, order_number').eq('id', order_id).single();

  if (status || internal_notes !== undefined) {
    await auth.supabase
      .from('orders')
      .update({
        ...(status ? { status } : {}),
        ...(internal_notes !== undefined ? { internal_notes } : {}),
      })
      .eq('id', order_id);
  }

  if (item_update) {
    const { order_item_id, ...itemFields } = item_update;
    await auth.supabase
      .from('order_items')
      .update({
        ...itemFields,
        ...(itemFields.delivery_status === 'delivered' ? { delivered_at: new Date().toISOString() } : {}),
      })
      .eq('id', order_item_id);
  }

  await writeAuditLog(auth.supabase, {
    actor_id: auth.userId,
    action: 'order_updated',
    target_table: 'orders',
    target_id: order_id,
    after_state: parsed.data,
  });

  if (orderRow && (status === 'ready_for_delivery' || status === 'delivered' || item_update?.delivery_status === 'delivered' || status === 'cancelled' || status === 'refunded')) {
    const title =
      status === 'delivered' || item_update?.delivery_status === 'delivered'
        ? 'تم تسليم طلبك'
        : status === 'ready_for_delivery'
        ? 'أصبح طلبك جاهزاً للتسليم'
        : status === 'refunded'
        ? 'تم استرداد الطلب'
        : 'تم إلغاء الطلب';
    await auth.supabase.from('notifications').insert({
      user_id: orderRow.user_id,
      title_ar: title,
      body_ar: `تم تحديث حالة الطلب رقم ${orderRow.order_number}. يمكنك مراجعة التفاصيل في قسم مشترياتي.`,
      category: 'order',
      action_href: '/?tab=account&section=orders',
    });
  }

  return NextResponse.json({ ok: true });
}
