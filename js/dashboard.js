// =============================================
// DASTARKHWAN - ADVANCED DASHBOARD
// =============================================

import { supabase } from "./supabase.js";

document.addEventListener("DOMContentLoaded", async () => {

  // ---------------------------------------------
  // ELEMENTS
  // ---------------------------------------------

  const bookingList = document.getElementById("bookingList");
  const dashboardUser = document.getElementById("dashboardUser");
  const dashboardMessage = document.getElementById("dashboardMessage");

  const totalBookings = document.getElementById("totalBookings");
  const pendingBookings = document.getElementById("pendingBookings");
  const approvedBookings = document.getElementById("approvedBookings");
  const rejectedBookings = document.getElementById("rejectedBookings");

  const pendingNavCount = document.getElementById("pendingNavCount");

  const searchInput = document.getElementById("bookingSearch");
  const statusFilter = document.getElementById("statusFilter");
  const mealFilter = document.getElementById("mealFilter");

  const refreshButton = document.getElementById("refreshBookings");
  const logoutButton = document.getElementById("logoutButton");

  const mobileMenu = document.getElementById("mobileMenu");
  const sidebar = document.getElementById("sidebar");
  const sidebarOverlay = document.getElementById("sidebarOverlay");

  let currentUser = null;
  let currentRole = null;
  let allBookings = [];
  let isLoading = false;

  // ---------------------------------------------
  // MESSAGE
  // ---------------------------------------------

  function showMessage(message, type = "error") {
    if (!dashboardMessage) return;

    dashboardMessage.textContent = message;
    dashboardMessage.className =
      `dashboard-message show ${type}`;

    dashboardMessage.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  }

  function clearMessage() {
    if (!dashboardMessage) return;

    dashboardMessage.textContent = "";
    dashboardMessage.className = "dashboard-message";
  }

  // ---------------------------------------------
  // DATE
  // ---------------------------------------------

  const currentDate = document.getElementById("currentDate");

  if (currentDate) {
    currentDate.textContent = new Date().toLocaleDateString(
      "en-IN",
      {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
      }
    );
  }

  // ---------------------------------------------
  // SECURITY: AUTHENTICATION
  // ---------------------------------------------

  async function verifyUser() {

    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      window.location.replace("login.html");
      return false;
    }

    currentUser = data.user;

    const { data: profile, error: profileError } =
      await supabase
        .from("profiles")
        .select("role, username")
        .eq("id", currentUser.id)
        .single();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      window.location.replace("login.html");
      return false;
    }

    if (!["principal", "staff"].includes(profile.role)) {
      await supabase.auth.signOut();
      window.location.replace("login.html");
      return false;
    }

    currentRole = profile.role;
let currentUsername = profile.username;

if (dashboardUser) {
  dashboardUser.textContent = currentUsername || currentRole;
}

    // Principal-only sections
    document.querySelectorAll(".principal-only").forEach(element => {
      element.hidden = currentRole !== "principal";
    });

    return true;
  }

  // ---------------------------------------------
  // HTML SECURITY
  // ---------------------------------------------

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[character]
    );
  }

  // ---------------------------------------------
  // DATE FORMAT
  // ---------------------------------------------

  function formatDate(date) {

    if (!date) return "Not available";

    const parsedDate = new Date(`${date}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Invalid date";
    }

    return parsedDate.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  // ---------------------------------------------
  // STATISTICS
  // ---------------------------------------------

  function updateStatistics() {

    const total = allBookings.length;

    const pending = allBookings.filter(
      item => item.status === "pending"
    ).length;

    const approved = allBookings.filter(
      item => item.status === "approved"
    ).length;

    const rejected = allBookings.filter(
      item => item.status === "rejected"
    ).length;

    if (totalBookings) {
      totalBookings.textContent = total;
    }

    if (pendingBookings) {
      pendingBookings.textContent = pending;
    }

    if (approvedBookings) {
      approvedBookings.textContent = approved;
    }

    if (rejectedBookings) {
      rejectedBookings.textContent = rejected;
    }

    // Sidebar: Total bookings count
if (pendingNavCount) {
  pendingNavCount.textContent = total;
}
  }

  // ---------------------------------------------
  // LOAD BOOKINGS
  // ---------------------------------------------

  async function loadBookings() {

    if (isLoading || !bookingList) return;

    isLoading = true;
    clearMessage();

    if (refreshButton) {
      refreshButton.disabled = true;
    }

    bookingList.innerHTML = `
      <div class="loading-state">
        <span class="loader"></span>
        Loading booking requests...
      </div>
    `;

    try {

      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .order("created_at", {
          ascending: false
        });

      if (error) throw error;

      allBookings = data || [];

      updateStatistics();
      renderBookings();

    } catch (error) {

      console.error("Booking loading error:", error);

      bookingList.innerHTML = `
        <div class="empty-state">
          Unable to load booking requests.
          Please check your database permissions.
        </div>
      `;

      showMessage(
        "Could not load bookings. Please check your connection and database policies."
      );

    } finally {

      isLoading = false;

      if (refreshButton) {
        refreshButton.disabled = false;
      }
    }
  }

  // ---------------------------------------------
  // FILTER BOOKINGS
  // ---------------------------------------------

  function getFilteredBookings() {

    const search = searchInput?.value
      .trim()
      .toLowerCase() || "";

    const selectedStatus = statusFilter?.value || "all";
    const selectedMeal = mealFilter?.value || "all";

    return allBookings.filter(booking => {

      const matchesSearch =
        String(booking.donor_name || "")
          .toLowerCase()
          .includes(search) ||

        String(booking.phone || "")
          .toLowerCase()
          .includes(search);

      const matchesStatus =
        selectedStatus === "all" ||
        booking.status === selectedStatus;

      const matchesMeal =
        selectedMeal === "all" ||
        booking.meal_type === selectedMeal;

      return matchesSearch && matchesStatus && matchesMeal;
    });
  }

  // ---------------------------------------------
  // RENDER BOOKINGS
  // ---------------------------------------------

  function renderBookings() {

    if (!bookingList) return;

    const filteredBookings = getFilteredBookings();

    if (filteredBookings.length === 0) {

      bookingList.innerHTML = `
        <div class="empty-state">
          No matching booking requests found.
        </div>
      `;

      return;
    }

    bookingList.innerHTML = filteredBookings.map(booking => {

      const isPending = booking.status === "pending";

      const actionButtons = isPending
        ? `
          <div class="booking-actions">

            <button
              class="approve-btn"
              data-action="approved"
              data-id="${escapeHTML(booking.id)}"
            >
              Approve Request
            </button>

            <button
              class="reject-btn"
              data-action="rejected"
              data-id="${escapeHTML(booking.id)}"
            >
              Reject Request
            </button>

          </div>
        `
        : "";

      return `
        <article class="booking-card">

          <div class="booking-card-header">

            <h3>${escapeHTML(booking.donor_name)}</h3>

            <span class="status-badge ${escapeHTML(booking.status)}">
              ${escapeHTML(booking.status)}
            </span>

          </div>

          <div class="booking-details">

            <p>
              <strong>Meal Category</strong>
              ${escapeHTML(booking.meal_type)}
            </p>

            <p>
              <strong>Meal Date</strong>
              ${escapeHTML(formatDate(booking.booking_date))}
            </p>

            <p>
              <strong>Contact Number</strong>
              ${escapeHTML(booking.phone)}
            </p>

            <p>
              <strong>Donor Address</strong>
              ${escapeHTML(booking.address)}
            </p>

            <p>
              <strong>Additional Message</strong>
              ${escapeHTML(booking.message || "No additional message")}
            </p>

          </div>

          ${actionButtons}

        </article>
      `;

    }).join("");
  }

  // ---------------------------------------------
  // APPROVE / REJECT BOOKING
  // ---------------------------------------------

  async function updateBooking(id, newStatus, button) {

    if (!["approved", "rejected"].includes(newStatus)) {
      return;
    }

    const booking = allBookings.find(
      item => String(item.id) === String(id)
    );

    if (!booking || booking.status !== "pending") {
      showMessage("This booking is no longer pending.");
      await loadBookings();
      return;
    }

    const actionName =
      newStatus === "approved" ? "approve" : "reject";

    const confirmed = window.confirm(
      `Are you sure you want to ${actionName} this booking?`
    );

    if (!confirmed) return;

    clearMessage();

    if (button) {
      button.disabled = true;
      button.textContent = "Processing...";
    }

    try {

      const { data, error } = await supabase
        .from("bookings")
        .update({
          status: newStatus,
          reviewed_by: currentUser.id,
          reviewed_at: new Date().toISOString()
        })
        .eq("id", id)
        .eq("status", "pending")
        .select("id");

      if (error) throw error;

      if (!data || data.length === 0) {
        showMessage(
          "This booking was already reviewed or you do not have permission."
        );

        await loadBookings();
        return;
      }

      showMessage(
        `Booking ${newStatus} successfully.`,
        "success"
      );

      await loadBookings();

    } catch (error) {

      console.error("Booking update error:", error);

      showMessage(
        "Unable to update booking. Please check your permissions."
      );

      await loadBookings();
    }
  }

  // ---------------------------------------------
  // BOOKING BUTTON EVENTS
  // ---------------------------------------------

  if (bookingList) {

    bookingList.addEventListener("click", async event => {

      const button = event.target.closest(
        "[data-action][data-id]"
      );

      if (!button || button.disabled) return;

      await updateBooking(
        button.dataset.id,
        button.dataset.action,
        button
      );
    });
  }

  // ---------------------------------------------
  // SEARCH
  // ---------------------------------------------

  if (searchInput) {
    searchInput.addEventListener("input", renderBookings);
  }

  // ---------------------------------------------
  // FILTER EVENTS
  // ---------------------------------------------

  if (statusFilter) {
    statusFilter.addEventListener("change", renderBookings);
  }

  if (mealFilter) {
    mealFilter.addEventListener("change", renderBookings);
  }

  // ---------------------------------------------
  // REFRESH
  // ---------------------------------------------

  if (refreshButton) {
    refreshButton.addEventListener("click", loadBookings);
  }

  // ---------------------------------------------
  // MOBILE SIDEBAR
  // ---------------------------------------------

  function closeSidebar() {

    sidebar?.classList.remove("open");
    sidebarOverlay?.classList.remove("active");

    document.body.style.overflow = "";
  }

  if (mobileMenu) {

    mobileMenu.addEventListener("click", () => {

      sidebar?.classList.toggle("open");
      sidebarOverlay?.classList.toggle("active");

      const isOpen = sidebar?.classList.contains("open");

      document.body.style.overflow =
        isOpen ? "hidden" : "";

    });
  }

  if (sidebarOverlay) {
    sidebarOverlay.addEventListener("click", closeSidebar);
  }

  document.querySelectorAll(".sidebar .nav-link").forEach(link => {
    link.addEventListener("click", closeSidebar);
  });

  // ---------------------------------------------
  // LOGOUT
  // ---------------------------------------------

  if (logoutButton) {

    logoutButton.addEventListener("click", async () => {

      const confirmed = window.confirm(
        "Are you sure you want to sign out?"
      );

      if (!confirmed) return;

      logoutButton.disabled = true;

      const { error } = await supabase.auth.signOut();

      if (error) {

        console.error("Logout error:", error);

        showMessage("Unable to sign out. Please try again.");

        logoutButton.disabled = false;
        return;
      }

      window.location.replace("login.html");
    });
  }

  // ---------------------------------------------
  // ACTIVE NAVIGATION
  // ---------------------------------------------

  document.querySelectorAll(".sidebar .nav-link").forEach(link => {

    link.addEventListener("click", () => {

      document.querySelectorAll(".sidebar .nav-link")
        .forEach(item => item.classList.remove("active"));

      link.classList.add("active");

    });

  });

  // ---------------------------------------------
  // CURRENT YEAR
  // ---------------------------------------------

  document.querySelectorAll("[data-current-year]").forEach(element => {
    element.textContent = new Date().getFullYear();
  });

  // =============================================
// ACCOUNT SETTINGS
// =============================================

const usernameForm = document.getElementById("updateUsernameForm");
const newUsernameInput = document.getElementById("newUsername");
const usernameMessage = document.getElementById("usernameUpdateMessage");
const usernameButton = document.getElementById("updateUsernameButton");

const passwordForm = document.getElementById("updatePasswordForm");
const currentPasswordInput = document.getElementById("currentPassword");
const newPasswordInput = document.getElementById("newPassword");
const confirmNewPasswordInput = document.getElementById("confirmNewPassword");
const passwordMessage = document.getElementById("passwordUpdateMessage");
const passwordButton = document.getElementById("updatePasswordButton");

function accountMessage(element, message, type = "error") {
  if (!element) return;

  element.textContent = message;
  element.className = `dashboard-message show ${type}`;
}

// UPDATE USERNAME

if (usernameForm) {
  usernameForm.addEventListener("submit", async event => {
    event.preventDefault();

    const username = newUsernameInput.value.trim().toLowerCase();

    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      accountMessage(
        usernameMessage,
        "Username must be 3–40 characters and use lowercase letters, numbers, dots, underscores or hyphens."
      );
      return;
    }

    usernameButton.disabled = true;
    usernameButton.textContent = "Updating...";

    try {
      const { data, error } = await supabase
        .from("profiles")
        .update({ username })
        .eq("id", currentUser.id)
        .select("username")
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new Error("This username is already taken.");
        }

        throw error;
      }

      if (!data) {
        throw new Error("Username could not be updated.");
      }

      if (dashboardUser) {
        dashboardUser.textContent = data.username;
      }

      newUsernameInput.value = "";

      accountMessage(
        usernameMessage,
        "Username updated successfully!",
        "success"
      );

    } catch (error) {
      console.error("Username update error:", error);

      accountMessage(
        usernameMessage,
        error.message || "Unable to update username."
      );

    } finally {
      usernameButton.disabled = false;
      usernameButton.textContent = "Update Username";
    }
  });
}

// UPDATE PASSWORD

if (passwordForm) {
  passwordForm.addEventListener("submit", async event => {
    event.preventDefault();

    const currentPassword = currentPasswordInput.value;
    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmNewPasswordInput.value;

    if (newPassword.length < 8 || newPassword.length > 72) {
      accountMessage(
        passwordMessage,
        "New password must contain 8–72 characters."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      accountMessage(
        passwordMessage,
        "New password and confirmation do not match."
      );
      return;
    }

    if (currentPassword === newPassword) {
      accountMessage(
        passwordMessage,
        "Choose a different password."
      );
      return;
    }

    passwordButton.disabled = true;
    passwordButton.textContent = "Updating...";

    try {
      if (!currentUser?.email) {
        throw new Error("Account email could not be verified.");
      }

      // Verify current password
      const { error: verifyError } =
        await supabase.auth.signInWithPassword({
          email: currentUser.email,
          password: currentPassword
        });

      if (verifyError) {
        throw new Error("Current password is incorrect.");
      }

      // Update password
      const { error: updateError } =
        await supabase.auth.updateUser({
          password: newPassword
        });

      if (updateError) throw updateError;

      passwordForm.reset();

      accountMessage(
        passwordMessage,
        "Password updated successfully!",
        "success"
      );

    } catch (error) {
      console.error("Password update error:", error);

      accountMessage(
        passwordMessage,
        error.message || "Unable to update password."
      );

    } finally {
      passwordButton.disabled = false;
      passwordButton.textContent = "Update Password";
    }
  });
}

  // ---------------------------------------------
  // INITIALIZE DASHBOARD
  // ---------------------------------------------

  try {

    const authorized = await verifyUser();

    if (!authorized) return;

    await loadBookings();

  } catch (error) {

    console.error("Dashboard initialization error:", error);

    showMessage(
      "Dashboard could not be initialized. Please sign in again."
    );
  }

});