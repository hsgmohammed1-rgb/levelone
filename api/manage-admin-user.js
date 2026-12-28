import { createClient } from '@supabase/supabase-js';

const ALL_SECTIONS = [
  'home', 'res', 'mods', 'ord', 'req', 'sup', 'vot', 'str', 'win', 'msg', 'usr', 'acc', 'log', 'ctl',
];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !secretKey) {
    return res.status(200).json({ ok: false, reason: 'missing_service_key' });
  }

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: callerData, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !callerData?.user) {
      return res.status(401).json({ ok: false, error: 'Invalid session' });
    }

    const { data: callerProfile } = await adminClient
      .from('admin_users')
      .select('is_super_admin, allowed_sections, is_active')
      .eq('user_id', callerData.user.id)
      .single();

    const canManageAcc =
      callerProfile?.is_active &&
      (callerProfile.is_super_admin || callerProfile.allowed_sections?.includes('acc'));

    if (!canManageAcc) {
      return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { action } = body;

    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const displayName = String(body.display_name || '').trim().slice(0, 40);
      const roleLabel = String(body.role_label || 'مشرف').trim().slice(0, 40);
      const makeSuper = Boolean(body.is_super_admin) && Boolean(callerProfile.is_super_admin);
      const sections = Array.isArray(body.allowed_sections)
        ? body.allowed_sections.filter((s) => ALL_SECTIONS.includes(s))
        : [];

      if (!email || password.length < 8 || !displayName) {
        return res.status(400).json({ ok: false, error: 'Invalid email, password (min 8), or name' });
      }
      if (!callerProfile.is_super_admin && (sections.includes('acc') || sections.includes('ctl'))) {
        return res.status(403).json({ ok: false, error: 'Only Super Admin can grant acc/ctl sections' });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      });

      if (createErr || !created?.user) {
        return res.status(400).json({ ok: false, error: createErr?.message || 'Failed to create auth user' });
      }

      const { error: insertErr } = await adminClient.from('admin_users').insert({
        user_id: created.user.id,
        email,
        display_name: displayName,
        role_label: roleLabel,
        is_super_admin: makeSuper,
        allowed_sections: makeSuper ? ALL_SECTIONS : sections,
        is_active: true,
      });

      if (insertErr) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return res.status(400).json({ ok: false, error: insertErr.message });
      }

      return res.status(200).json({ ok: true, user_id: created.user.id });
    }

    if (action === 'update') {
      const targetId = String(body.user_id || '');
      if (!targetId) return res.status(400).json({ ok: false, error: 'Missing user_id' });

      const { data: targetRow } = await adminClient
        .from('admin_users')
        .select('user_id, is_super_admin')
        .eq('user_id', targetId)
        .maybeSingle();

      if (!targetRow) return res.status(404).json({ ok: false, error: 'Target account not found' });
      if (!callerProfile.is_super_admin && (targetRow.is_super_admin || targetId === callerData.user.id)) {
        return res.status(403).json({ ok: false, error: 'Only Super Admin can edit Super Admin or own acc permissions' });
      }

      const nextSections = Array.isArray(body.allowed_sections)
        ? body.allowed_sections.filter((s) => ALL_SECTIONS.includes(s))
        : [];
      if (!callerProfile.is_super_admin && (nextSections.includes('acc') || nextSections.includes('ctl'))) {
        return res.status(403).json({ ok: false, error: 'Only Super Admin can assign acc/ctl' });
      }

      if (body.password && String(body.password).length >= 8) {
        await adminClient.auth.admin.updateUserById(targetId, { password: String(body.password) });
      }

      const { error: updErr } = await adminClient
        .from('admin_users')
        .update({
          display_name: String(body.display_name || '').trim().slice(0, 40) || undefined,
          role_label: String(body.role_label || '').trim().slice(0, 40) || undefined,
          is_active: typeof body.is_active === 'boolean' ? body.is_active : undefined,
          is_super_admin: callerProfile.is_super_admin && typeof body.is_super_admin === 'boolean'
            ? body.is_super_admin
            : undefined,
          allowed_sections: nextSections,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', targetId);

      if (updErr) return res.status(400).json({ ok: false, error: updErr.message });
      return res.status(200).json({ ok: true });
    }

    if (action === 'delete') {
      const targetId = String(body.user_id || '');
      if (!targetId || targetId === callerData.user.id) {
        return res.status(400).json({ ok: false, error: 'Cannot delete self or missing user_id' });
      }
      const { data: targetRow } = await adminClient
        .from('admin_users')
        .select('user_id, is_super_admin')
        .eq('user_id', targetId)
        .maybeSingle();

      if (!targetRow) return res.status(404).json({ ok: false, error: 'Not found' });
      if (targetRow.is_super_admin && !callerProfile.is_super_admin) {
        return res.status(403).json({ ok: false, error: 'Only Super Admin can delete Super Admin' });
      }

      await adminClient.from('admin_users').delete().eq('user_id', targetId);
      await adminClient.auth.admin.deleteUser(targetId);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}
