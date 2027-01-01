
import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const response = (data: object, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return response({ error: "Method not allowed." }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return response({ error: "Authentication required." }, 401);
    }

    const token = authHeader.replace("Bearer ", "").trim();

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return response({ error: "Server configuration error." }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Verify logged-in user
    const { data: authData, error: authError } =
      await admin.auth.getUser(token);

    if (authError || !authData.user) {
      return response({ error: "Invalid or expired session." }, 401);
    }

    const principalId = authData.user.id;

    // Verify Principal role from database
    const { data: principal, error: principalError } = await admin
      .from("profiles")
      .select("role")
      .eq("id", principalId)
      .single();

    if (principalError || principal?.role !== "principal") {
      return response({ error: "Only Principal can delete staff." }, 403);
    }

    const body = await req.json();
    const staffId = body?.staffId;

    if (
      typeof staffId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        staffId,
      )
    ) {
      return response({ error: "Invalid staff ID." }, 400);
    }

    if (staffId === principalId) {
      return response({ error: "You cannot delete your own account." }, 400);
    }

    // Confirm target is a staff account
    const { data: staff, error: staffError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", staffId)
      .single();

    if (staffError || !staff) {
      return response({ error: "Staff account not found." }, 404);
    }

    if (staff.role !== "staff") {
      return response({ error: "Only staff accounts can be deleted." }, 403);
    }

    // Delete Auth account; linked profile should cascade if FK uses ON DELETE CASCADE
    const { error: deleteError } =
      await admin.auth.admin.deleteUser(staffId);

    if (deleteError) {
      console.error("Staff deletion failed:", deleteError.message);
      return response({ error: "Could not delete staff account." }, 500);
    }

    return response({
      success: true,
      message: "Staff account deleted successfully.",
    });
  } catch (error) {
    console.error("Delete staff error:", error);
    return response({ error: "Unexpected server error." }, 500);
  }
});
