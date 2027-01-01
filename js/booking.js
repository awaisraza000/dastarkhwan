import { supabase } from "./supabase.js";

const bookingForm = document.getElementById("bookingForm");
const bookingStatus = document.getElementById("bookingStatus");
const bookingSubmit = document.getElementById("bookingSubmit");

const donorName = document.getElementById("donorName");
const phone = document.getElementById("phone");
const address = document.getElementById("address");
const mealType = document.getElementById("mealType");
const mealDate = document.getElementById("mealDate");
const message = document.getElementById("message");
const consent = document.getElementById("bookingConsent");

const allowedMeals = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Quraan Khwani"
];

const today = new Date();
const localToday = new Date(
  today.getTime() - today.getTimezoneOffset() * 60000
).toISOString().split("T")[0];

mealDate.min = localToday;

const params = new URLSearchParams(window.location.search);
const selectedMeal = params.get("meal");

if (allowedMeals.includes(selectedMeal)) {
  mealType.value = selectedMeal;
}

function showStatus(text, type = "error") {
  bookingStatus.textContent = text;
  bookingStatus.className = `booking-status show ${type}`;
}

function clearStatus() {
  bookingStatus.textContent = "";
  bookingStatus.className = "booking-status";
}

function isValidPhone(value) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

bookingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearStatus();

  const nameValue = donorName.value.trim();
  const phoneValue = phone.value.trim();
  const addressValue = address.value.trim();
  const mealValue = mealType.value;
  const dateValue = mealDate.value;
  const messageValue = message.value.trim();

  if (!nameValue || !phoneValue || !addressValue || !mealValue || !dateValue) {
    showStatus("Please fill in all required fields.");
    return;
  }

  if (!isValidPhone(phoneValue)) {
    showStatus("Please enter a valid phone number.");
    return;
  }

  if (!allowedMeals.includes(mealValue)) {
    showStatus("Please select a valid meal category.");
    return;
  }

  if (dateValue < localToday) {
    showStatus("Please select today or a future date.");
    return;
  }

  if (!consent.checked) {
    showStatus("Please accept the booking confirmation terms.");
    return;
  }

  bookingSubmit.disabled = true;
  bookingSubmit.textContent = "Submitting...";

  try {
    // Securely check booking availability through database RPC.
    const { data: available, error: availabilityError } =
      await supabase.rpc("is_booking_available", {
        p_booking_date: dateValue,
        p_meal_type: mealValue
      });

    if (availabilityError) {
      console.error("Availability check failed:", availabilityError);
      throw availabilityError;
    }

    if (available !== true) {
      showStatus(
        "Sorry! This meal slot is unavailable or already reserved. Please choose another date or meal."
      );
      return;
    }

    // Create booking with pending approval status.
    const { error: insertError } = await supabase
      .from("bookings")
      .insert({
        donor_name: nameValue,
        phone: phoneValue,
        address: addressValue,
        meal_type: mealValue,
        booking_date: dateValue,
        message: messageValue || null,
        status: "pending"
      });

    if (insertError) {
      console.error("Booking insert failed:", insertError);

      if (insertError.code === "23505") {
        showStatus(
          "This meal slot has just been reserved. Please choose another slot."
        );
        return;
      }

      throw insertError;
    }

    showStatus(
      "Your booking request has been submitted successfully! It will be confirmed only after Principal or authorised staff approval.",
      "success"
    );

    bookingForm.reset();
    mealDate.min = localToday;

  } catch (error) {
    console.error("Booking error:", error);

    showStatus(
      error?.message
        ? `Booking failed: ${error.message}`
        : "Something went wrong while submitting your request. Please try again."
    );

  } finally {
    bookingSubmit.disabled = false;
    bookingSubmit.textContent = "Submit Booking Request";
  }
});