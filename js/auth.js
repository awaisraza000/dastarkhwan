import { supabase } from "./supabase.js";

/* =====================================
   DASTARKHWAN — USERNAME AUTHENTICATION
   ===================================== */

const loginForm = document.getElementById("loginForm");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const loginStatus = document.getElementById("loginStatus");
const loginSubmit = document.getElementById("loginSubmit");


/* =====================================
   SHOW MESSAGE
   ===================================== */

function showMessage(message, type = "error") {
    loginStatus.textContent = message;
    loginStatus.className = `form-message ${type}`;
}


/* =====================================
   BUTTON LOADING
   ===================================== */

function setLoading(isLoading) {
    loginSubmit.disabled = isLoading;

    loginSubmit.querySelector("span").textContent =
        isLoading ? "Signing in..." : "Sign In to Dashboard";
}


/* =====================================
   CHECK USER ROLE
   ===================================== */

async function verifyUserRole(user) {

    const { data: profile, error } = await supabase
        .from("profiles")
        .select("role, username")
        .eq("id", user.id)
        .maybeSingle();

    
if (error) {
    console.error("Profile verification failed:", {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint
    });

    throw new Error("Unable to verify your account permissions.");
}
}


/* =====================================
   LOGIN FORM
   ===================================== */

loginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const username = usernameInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    loginStatus.textContent = "";
    loginStatus.className = "form-message";

    if (!username || !password) {
        showMessage("Please enter your username and password.");
        return;
    }

    if (username.length < 3) {
        showMessage("Please enter a valid username.");
        return;
    }

    setLoading(true);

    try {

        /*
         * Secure Edge Function:
         * Resolves username internally and authenticates
         * without exposing the user's email to the browser.
         */

        const { data, error } = await supabase.functions.invoke(
            "username-login",
            {
                body: {
                    username,
                    password
                }
            }
        );

        if (error) {
            throw new Error("Invalid username or password.");
        }

        if (!data || !data.session) {
            throw new Error(
                data?.error || "Login failed. Please try again."
            );
        }

        // Save authenticated Supabase session
        const { data: sessionData, error: sessionError } =
            await supabase.auth.setSession({
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token
            });

        if (sessionError || !sessionData.user) {
            throw new Error("Unable to establish your session.");
        }

        // Verify principal/staff permission
        await verifyUserRole(sessionData.user);

        showMessage("Login successful. Redirecting...", "success");

        setTimeout(() => {
            window.location.href = "dashboard.html";
        }, 700);

    } catch (error) {

        console.error("Login error:", error);

        showMessage(
            error.message || "Something went wrong. Please try again."
        );

    } finally {

        setLoading(false);

    }

});


/* =====================================
   CHECK EXISTING SESSION
   ===================================== */

async function checkExistingSession() {

    const { data: { session } } = await supabase.auth.getSession();

    if (!session) return;

    try {
        await verifyUserRole(session.user);
        window.location.replace("dashboard.html");
    } catch {
        await supabase.auth.signOut();
    }
}

checkExistingSession();