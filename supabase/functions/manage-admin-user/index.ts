import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALL_SECTIONS = ['home', 'res', 'mods', 'ord', 'req', 'sup', 'vot', 'str', 'win', 'msg', 'usr', 'acc', 'log', 'ctl'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') || '';

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: callerData, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !callerData?.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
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
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const displayName = String(body.display_name || '').trim().slice(0, 40);
      const roleLabel = String(body.role_label || 'مشرف').trim().slice(0, 40);
      const makeSuper = Boolean(body.is_super_admin) && Boolean(callerProfile.is_super_admin);
      const sections = Array.isArray(body.allowed_sections)
        ? body.allowed_sections.filter((s: string) => ALL_SECTIONS.includes(s))
        : [];

      if (!email || password.length < 8 || !displayName) {
        return new Response(JSON.stringify({ error: 'Invalid email, password (min 8), or name' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!callerProfile.is_super_admin && (sections.includes('acc') || sections.includes('ctl'))) {
        return new Response(JSON.stringify({ error: 'Only Super Admin can grant acc/ctl sections' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      });

      if (createErr || !created.user) {
        return new Response(JSON.stringify({ error: createErr?.message || 'Failed to create auth user' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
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
        return new Response(JSON.stringify({ error: insertErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true, user_id: created.user.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update') {
      const targetId = String(body.user_id || '');
      if (!targetId) {
        return new Response(JSON.stringify({ error: 'Missing user_id' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: targetRow } = await adminClient
        .from('admin_users')
        .select('user_id, is_super_admin')
        .eq('user_id', targetId)
        .maybeSingle();

      if (!targetRow) {
        return new Response(JSON.stringify({ error: 'Target account not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!callerProfile.is_super_admin && (targetRow.is_super_admin || targetId === callerData.user.id)) {
        return new Response(JSON.stringify({ error: 'Only Super Admin can edit Super Admin or own acc permissions' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.display_name === 'string') updates.display_name = body.display_name.trim().slice(0, 40);
      if (typeof body.role_label === 'string') updates.role_label = body.role_label.trim().slice(0, 40);
      if (typeof body.is_active === 'boolean') updates.is_active = body.is_active;
      if (Array.isArray(body.allowed_sections)) {
        const clean = body.allowed_sections.filter((s: string) => ALL_SECTIONS.includes(s));
        if (!callerProfile.is_super_admin && (clean.includes('acc') || clean.includes('ctl'))) {
          return new Response(JSON.stringify({ error: 'Only Super Admin can grant acc/ctl' }), {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        updates.allowed_sections = clean;
      }
      if (typeof body.is_super_admin === 'boolean' && callerProfile.is_super_admin) {
        updates.is_super_admin = body.is_super_admin;
        if (body.is_super_admin) updates.allowed_sections = ALL_SECTIONS;
      }
      if (typeof body.password === 'string' && body.password.length >= 8) {
        await adminClient.auth.admin.updateUserById(targetId, { password: body.password });
      }

      const { error: updErr } = await adminClient.from('admin_users').update(updates).eq('user_id', targetId);
      if (updErr) {
        return new Response(JSON.stringify({ error: updErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete') {
      const targetId = String(body.user_id || '');
      if (!targetId || targetId === callerData.user.id) {
        return new Response(JSON.stringify({ error: 'Cannot delete self or invalid id' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: targetRow } = await adminClient
        .from('admin_users')
        .select('user_id, is_super_admin')
        .eq('user_id', targetId)
        .maybeSingle();

      if (!callerProfile.is_super_admin && targetRow?.is_super_admin) {
        return new Response(JSON.stringify({ error: 'Only Super Admin can delete a Super Admin' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient.from('admin_users').delete().eq('user_id', targetId);
      await adminClient.auth.admin.deleteUser(targetId);

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
