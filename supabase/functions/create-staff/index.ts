import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  let createdUserId: string | null = null;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      console.error("Missing required Supabase environment variables.");
      return json({ error: "Server configuration missing." }, 500);
    }

    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Authentication required." }, 401);
    }

    const token = authHeader.slice(7);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      console.error("Staff creation authentication failed:", authError?.message);
      return json({ error: "Invalid session. Please log in again." }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: principal, error: profileError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Principal profile lookup failed:", profileError);
      return json({ error: "Could not verify Principal permissions." }, 500);
    }

    if (principal?.role !== "principal") {
      return json({ error: "Principal access required." }, 403);
    }

    const body = await req.json();

    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return json({
        error: "Username must be 3-30 characters using letters, numbers or underscore.",
      }, 400);
    }

    if (password.length < 8 || password.length > 72) {
      return json({
        error: "Password must be between 8 and 72 characters.",
      }, 400);
    }

    const { data: existing, error: existingError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();

    if (existingError) {
      console.error("Username lookup failed:", existingError);
      return json({ error: "Could not check username availability." }, 500);
    }

    if (existing) {
      return json({ error: "Username already exists." }, 409);
    }

    const internalEmail =
      `${crypto.randomUUID()}@staff.dastarkhwan.invalid`;

    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
        user_metadata: { username },
      });

    if (createError || !created.user) {
      console.error("Auth staff creation failed:", createError);
      return json({
        error: createError?.message || "Could not create staff account.",
      }, 400);
    }

    createdUserId = created.user.id;

    const { error: insertError } = await adminClient
      .from("profiles")
      .insert({
        id: created.user.id,
        username,
        role: "staff",
      });

    if (insertError) {
      console.error("Staff profile insert failed:", insertError);

      await adminClient.auth.admin.deleteUser(created.user.id);
      createdUserId = null;

      return json({
        error: `Profile creation failed: ${insertError.message}`,
        code: insertError.code,
      }, 500);
    }

    console.log("Staff account created successfully:", username);

    return json({
      success: true,
      message: "Staff account created successfully.",
      staff: {
        id: created.user.id,
        username,
        role: "staff",
      },
    }, 201);

  } catch (error) {
    console.error("Create staff error:", error);

    return json({
      error: error instanceof Error
        ? error.message
        : "Unexpected server error.",
    }, 500);
  }
});