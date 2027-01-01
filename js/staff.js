import { supabase } from "./supabase.js";

/* =====================================
   DASTARKHWAN — STAFF MANAGEMENT
   ===================================== */

const staffForm = document.getElementById("createStaffForm");
const usernameInput = document.getElementById("staffUsername");
const passwordInput = document.getElementById("staffPassword");
const formMessage = document.getElementById("staffFormMessage");
const createButton = document.getElementById("createStaffButton");

const staffList = document.getElementById("staffList");
const staffListMessage = document.getElementById("staffListMessage");

let isPrincipal = false;


/* =====================================
   MESSAGE
   ===================================== */

function showMessage(element, message, type = "error") {
    if (!element) return;

    element.textContent = message;
    element.className = `dashboard-message ${type}`;
}


/* =====================================
   VERIFY PRINCIPAL
   ===================================== */

async function verifyPrincipal() {
    const {
        data: { session },
        error: sessionError
    } = await supabase.auth.getSession();

    if (sessionError || !session) {
        window.location.replace("login.html");
        return false;
    }

    const { data: profile, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .maybeSingle();

    if (error || !profile || profile.role !== "principal") {
        document.querySelectorAll(".principal-only").forEach(element => {
            element.style.display = "none";
        });

        return false;
    }

    return true;
}


/* =====================================
   CREATE BUTTON LOADING
   ===================================== */

function setCreateLoading(loading) {
    if (!createButton) return;

    createButton.disabled = loading;
    createButton.textContent = loading
        ? "Creating Account..."
        : "Create Staff Account";
}


/* =====================================
   LOAD STAFF DIRECTORY
   ===================================== */

async function loadStaff() {
    if (!staffList || !staffListMessage) return;

    staffList.innerHTML = "";

    showMessage(
        staffListMessage,
        "Loading staff accounts...",
        "info"
    );

    const { data, error } = await supabase
        .from("profiles")
        .select("id, username, created_at")
        .eq("role", "staff")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Staff loading error:", error);

        showMessage(
            staffListMessage,
            "Unable to load staff accounts. Check database permissions."
        );
        return;
    }

    if (!data || data.length === 0) {
        showMessage(
            staffListMessage,
            "No staff accounts have been created yet.",
            "info"
        );
        return;
    }

    showMessage(
        staffListMessage,
        `${data.length} staff account(s) found.`,
        "success"
    );

    data.forEach((staff, index) => {
        const card = document.createElement("div");
        card.className = "staff-list-item";

        const details = document.createElement("div");
        details.className = "staff-details";

        const name = document.createElement("strong");
        name.textContent = staff.username;

        const role = document.createElement("span");
        role.textContent = "Authorized Staff";

        const number = document.createElement("span");
        number.className = "staff-number";
        number.textContent = `Staff ${String(index + 1).padStart(2, "0")}`;

        details.append(name, role, number);

        const actions = document.createElement("div");
        actions.className = "staff-actions";

        const status = document.createElement("span");
        status.className = "staff-status";
        status.textContent = "ACTIVE";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-staff-btn";
        deleteButton.textContent = "Delete";
        deleteButton.dataset.staffId = staff.id;
        deleteButton.dataset.username = staff.username;

        actions.append(status, deleteButton);
        card.append(details, actions);

        staffList.appendChild(card);
    });
}


/* =====================================
   CREATE STAFF ACCOUNT
   ===================================== */

if (staffForm) {
    staffForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!isPrincipal) {
            showMessage(formMessage, "Principal access required.");
            return;
        }

        const username = usernameInput.value.trim().toLowerCase();
        const password = passwordInput.value;

        if (!/^[a-z0-9_]{3,30}$/.test(username)) {
            showMessage(
                formMessage,
                "Username must contain 3-30 letters, numbers or underscores."
            );
            return;
        }

        if (password.length < 8 || password.length > 72) {
            showMessage(
                formMessage,
                "Password must be between 8 and 72 characters."
            );
            return;
        }

        setCreateLoading(true);

        try {
            const { data, error } = await supabase.functions.invoke(
                "create-staff",
                {
                    body: { username, password }
                }
            );

            if (error) throw error;

            if (!data?.success) {
                throw new Error(
                    data?.error || "Staff account creation failed."
                );
            }

            staffForm.reset();

            showMessage(
                formMessage,
                "Staff account created successfully!",
                "success"
            );

            await loadStaff();

        } catch (error) {
            console.error("Staff creation error:", error);

            showMessage(
                formMessage,
                error.message || "Unable to create staff account."
            );

        } finally {
            setCreateLoading(false);
        }
    });
}


/* =====================================
   DELETE STAFF ACCOUNT
   ===================================== */

if (staffList) {
    staffList.addEventListener("click", async event => {
        const button = event.target.closest(".delete-staff-btn");

        if (!button || button.disabled) return;

        if (!isPrincipal) {
            showMessage(staffListMessage, "Principal access required.");
            return;
        }

        const staffId = button.dataset.staffId;
        const username = button.dataset.username;

        if (!staffId) return;

        const confirmed = window.confirm(
            `Are you sure you want to delete staff account "${username}"?\n\nThis action cannot be undone.`
        );

        if (!confirmed) return;

        button.disabled = true;
        button.textContent = "Deleting...";

        try {
            const { data, error } = await supabase.functions.invoke(
                "delete-staff",
                {
                    body: { staffId }
                }
            );

            if (error) throw error;

            if (!data?.success) {
                throw new Error(
                    data?.error || "Unable to delete staff account."
                );
            }

            showMessage(
                staffListMessage,
                `Staff account "${username}" deleted successfully.`,
                "success"
            );

            await loadStaff();

        } catch (error) {
            console.error("Staff deletion error:", error);

            showMessage(
                staffListMessage,
                error.message || "Unable to delete staff account."
            );

            button.disabled = false;
            button.textContent = "Delete";
        }
    });
}


/* =====================================
   INITIALIZE
   ===================================== */

async function initializeStaffManagement() {
    try {
        isPrincipal = await verifyPrincipal();

        if (!isPrincipal) {
            if (staffForm) staffForm.style.display = "none";

            showMessage(
                staffListMessage,
                "Principal access required."
            );

            return;
        }

        await loadStaff();

    } catch (error) {
        console.error("Staff management initialization:", error);

        showMessage(
            staffListMessage,
            "Unable to initialize staff management."
        );
    }
}

initializeStaffManagement();