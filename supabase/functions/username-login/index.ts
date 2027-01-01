  import { createClient } from "npm:@supabase/supabase-js@2";

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  Deno.serve(async (req) => {
    const jsonResponse = (data: object, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      });

    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    let stage = "request";

    try {
      const body = await req.json();
      const { username, password } = body;

      if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        !username.trim() ||
        !password
      ) {
        return jsonResponse({
          error: "Username and password are required.",
        }, 400);
      }

      const normalizedUsername = username.trim().toLowerCase();

      if (
        normalizedUsername.length > 40 ||
        password.length > 128 ||
        !/^[a-z0-9._-]+$/.test(normalizedUsername)
      ) {
        return jsonResponse({
          error: "Invalid username or password.",
        }, 400);
      }

      stage = "environment";

      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

      if (!supabaseUrl || !anonKey || !serviceRoleKey) {
        console.error("Environment variables missing:", {
          url: !!supabaseUrl,
          anonKey: !!anonKey,
          serviceRoleKey: !!serviceRoleKey,
        });

        throw new Error("Server environment is not configured.");
      }

      stage = "admin-client";

      const adminClient = createClient(
        supabaseUrl,
        serviceRoleKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        },
      );

      stage = "profile-lookup";

      const { data: profile, error: profileError } =
        await adminClient
          .from("profiles")
          .select("id")
          .eq("username", normalizedUsername)
          .maybeSingle();

      if (profileError) {
        console.error("Profile lookup failed:", profileError.message);
        return jsonResponse({
          error: "Login service is temporarily unavailable.",
        }, 500);
      }

      if (!profile) {
        console.error("Profile not found for supplied username.");
        return jsonResponse({
          error: "Invalid username or password.",
        }, 401);
      }

      stage = "auth-user-lookup";

      const { data: userData, error: userError } =
        await adminClient.auth.admin.getUserById(profile.id);

      if (userError) {
        console.error("Auth user lookup failed:", userError.message);
        return jsonResponse({
          error: "Login service is temporarily unavailable.",
        }, 500);
      }

      const email = userData?.user?.email;

      if (!email) {
        console.error("Auth user has no email.");
        return jsonResponse({
          error: "Invalid username or password.",
        }, 401);
      }

      stage = "password-verification";

      const authClient = createClient(supabaseUrl, anonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });

      const { data: loginData, error: loginError } =
        await authClient.auth.signInWithPassword({
          email,
          password,
        });

      if (loginError || !loginData.session) {
        console.error(
          "Password verification failed:",
          loginError?.message ?? "Session not returned",
        );

        return jsonResponse({
          error: "Invalid username or password.",
        }, 401);
      }

      console.log("Username login successful.");

      return jsonResponse({
        success: true,
        session: {
          access_token: loginData.session.access_token,
          refresh_token: loginData.session.refresh_token,
        },
      });

    } catch (error) {
      console.error("Username login failed at stage:", stage);
      console.error(
        "Error:",
        error instanceof Error ? error.message : "Unknown error",
      );

      return jsonResponse({
        error: "Login service is temporarily unavailable.",
      }, 500);
    }
  });